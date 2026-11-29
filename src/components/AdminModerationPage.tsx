import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Input, Modal, Pagination, Select, Spin } from 'antd';
import type { Language } from '../types/auth';
import type { CommentReportReason } from '../services/catalogSocialApi';
import { adminUserApi } from '../services/adminUserApi';
import { sessionManager } from '../services/sessionManager';
import { moderationChanged, moderationRequest } from '../services/adminModerationApi';
import { AdminSystemMessageForm } from './AdminSystemMessageForm';
import { reasons } from './CommentReportDialog';
import { formatOrderDateTime } from '../utils/orderStatus';

const copy = {
  uz: {
    heading: 'Shikoyatlar', search: 'Shikoyatlarni qidirish', all: 'Barchasi', type: 'Shikoyat turi',
    status: 'Holat', COMMENT: 'Izoh', USER: 'Foydalanuvchi', NEW: 'Yangi',
    IN_REVIEW: 'Ko‘rib chiqilmoqda', RESOLVED: 'Hal qilindi', REJECTED: 'Rad etildi',
    from: 'Shikoyat yuborgan', target: 'Shikoyat qilingan', product: 'Mahsulot', comment: 'Izoh matni',
    reason: 'Sabab', details: 'Qo‘shimcha izoh', date: 'Yuborilgan sana', decision: 'Qaror sababi',
    edit: 'Ko‘rib chiqish', save: 'Saqlash', cancel: 'Bekor qilish', block: 'Hisobni bloklash',
    blocked: 'Hisob bloklangan', confirm: 'Bu hisobni ADMIN sifatida bloklaysizmi?',
    missing: 'Mavjud emas', empty: 'Shikoyatlar topilmadi.', error: 'Amal bajarilmadi. Qayta urinib ko‘ring.',
    retry: 'Qayta urinish',
  },
  ru: {
    heading: 'Жалобы', search: 'Поиск жалоб', all: 'Все', type: 'Тип жалобы',
    status: 'Статус', COMMENT: 'Комментарий', USER: 'Пользователь', NEW: 'Новая',
    IN_REVIEW: 'На рассмотрении', RESOLVED: 'Решена', REJECTED: 'Отклонена',
    from: 'Автор жалобы', target: 'На кого пожаловались', product: 'Товар', comment: 'Текст комментария',
    reason: 'Причина', details: 'Дополнительный комментарий', date: 'Дата отправки', decision: 'Причина решения',
    edit: 'Рассмотреть', save: 'Сохранить', cancel: 'Отмена', block: 'Заблокировать аккаунт',
    blocked: 'Аккаунт заблокирован', confirm: 'Заблокировать этот аккаунт от имени администратора?',
    missing: 'Недоступно', empty: 'Жалобы не найдены.', error: 'Не удалось выполнить действие. Попробуйте ещё раз.',
    retry: 'Повторить',
  },
};
const kinds = ['COMMENT', 'USER'] as const;
const statuses = ['NEW', 'IN_REVIEW', 'RESOLVED', 'REJECTED'] as const;
type Kind = typeof kinds[number];
type Status = typeof statuses[number];
type Report = {
  id: string; kind: Kind; status: Status; reporterId: string; reporter: string | null; target: string | null;
  commentId: string | null; targetId: string; targetRole: string; targetStatus: string; slug: string | null;
  titleUz: string | null; titleRu: string | null; body: string | null; reason: CommentReportReason;
  details: string | null; createdAt: string; decisionReason: string | null; decisionReasonRu: string | null;
};
type ReportPage = { rows: Report[]; total: number };

