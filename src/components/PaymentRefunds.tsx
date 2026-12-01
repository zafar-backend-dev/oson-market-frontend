import { Alert, Button, Checkbox, Input, Modal } from 'antd';
import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import type { Language } from '../types/auth';
import { PaymentReceipts } from './PaymentReceipts';

type Refund = { id: string; captureId: string; transactionId: string | null; amount: string;
  currency: string; status: string; reason: string | null; confirmedAt: string | null;
  history: { status: string; at: string }[] };
type Totals = { currency: string; refunded: string; remaining: string };
const labels = {
  uz: { title: 'Pul qaytarimlari', refunded: 'Avval qaytarilgan', remaining: 'Qaytarish mumkin',
    open: 'Qaytarimni qayd etish', amount: 'Qaytarilgan summa', reason: 'Sabab', reference: 'Bank operatsiya raqami',
    date: 'Bank operatsiyasi sanasi va vaqti', bank: 'Bank orqali pulni haqiqatan qaytardim.',
    warning: 'Avval bank orqali pulni qaytaring. Bu amal bank o‘tkazmasini yubormaydi.',
    confirm: 'Qaytarimni tasdiqlash', close: 'Bekor qilish', fail: 'Qaytarimni qayd etib bo‘lmadi.',
    loadingError: 'Qaytarim ma’lumotini yuklab bo‘lmadi.', retry: 'Qayta urinish',
    invalid: 'Summani va bank ma’lumotlarini tekshiring.', history: 'Holatlar tarixi', full: 'Qolgan summaning barchasi',
    duplicate: 'Bu bank operatsiyasi yoki so‘rov avval qayd etilgan.', limit: 'Summa qaytarish mumkin bo‘lgan qoldiqdan oshgan.',
    state: { REQUESTED: 'Qayd etilgan', APPROVED: 'Ma’qullangan', CONFIRMED: 'Qaytarilgan', REJECTED: 'Rad etilgan', CANCELLED: 'Bekor qilingan' } },
  ru: { title: 'Возвраты', refunded: 'Уже возвращено', remaining: 'Доступно к возврату',
    open: 'Зарегистрировать возврат', amount: 'Возвращённая сумма', reason: 'Причина', reference: 'Номер банковской операции',
    date: 'Дата и время операции', bank: 'Я уже вернул деньги через банк.',
    warning: 'Сначала выполните возврат через банк. Эта операция не отправляет банковский перевод.',
    confirm: 'Подтвердить возврат', close: 'Отмена', fail: 'Не удалось зарегистрировать возврат.',
    loadingError: 'Не удалось загрузить данные о возвратах.', retry: 'Повторить',
    invalid: 'Проверьте сумму и сведения об операции.', history: 'История статусов', full: 'Весь доступный остаток',
    duplicate: 'Эта банковская операция или запрос уже зарегистрированы.', limit: 'Сумма превышает доступный остаток.',
    state: { REQUESTED: 'Зарегистрирован', APPROVED: 'Одобрен', CONFIRMED: 'Возвращено', REJECTED: 'Отклонён', CANCELLED: 'Отменён' } },
};

