import { OrderCostBreakdown, orderFinanceLabels } from './OrderPaymentOverview';
import { Alert, Button, Checkbox, Input, Modal, Skeleton } from 'antd';
import { Check, Download, Expand, ScanSearch, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import { PaymentRefunds } from './PaymentRefunds';
import { PaymentReceipts } from './PaymentReceipts';
import type { Language } from '../types/auth';
import type { AdminOrderDetailResponse, CustomerOrderResponse } from '../types/order';

type Status = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
type Detail = {
  payment: { id: string; orderId: string; status: Status; currency: string; method: string; requestedAmount: string };
  balance: { total: string; remaining: string; confirmed: string | null; refunded: string; netPaid: string | null };
  proof: { duplicateScreenshot?: boolean } | null;
  capture: { id: string; amount: string; bankPostedAt: string } | null;
  reviewedBy: string | null; reviewedByName: string | null; reviewedAt: string | null;
  decisionNote: string | null; history: { to: Status; actorId: string | null; at: string }[];
};
type Action = 'review' | 'approve' | 'reject';
const mimeExtensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const copy = {
  uz: {
    title: 'To‘lov tekshiruvi', total: 'Buyurtma summasi', requested: 'So‘ralgan summa', remaining: 'Qolgan summa',
    confirmed: 'Tasdiqlangan summa', reviewer: 'Tekshirgan admin', reviewed: 'Tekshirilgan sana', history: 'Holatlar tarixi',
    proof: 'Mijoz skrinshoti', noProof: 'Skrinshot mavjud emas.', duplicate: 'Bu skrinshot boshqa arizada ham ishlatilgan.',
    zoom: 'Kattalashtirish', download: 'Yuklab olish', close: 'Yopish', cancel: 'Bekor qilish',
    review: 'Tekshiruvga olish', approve: 'To‘lovni tasdiqlash', reject: 'Arizani rad etish',
    warning: 'Tasdiqlashdan oldin bank hisobiga pul haqiqatan tushganini tekshiring. Skrinshotning o‘zi yetarli dalil emas.',
    verified: 'Bank hisobidagi haqiqiy tushumni tekshirdim.', amount: 'Bankka tushgan summa', posted: 'Tushgan sana va vaqt (qurilma vaqti)',
    reference: 'Bank tranzaksiya identifikatori', note: 'Identifikator bo‘lmasa, tekshiruv izohi majburiy.',
    reason: 'Rad etish sababi', invalid: 'Summani, sanani va bank tekshiruvi ma’lumotlarini tekshiring.',
    missingReason: 'Rad etish sababini yozing.', failed: 'Amalni bajarib bo‘lmadi.', imageFailed: 'Skrinshotni yuklab bo‘lmadi.',
    retry: 'Qayta urinish', approvePrompt: 'Bank tushumi ushbu summa bilan tasdiqlansinmi?', rejectPrompt: 'Ariza ushbu sabab bilan rad etilsinmi?',
    statuses: { DRAFT: 'Boshlangan', SUBMITTED: 'Yuborilgan', UNDER_REVIEW: 'Tekshiruvda', APPROVED: 'Tasdiqlangan', REJECTED: 'Rad etilgan', CANCELLED: 'Bekor qilingan' },
  },
  ru: {
    title: 'Проверка платежа', total: 'Сумма заказа', requested: 'Запрошенная сумма', remaining: 'Остаток',
    confirmed: 'Подтверждённая сумма', reviewer: 'Проверил администратор', reviewed: 'Дата проверки', history: 'История статусов',
    proof: 'Скриншот клиента', noProof: 'Скриншот отсутствует.', duplicate: 'Этот скриншот уже использован в другой заявке.',
    zoom: 'Увеличить', download: 'Скачать', close: 'Закрыть', cancel: 'Отмена',
    review: 'Взять на проверку', approve: 'Подтвердить оплату', reject: 'Отклонить заявку',
    warning: 'Перед подтверждением проверьте фактическое поступление на банковский счёт. Одного скриншота недостаточно.',
    verified: 'Я проверил фактическое поступление на банковский счёт.', amount: 'Сумма поступления', posted: 'Дата и время поступления (время устройства)',
    reference: 'Идентификатор банковской операции', note: 'Если идентификатора нет, укажите, как проверили поступление.',
    reason: 'Причина отклонения', invalid: 'Проверьте сумму, дату и сведения о банковском поступлении.',
    missingReason: 'Укажите причину отклонения.', failed: 'Не удалось выполнить действие.', imageFailed: 'Не удалось загрузить скриншот.',
    retry: 'Повторить', approvePrompt: 'Подтвердить поступление указанной суммы?', rejectPrompt: 'Отклонить заявку по указанной причине?',
    statuses: { DRAFT: 'Создана', SUBMITTED: 'Отправлена', UNDER_REVIEW: 'На проверке', APPROVED: 'Подтверждена', REJECTED: 'Отклонена', CANCELLED: 'Отменена' },
  },
};

export function AdminPaymentReviewPanel({ id, language, onBusy, onChanged }: {
  id: string; language: Language; onBusy: (busy: boolean) => void; onChanged: (status: Status) => void;
}) {
  const t = copy[language];
  const path = '/api/admin/payments/' + id;
  const [detail, setDetail] = useState<Detail>();
  const [loading, setLoading] = useState(true);
  const [loadFailure, setLoadFailure] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [imageAttempt, setImageAttempt] = useState(0);
  const [image, setImage] = useState<{ url: string; extension: string }>();
  const [imageError, setImageError] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [amount, setAmount] = useState('');
  const [posted, setPosted] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [verified, setVerified] = useState(false);
  const [decision, setDecision] = useState<{ action: 'approve' | 'reject'; body: Record<string, unknown> }>();
  const operation = useRef<AbortController | null>(null);
  const approval = useRef<{ payload: string; key: string } | null>(null);
  useEffect(() => () => operation.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadFailure('');
    void fetchWithSessionRefresh(path, { method: 'GET', language, signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(t.failed);
        const data = await response.json() as Detail;
        if (!controller.signal.aborted) {
          setDetail(data);
          setAmount(previous => previous || data.payment.requestedAmount);
        }
      }).catch(() => { if (!controller.signal.aborted) setLoadFailure(t.failed); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, attempt, language, t.failed]);

  const isCash = detail?.payment.method === 'CASH';
  const cash = language === 'ru'
    ? { warning: 'Подтверждайте только фактически полученные наличные.', verified: 'Я получил наличные.', amount: 'Полученная сумма', date: 'Дата получения наличных (время устройства)', note: 'Примечание о получении наличных', prompt: 'Подтвердить получение наличных?' }
    : { warning: 'Faqat haqiqatan olingan naqd pulni tasdiqlang.', verified: 'Naqd pulni oldim.', amount: 'Olingan summa', date: 'Naqd pul olingan vaqt (qurilma vaqti)', note: 'Naqd pul qabul qilingani haqida izoh', prompt: 'Naqd pul olinganini tasdiqlaysizmi?' };
  const orderId = detail?.payment.orderId;
  const [orderCosts, setOrderCosts] = useState<CustomerOrderResponse>();
  useEffect(() => {
    if (!orderId) return;
    const controller = new AbortController();
    void fetchWithSessionRefresh('/api/admin/orders/' + encodeURIComponent(orderId), {
      method: 'GET', language, signal: controller.signal,
    }).then(async response => {
      if (!response.ok) return;
      const result = await response.json() as AdminOrderDetailResponse;
      if (!controller.signal.aborted) setOrderCosts(result.order);
    }).catch(() => { /* Payment review remains available if order details cannot be loaded. */ });
    return () => controller.abort();
  }, [orderId, language]);
  const hasProof = Boolean(detail?.proof);
  useEffect(() => {
    if (!orderId || !hasProof) return;
    const controller = new AbortController();
    let url: string | undefined;
    setImage(undefined);
    setImageError(false);
    void fetchWithSessionRefresh('/api/orders/' + orderId + '/payment/' + id + '/proof', {
      method: 'GET', language, signal: controller.signal,
    }).then(async response => {
      const extension = mimeExtensions[response.headers.get('content-type')?.split(';')[0] ?? ''];
      if (!response.ok || !extension) throw new Error();
      const blob = await response.blob();
      if (!controller.signal.aborted) {
        url = URL.createObjectURL(blob);
        setImage({ url, extension });
      }
    }).catch(() => { if (!controller.signal.aborted) setImageError(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [id, orderId, hasProof, language, imageAttempt]);

  async function mutate(action: Action, body?: Record<string, unknown>) {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    onBusy(true);
    setError('');
    const payload = body ? JSON.stringify(body) : undefined;
    try {
      const headers: Record<string, string> = payload ? { 'Content-Type': 'application/json' } : {};
      if (action === 'approve' && payload) {
        if (approval.current?.payload !== payload) approval.current = { payload, key: crypto.randomUUID() };
        headers['Idempotency-Key'] = approval.current.key;
      }
      const response = await fetchWithSessionRefresh(path + '/' + action, {
        method: 'POST', body: payload, headers, language, signal: controller.signal,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.payment) throw new Error(response.status < 500 && result?.message ? result.message : t.failed);
      if (controller.signal.aborted) return;
      setDetail(result as Detail);
      setDecision(undefined);
      onChanged(result.payment.status as Status);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setDecision(undefined);
        setError(failure instanceof Error ? failure.message : t.failed);
      }
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) { setBusy(false); onBusy(false); }
    }
  }

  function prepareApproval(event: FormEvent) {
    event.preventDefault();
    const value = amount.trim().replace(',', '.');
    const at = new Date(posted);
    if (!verified || !/^\d{1,17}(?:\.\d{1,2})?$/.test(value) || !/[1-9]/.test(value)
      || !Number.isFinite(at.getTime()) || at.getTime() > Date.now() || ((isCash || !reference.trim()) && !note.trim())) {
      setError(t.invalid);
      return;
    }
    setError('');
    setDecision({ action: 'approve', body: { amount: value, ...(isCash ? { cashReceivedAt: at.toISOString() } :
      { bankPostedAt: at.toISOString(), bankReference: reference.trim() || null }), verificationNote: note.trim() || null, manualVerified: true } });
  }

  const date = (value: string) => new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'uz-UZ', {
    timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
  const money = (value: string | null) => value == null ? "—" : value.replace(/\B(?=(\d{3})+(?!\d)(?:\.|$))/g, ' ') + ' ' + detail?.payment.currency;
  if (loading) return <Skeleton active paragraph={{ rows: 5 }} />;
  if (!detail || loadFailure) return <Alert type="error" showIcon title={loadFailure || t.failed}
    action={<Button onClick={() => setAttempt(value => value + 1)}>{t.retry}</Button>} />;

  const actionable = detail.payment.status === 'SUBMITTED' || detail.payment.status === 'UNDER_REVIEW';
  return <section data-admin-review className="space-y-4 pt-1">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="m-0 text-base font-bold">{t.title}</h3>
      <strong data-review-status={detail.payment.status} className="rounded-full bg-green-50 px-3 py-1 text-xs text-green-900">{t.statuses[detail.payment.status]}</strong>
    </div>
    <dl className="m-0 grid grid-cols-2 gap-3 rounded-xl bg-[#f5f8f3] p-3 sm:grid-cols-4">
      {([[t.total, detail.balance.total], [t.requested, detail.payment.requestedAmount], [t.confirmed, detail.balance.confirmed],
        [orderFinanceLabels[language].refunded, detail.balance.refunded], [orderFinanceLabels[language].net, detail.balance.netPaid], [t.remaining, detail.balance.remaining]] as const).map(([label, value]) => <div key={label}>
          <dt className="text-xs text-slate-600">{label}</dt><dd className="m-0 break-words font-semibold">{money(value)}</dd>
        </div>)}
    </dl>
    {orderCosts?.id === orderId && orderCosts && <OrderCostBreakdown order={orderCosts} language={language} />}
    {detail.proof?.duplicateScreenshot && <Alert type="warning" showIcon title={t.duplicate} />}
    {!isCash && <div className="space-y-2 rounded-xl border border-slate-200 p-3">
      <h4 className="m-0 font-semibold">{t.proof}</h4>
      {image ? <>
        <button type="button" aria-label={t.zoom} onClick={() => setZoom(true)}
          className="grid w-full place-items-center rounded-lg bg-slate-50 p-1">
          <img src={image.url} alt={t.proof} className="h-40 w-full object-contain" />
        </button>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Expand size={15} />} onClick={() => setZoom(true)}>{t.zoom}</Button>
          <Button icon={<Download size={15} />} href={image.url} download={'payment-' + id + '.' + image.extension}>{t.download}</Button>
        </div>
      </> : imageError ? <Alert type="error" title={t.imageFailed}
        action={<Button onClick={() => setImageAttempt(value => value + 1)}>{t.retry}</Button>} />
        : hasProof ? <Skeleton active paragraph={{ rows: 1 }} /> : <p className="m-0 text-slate-600">{t.noProof}</p>}
    </div>}
    {detail.reviewedAt && <p className="m-0 break-words text-sm"><strong>{t.reviewer}</strong> · {detail.reviewedByName || detail.reviewedBy || '—'} · {date(detail.reviewedAt)}</p>}
    {detail.capture && <p className="m-0 text-sm"><strong>{isCash ? cash.amount : t.amount}</strong> · {money(detail.capture.amount)} · {date(detail.capture.bankPostedAt)}</p>}
    {detail.capture && <PaymentRefunds orderId={detail.payment.orderId} captureId={detail.capture.id} language={language} cash={isCash} refresh={detail.capture} onRefunded={() => setAttempt(value => value + 1)} />}
    {detail.capture && <PaymentReceipts orderId={detail.payment.orderId} transactionId={detail.capture.id} language={language} />}
    {detail.payment.status === 'REJECTED' && detail.decisionNote && <Alert type="warning" title={t.reason} description={detail.decisionNote} />}
    {detail.history.length > 0 && <details className="rounded-xl border border-slate-200 p-3 text-sm">
      <summary className="cursor-pointer font-semibold">{t.history}</summary>
      <ol className="mb-0 mt-2 list-none space-y-2 border-l border-slate-200 pl-3">
        {detail.history.map((entry, i) => <li key={i} className="break-words">{t.statuses[entry.to]} · {date(entry.at)}
          {entry.actorId && ' · ' + (entry.actorId === detail.reviewedBy && detail.reviewedByName ? detail.reviewedByName : entry.actorId)}</li>)}
      </ol>
    </details>}
    {error && <Alert type="error" showIcon title={error} />}
    {actionable && <div className="space-y-4">
      {detail.payment.status === 'SUBMITTED' && <Button icon={<ScanSearch size={16} />} disabled={busy} onClick={() => void mutate('review')}>{t.review}</Button>}
      <form data-approve-form className="space-y-3 rounded-xl border border-slate-200 p-3" onSubmit={prepareApproval}>
        <Alert type="warning" showIcon title={isCash ? cash.warning : t.warning} />
        <fieldset disabled={busy} className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1 text-sm font-medium">{isCash ? cash.amount : t.amount}
            <Input name="captureAmount" value={amount} inputMode="decimal" onChange={e => setAmount(e.target.value)} />
          </label>
          <label className="grid min-w-0 gap-1 text-sm font-medium">{isCash ? cash.date : t.posted}
            <Input type="datetime-local" name="bankPostedAt" value={posted} onChange={e => setPosted(e.target.value)} />
          </label>
          {!isCash && <label className="grid gap-1 text-sm font-medium sm:col-span-2">{t.reference}
            <Input name="bankReference" maxLength={160} autoComplete="off" value={reference} onChange={e => setReference(e.target.value)} />
          </label>}
          <label className="grid gap-1 text-sm font-medium sm:col-span-2">{isCash ? cash.note : t.note}
            <Input.TextArea maxLength={1000} rows={2} value={note} onChange={e => setNote(e.target.value)} />
          </label>
        </fieldset>
        <div><Checkbox checked={verified} disabled={busy} onChange={e => setVerified(e.target.checked)}>{isCash ? cash.verified : t.verified}</Checkbox></div>
        <Button type="primary" htmlType="submit" icon={<Check size={16} />} disabled={busy || !verified || (!isCash && !hasProof)}>{t.approve}</Button>
      </form>
      <form data-reject-form className="space-y-2 rounded-xl border border-slate-200 p-3" onSubmit={event => {
        event.preventDefault();
        if (!reason.trim()) { setError(t.missingReason); return; }
        setError('');
        setDecision({ action: 'reject', body: { reason: reason.trim() } });
      }}>
        <label className="grid gap-1 text-sm font-medium">{t.reason}
          <Input.TextArea name="reason" maxLength={1000} rows={2} value={reason} disabled={busy} onChange={e => setReason(e.target.value)} />
        </label>
        <Button danger htmlType="submit" icon={<X size={16} />} disabled={busy}>{t.reject}</Button>
      </form>
    </div>}
    <Modal open={zoom} onCancel={() => setZoom(false)} title={t.proof} width={900} destroyOnHidden
      footer={<Button onClick={() => setZoom(false)}>{t.close}</Button>} styles={{ container: { colorScheme: 'light' } }}>
      {image && <img src={image.url} alt={t.proof} className="max-h-[72dvh] w-full object-contain" />}
    </Modal>
    <Modal open={!!decision} title={decision?.action === 'reject' ? t.rejectPrompt : isCash ? cash.prompt : t.approvePrompt}
      onCancel={() => { if (!operation.current) setDecision(undefined); }}
      onOk={() => { if (decision) void mutate(decision.action, decision.body); }}
      okText={decision?.action === 'reject' ? t.reject : t.approve} cancelText={t.cancel}
      confirmLoading={busy} closable={!busy} keyboard={!busy} mask={{ closable: !busy }}
      okButtonProps={{ danger: decision?.action === 'reject' }} cancelButtonProps={{ disabled: busy }}
      styles={{ container: { colorScheme: 'light' } }}>
      <p className="m-0 break-words">{decision?.action === 'reject' ? String(decision.body.reason)
        : decision ? money(String(decision.body.amount)) : ''}</p>
    </Modal>
  </section>;
}