export function AdminModerationPage({ language }: { language: Language }) {
  const t = copy[language];
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ q: '', kind: '', status: '', page: 1 });
  const [result, setResult] = useState<ReportPage>();
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [selected, setSelected] = useState<Report>();
  const [decision, setDecision] = useState<Status>('NEW');
  const [reason, setReason] = useState('');
  const [reasonRu, setReasonRu] = useState('');
  const [removing, setRemoving] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setFilters((current) => current.q === query.trim() ? current : { ...current, q: query.trim(), page: 1 });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(filters.page - 1), size: '20' });
    if (filters.q) params.set('q', filters.q);
    if (filters.kind) params.set('kind', filters.kind);
    if (filters.status) params.set('status', filters.status);
    setLoadError(false);
    setResult(undefined);
    void moderationRequest<ReportPage>(language, '?' + params, { signal: controller.signal }).then(
      (data) => {
        if (controller.signal.aborted) return;
        const last = Math.max(1, Math.ceil(data.total / 20));
        if (filters.page > last) setFilters((current) => ({ ...current, page: last }));
        else setResult(data);
      },
      () => { if (!controller.signal.aborted) setLoadError(true); },
    );
    return () => controller.abort();
  }, [filters, language, revision]);

  const final = decision === 'RESOLVED' || decision === 'REJECTED';
  const removeLabel = language === 'ru' ? 'Удалить комментарий' : 'Izohni o‘chirish';
  const reasonRuLabel = t.decision + ' (RU)';
  const canSave = Boolean(reason.trim() && (!(final || removing) || reasonRu.trim()));

  async function submit(block: boolean) {
    if (!selected || pending.current || (block ? selected.targetRole !== 'USER' || !selected.targetId : !canSave)) return;
    pending.current = true;
    setBusy(true);
    setActionError(false);
    try {
      if (block) {
        const token = sessionManager.getCurrentAccessToken();
        if (!token) throw new Error('Authentication required');
        const user = await adminUserApi.updateUserStatus(token, selected.targetId, 'BLOCKED', language);
        setSelected({ ...selected, targetStatus: user.status });
        setConfirmBlock(false);
      } else if (removing && selected.commentId) {
        await moderationRequest<void>(language, '/comments/' + selected.commentId + '/remove', {
          method: 'POST', body: { reason: reason.trim(), reasonRu: reasonRu.trim() },
        });
        setSelected(undefined);
        setRemoving(false);
      } else {
        await moderationRequest<void>(language, '/' + selected.kind + '/' + selected.id, {
          body: { status: decision, reason: reason.trim(), reasonRu: reasonRu.trim() || null },
        });
        window.dispatchEvent(new Event(moderationChanged));
        setSelected(undefined);
      }
      setRevision((value) => value + 1);
    } catch {
      setActionError(true);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1360px] space-y-5 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">{t.heading}</h1>
      <AdminSystemMessageForm language={language} />
      <div className="grid gap-3 rounded-xl border border-[#e6e4dd] bg-white p-4 sm:grid-cols-3">
        <Input aria-label={t.search} placeholder={t.search} allowClear maxLength={200}
          value={query} onChange={(e) => setQuery(e.target.value)} />
        <Select aria-label={t.status} value={filters.status}
          onChange={(status) => setFilters((current) => ({ ...current, status, page: 1 }))}
          options={[{ value: '', label: t.status + ' · ' + t.all }, ...statuses.map((value) => ({ value, label: t[value] }))]} />
        <Select aria-label={t.type} value={filters.kind}
          onChange={(kind) => setFilters((current) => ({ ...current, kind, page: 1 }))}
          options={[{ value: '', label: t.type + ' · ' + t.all }, ...kinds.map((value) => ({ value, label: t[value] }))]} />
      </div>
      {loadError ? <Alert type="error" title={t.error} action={<Button onClick={() => setRevision((n) => n + 1)}>{t.retry}</Button>} />
        : !result ? <Spin />
          : result.rows.length === 0 ? <p>{t.empty}</p>
            : <ul className="space-y-3">
              {result.rows.map((row) => (
                <li key={row.kind + row.id} className="space-y-3 rounded-xl border border-[#e6e4dd] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>{t[row.kind]} · {t[row.status]}</strong>
                    <Button onClick={() => { setSelected(row); setDecision(row.status); setReason(row.decisionReason ?? ''); setReasonRu(row.decisionReasonRu ?? ''); setRemoving(false); setActionError(false); }}>
                      {t.edit}
                    </Button>
                  </div>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      [t.from, row.reporter || row.reporterId], [t.target, row.target || row.targetId],
                      [t.product, (language === 'ru' ? row.titleRu || row.titleUz : row.titleUz || row.titleRu) || row.slug],
                      [t.comment, row.body], [t.reason, reasons[row.reason]?.[language]],
                      [t.details, row.details], [t.date, formatOrderDateTime(row.createdAt, language)],
                      [t.decision, language === 'ru' ? row.decisionReasonRu || row.decisionReason : row.decisionReason],
                    ].map(([label, value]) => <div key={label} className="min-w-0">
                      <dt className="font-medium text-slate-600">{label}</dt>
                      <dd className="whitespace-pre-wrap break-words">{value || t.missing}</dd>
                    </div>)}
                  </dl>
                </li>
              ))}
            </ul>}
      {result && result.total > 20 && <Pagination current={filters.page} total={result.total} pageSize={20}
        showSizeChanger={false} onChange={(page) => setFilters((current) => ({ ...current, page }))} />}
      {selected && <Modal open centered title={removing ? removeLabel : t.edit} okText={removing ? removeLabel : t.save} cancelText={t.cancel}
        confirmLoading={busy} okButtonProps={{ disabled: !canSave || confirmBlock, danger: removing }}
        onCancel={() => { if (!pending.current) { setSelected(undefined); setConfirmBlock(false); } }}
        onOk={() => void submit(false)}>
        <div className="space-y-3 py-3">
          {!removing && <Select<Status> aria-label={t.status} className="w-full" value={decision} disabled={busy}
            onChange={setDecision} options={statuses.map((value) => ({ value, label: t[value] }))} />}
          <Input.TextArea aria-label={t.decision + ' (UZ)'} placeholder={t.decision + ' (UZ)'} value={reason} maxLength={1000} rows={3}
            disabled={busy} onChange={(event) => setReason(event.target.value)} />
          <Input.TextArea aria-label={reasonRuLabel} placeholder={reasonRuLabel} value={reasonRu} maxLength={1000} rows={3}
            disabled={busy} onChange={(event) => setReasonRu(event.target.value)} />
          {!removing && selected.commentId && selected.body && (
            <Button danger disabled={busy} onClick={() => { setRemoving(true); setReason(''); setReasonRu(''); setActionError(false); }}>
              {removeLabel}
            </Button>
          )}
          {!removing && selected.targetRole === 'USER' && (
            <Button type="default" danger disabled={busy || selected.targetStatus === 'BLOCKED'}
              onClick={() => { setActionError(false); setConfirmBlock(true); }}>
              {selected.targetStatus === 'BLOCKED' ? t.blocked : t.block}
            </Button>
          )}
          {actionError && !confirmBlock && <Alert type="error" title={t.error} />}
        </div>
      </Modal>}
      {confirmBlock && <Modal open centered title={t.confirm} okText={t.block} cancelText={t.cancel}
        okButtonProps={{ danger: true }} confirmLoading={busy}
        onOk={() => void submit(true)} onCancel={() => { if (!pending.current) setConfirmBlock(false); }}>
        {selected?.target}
        {actionError && <Alert type="error" title={t.error} />}
      </Modal>}
    </main>
  );
}
