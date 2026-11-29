import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Input, Modal, Pagination, Select, Spin } from 'antd';
import type { Language } from '../types/auth';
import type { CommentReportReason } from '../services/catalogSocialApi';
import { adminUserApi } from '../services/adminUserApi';
import { sessionManager } from '../services/sessionManager';
import { moderationChanged, moderationRequest } from '../services/adminModerationApi';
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
const statusStyle = {
  NEW: 'bg-sky-50 text-sky-800',
  IN_REVIEW: 'bg-amber-50 text-amber-900',
  RESOLVED: 'bg-emerald-50 text-emerald-900',
  REJECTED: 'bg-rose-50 text-rose-800',
};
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
  const [counts, setCounts] = useState<Partial<Record<Status, number>>>({});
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

  useEffect(() => {
    const controller = new AbortController();
    void moderationRequest<Record<Status, number>>(language, '/counts', { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setCounts(data); })
      .catch(() => { if (!controller.signal.aborted) setCounts({}); });
    return () => controller.abort();
  }, [language, revision]);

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
        setSelected(undefined);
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

  function openAction(row: Report, action: 'decision' | 'remove' | 'block') {
    setSelected(row);
    setDecision(row.status);
    setReason(action === 'decision' ? row.decisionReason ?? '' : '');
    setReasonRu(action === 'decision' ? row.decisionReasonRu ?? '' : '');
    setRemoving(action === 'remove');
    setConfirmBlock(action === 'block');
    setActionError(false);
  }

  return (
    <main className="mx-auto max-w-[1360px] space-y-5 px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">{t.heading}</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statuses.map(status => <button type="button" key={status} aria-pressed={filters.status === status}
          onClick={() => setFilters(current => ({ ...current, page: 1, status: current.status === status ? '' : status }))}
          className={`rounded-2xl border bg-white p-4 text-left shadow-sm ${filters.status === status ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-slate-200'}`}>
          <span className="block text-sm text-slate-600">{t[status]}</span>
          <span className="mt-1 block text-2xl font-bold text-emerald-900">{counts[status] ?? '—'}</span>
        </button>)}
      </div>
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
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-slate-900">{t[row.kind]}</strong>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle[row.status]}`}>{t[row.status]}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="primary" onClick={() => openAction(row, 'decision')}>{t.edit}</Button>
                      {row.commentId && row.body && <Button danger onClick={() => openAction(row, 'remove')}>{removeLabel}</Button>}
                      {row.targetRole === 'USER' && <Button disabled={row.targetStatus === 'BLOCKED'} onClick={() => openAction(row, 'block')}>
                        {row.targetStatus === 'BLOCKED' ? t.blocked : t.block}
                      </Button>}
                    </div>
                  </div>
                  <dl className="grid gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    {[
                      [t.from, row.reporter], [t.target, row.target],
                      [t.product, (language === 'ru' ? row.titleRu || row.titleUz : row.titleUz || row.titleRu) || row.slug],
                      [t.comment, row.body], [t.reason, reasons[row.reason]?.[language]],
                      [t.details, row.details], [t.date, formatOrderDateTime(row.createdAt, language)],
                      [t.decision, language === 'ru' ? row.decisionReasonRu || row.decisionReason : row.decisionReason],
                    ].map(([label, value]) => <div key={label} className="min-w-0">
                      <dt className="mb-1 text-xs font-semibold text-slate-500">{label}</dt>
                      <dd className="whitespace-pre-wrap break-words leading-relaxed text-slate-800">{value || t.missing}</dd>
                    </div>)}
                  </dl>
                </li>
              ))}
            </ul>}
      {result && result.total > 20 && <Pagination current={filters.page} total={result.total} pageSize={20}
        showSizeChanger={false} onChange={(page) => setFilters((current) => ({ ...current, page }))} />}
      {selected && !confirmBlock && <Modal open centered title={removing ? removeLabel : t.edit} okText={removing ? removeLabel : t.save} cancelText={t.cancel}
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
          {actionError && !confirmBlock && <Alert type="error" title={t.error} />}
        </div>
      </Modal>}
      {confirmBlock && <Modal open centered title={t.confirm} okText={t.block} cancelText={t.cancel}
        okButtonProps={{ danger: true }} confirmLoading={busy}
        onOk={() => void submit(true)} onCancel={() => { if (!pending.current) { setConfirmBlock(false); setSelected(undefined); } }}>
        {selected?.target}
        {actionError && <Alert type="error" title={t.error} />}
      </Modal>}
    </main>
  );
}