export function PaymentRefunds({ orderId, language, captureId, refresh, cash = false, onRefunded }: {
  orderId: string; language: Language; captureId?: string; refresh?: unknown; cash?: boolean; onRefunded?: () => void;
}) {
  const t = labels[language];
  const method = cash ? (language === 'ru'
    ? { date: 'Дата возврата наличных', verified: 'Я фактически вернул наличные.', warning: 'Подтвердите только после передачи наличных.', invalid: 'Проверьте сумму и дату возврата наличных.' }
    : { date: 'Naqd pul qaytarilgan vaqt', verified: 'Naqd pulni haqiqatan qaytardim.', warning: 'Naqd pulni qaytarib bo‘lganingizdan keyin tasdiqlang.', invalid: 'Summani va naqd pul qaytarilgan vaqtni tekshiring.' })
    : { date: t.date, verified: t.bank, warning: t.warning, invalid: t.invalid };
  const endpoint = '/api/admin/payment-captures/' + captureId + '/refunds';
  const [rows, setRows] = useState<Refund[]>([]);
  const [totals, setTotals] = useState<Totals>();
  const [reload, setReload] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState('');
  const [bank, setBank] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef<{ payload: string; value: string } | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function get(path: string) {
      const response = await fetchWithSessionRefresh(path, { method: 'GET', signal: controller.signal, language });
      if (!response.ok) throw new Error();
      return response.json();
    }
    setLoadError(false);
    void Promise.all([get('/api/orders/' + orderId + '/refunds'), captureId ? get(endpoint) : undefined])
      .then(([data, balance]) => {
        if (controller.signal.aborted) return;
        setRows(data as Refund[]);
        setTotals(balance as Totals | undefined);
      }).catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [orderId, language, captureId, endpoint, reload, refresh]);

  const visible = captureId ? rows.filter(row => row.captureId === captureId) : rows;
  const dateFormat = new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'uz-UZ', {
    timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const displayDate = (value: string) => dateFormat.format(new Date(value));
  const status = (value: string) => t.state[value as keyof typeof t.state] ?? value;

  function prepare(event: FormEvent) {
    event.preventDefault();
    const normalized = amount.trim().replace(',', '.');
    if (!bank || !reason.trim() || (!cash && !reference.trim()) || !Number.isFinite(new Date(date).getTime())
      || !/^\d{1,17}(?:\.\d{1,2})?$/.test(normalized) || !/[1-9]/.test(normalized)) {
      setError(method.invalid);
      return;
    }
    setError('');
    setConfirmation(true);
  }

  async function confirm() {
    if (pending.current || !confirmation) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const body = JSON.stringify({ amount: amount.trim().replace(',', '.'), reason: reason.trim(),
        ...(cash ? { cashConfirmed: bank, cashReturnedAt: new Date(date).toISOString() }
          : { bankReference: reference.trim(), bankPostedAt: new Date(date).toISOString(), bankConfirmed: bank }) });
      if (key.current?.payload !== body) key.current = { payload: body, value: crypto.randomUUID() };
      const response = await fetchWithSessionRefresh(endpoint, { method: 'POST', language,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key.current.value }, body });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        const code = data?.code ?? data?.errorCode;
        throw new Error(code === 'payment.refund.limit' ? t.limit : response.status === 409 ? t.duplicate :
          response.status === 400 ? method.invalid : t.fail);
      }
      setOpen(false);
      setReference('');
      setReason('');
      setDate('');
      setBank(false);
      setReload(value => value + 1);
      onRefunded?.();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t.fail);
      setReload(value => value + 1);
    } finally {
      pending.current = false;
      setBusy(false);
      setConfirmation(false);
    }
  }

  if (loadError) return <Alert type="error" title={t.loadingError} action={<Button onClick={() => setReload(value => value + 1)}>{t.retry}</Button>} />;
  if (!captureId && !visible.length) return null;
  return <section data-payment-refunds className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 text-slate-900" style={{ colorScheme: 'light' }}>
    <h3 className="m-0 flex items-center gap-2 text-sm font-semibold"><RotateCcw size={16} />{t.title}</h3>
    {totals && <div className="flex flex-wrap gap-3 text-sm">
      <span>{t.refunded} · <strong>{totals.refunded} {totals.currency}</strong></span>
      <span>{t.remaining} · <strong>{totals.remaining} {totals.currency}</strong></span>
    </div>}
    {totals && Number(totals.remaining) > 0 && <Button onClick={() => {
      setAmount(totals.remaining); setError(''); setOpen(true);
    }}>{t.open}</Button>}
    {visible.map(row => <article key={row.id} className="space-y-2 border-t border-slate-100 pt-3">
      <p className="m-0 text-sm"><strong>{row.amount} {row.currency}</strong> · {status(row.status)}
        {row.confirmedAt && ' · ' + displayDate(row.confirmedAt)}</p>
      {row.reason && <p className="m-0 break-words text-sm">{t.reason} · {row.reason}</p>}
      {row.history.length > 0 && <details className="text-sm"><summary className="cursor-pointer">{t.history}</summary>
        <ol className="my-2 list-none space-y-1 border-l border-slate-200 pl-3">
          {row.history.map((item,index) => <li key={index}>{status(item.status)} · {displayDate(item.at)}</li>)}
        </ol></details>}
      {captureId && row.transactionId && <PaymentReceipts orderId={orderId} transactionId={row.transactionId} language={language} />}
    </article>)}
    <Modal title={t.open} open={open} onCancel={() => { if (!pending.current) setOpen(false); }}
      footer={null} destroyOnHidden styles={{ container: { colorScheme: 'light' } }}>
      <form className="space-y-3" onSubmit={prepare}>
        <Alert type="warning" showIcon title={method.warning} />
        {error && <Alert type="error" title={error} />}
        <label className="grid gap-1">{t.amount}<Input name="refundAmount" value={amount} inputMode="decimal"
          onChange={e => setAmount(e.target.value)} suffix={totals?.currency} /></label>
        <Button onClick={() => setAmount(totals?.remaining ?? '')}>{t.full}</Button>
        <label className="grid gap-1">{t.reason}<Input.TextArea name="refundReason" maxLength={500}
          value={reason} onChange={e => setReason(e.target.value)} /></label>
        {!cash && <label className="grid gap-1">{t.reference}<Input name="refundReference" maxLength={160}
          value={reference} onChange={e => setReference(e.target.value)} /></label>}
        <label className="grid gap-1">{method.date}<Input type="datetime-local" name="refundDate"
          value={date} onChange={e => setDate(e.target.value)} /></label>
        <Checkbox checked={bank} onChange={e => setBank(e.target.checked)}>{method.verified}</Checkbox>
        <div><Button htmlType="submit" type="primary" disabled={!bank}>{t.confirm}</Button></div>
      </form>
    </Modal>
    <Modal title={t.confirm} open={confirmation} onCancel={() => { if (!pending.current) setConfirmation(false); }}
      onOk={() => void confirm()} okText={t.confirm} cancelText={t.close} confirmLoading={busy}
      mask={{ closable: !busy }} keyboard={!busy} styles={{ container: { colorScheme: 'light' } }}>
      <strong>{amount} {totals?.currency}</strong><p className="m-0 break-words">{reason}</p>
    </Modal>
  </section>;
}
