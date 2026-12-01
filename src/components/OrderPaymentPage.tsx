import { OrderCostBreakdown, orderFinanceLabels } from './OrderPaymentOverview';
import { Alert, Button, Input, Modal, Skeleton } from 'antd';
import { ArrowLeft, Check, Copy, CreditCard, Landmark, WalletCards } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import { orderApi } from '../services/orderApi';
import type { AuthSession, Language, UserProfile } from '../types/auth';
import type { CustomerOrderResponse } from '../types/order';
import { StoreHeader } from './StoreHeader';
import { PaymentProofForm } from './PaymentProofForm';
import { PaymentTracking, paymentTrackingLabels, type PaymentApplication } from './PaymentTracking';
import { useNotifications } from '../contexts/NotificationContext';

type Balance = { currency: string; total: string; confirmed: string | null; remaining: string; refunded: string; netPaid: string | null };
type Card = { cardId: string; method: string; methodName: string; bankName: string; cardLabel: string;
  maskedCardNumber: string; minimumAmount?: string | null; maximumAmount?: string | null };
type Draft = { paymentId: string; idempotencyKey: string; cardId: string; method: string; bankName: string;
  maskedCardNumber: string; amount: string };
type Options = { balance: Balance; cards: Card[]; drafts: Draft[]; pending: string; applications: PaymentApplication[]; availableAmount: string; cashAvailable: boolean };
type Instructions = { paymentId: string; amount: string; balance: Balance; card: Card;
  cardNumber: string; holderName: string | null; instruction: string | null };

const copy = {
  uz: {
    title: 'Buyurtma uchun to‘lov', back: 'Buyurtmaga qaytish', total: 'Jami', confirmed: 'Tasdiqlangan', remaining: 'Qolgan',
    methods: 'To‘lov usuli', cards: 'Bank kartasi', amount: 'To‘lov summasi', limits: 'Karta limiti',
    proceed: 'Yo‘riqnomani ko‘rish', drafts: 'Boshlangan arizalar', reopen: 'Qayta ochish', unavailable: 'Hozircha mos to‘lov usuli mavjud emas.',
    instructions: 'To‘lov yo‘riqnomasi', bank: 'Bank', holder: 'Karta egasi', number: 'Karta raqami', exact: 'Aniq summa',
    tip: 'Bank ilovasida ko‘rsatilgan raqamga aniq summani o‘tkazing. Bankingiz komissiya olishi mumkin.',
    copied: 'Nusxalandi', copy: 'Nusxalash', failedCopy: 'Nusxalab bo‘lmadi. Matnni belgilab nusxalang.',
    retry: 'Qayta urinish', failed: 'To‘lov ma’lumotlarini yuklab bo‘lmadi.', invalid: 'Karta limitiga va to‘lanishi mumkin bo‘lgan summaga mos qiymat kiriting.',
    missing: 'Ko‘rsatilmagan', from: 'dan', to: 'gacha',
  },
  ru: {
    title: 'Оплата заказа', back: 'К заказу', total: 'Итого', confirmed: 'Подтверждено', remaining: 'Осталось',
    methods: 'Способ оплаты', cards: 'Банковская карта', amount: 'Сумма платежа', limits: 'Лимит карты',
    proceed: 'Показать инструкцию', drafts: 'Начатые заявки', reopen: 'Открыть снова', unavailable: 'Подходящих способов оплаты сейчас нет.',
    instructions: 'Инструкция по оплате', bank: 'Банк', holder: 'Держатель карты', number: 'Номер карты', exact: 'Точная сумма',
    tip: 'В банковском приложении переведите точную сумму на указанный номер карты. Банк может взимать комиссию.',
    copied: 'Скопировано', copy: 'Копировать', failedCopy: 'Не удалось скопировать. Выделите и скопируйте текст вручную.',
    retry: 'Повторить', failed: 'Не удалось загрузить данные для оплаты.', invalid: 'Введите сумму в пределах лимита карты и доступной суммы.',
    missing: 'Не указано', from: 'от', to: 'до',
  },
};

const money = (value: string | null, currency: string) => value == null ? "—" : value.replace(/\B(?=(\d{3})+(?!\d)(?:\.|$))/g, ' ') + ' ' + currency;
function cents(value: string | null) {
  const normalized = (value ?? '').trim().replace(',', '.');
  if (!/^\d{1,17}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
}
function decimal(value: bigint) {
  return String(value / 100n) + '.' + String(value % 100n).padStart(2, '0');
}

export function OrderPaymentPage({ language, onLanguageChange, profile, session, onLogout }: {
  language: Language; onLanguageChange: (language: Language) => void;
  profile: UserProfile; session: AuthSession; onLogout: () => void;
}) {
  const { orderId = '' } = useParams();
  const navigate = useNavigate();
  const t = copy[language];
  const financial = orderFinanceLabels[language];
  const cash = language === 'ru'
    ? { name: 'Наличными', submit: 'Выбрать оплату наличными', confirm: 'Подтвердить оплату наличными?', warning: 'Передайте наличные при получении. Оплата отобразится после подтверждения сотрудником.', cancel: 'Отмена', invalid: 'Введите сумму в пределах доступного остатка.' }
    : { name: 'Naqd pul', submit: 'Naqd to‘lovni tanlash', confirm: 'Naqd to‘lovni tanlaysizmi?', warning: 'Pulni buyurtmani olayotganda bering. To‘lov xodim tasdiqlaganidan keyin ko‘rinadi.', cancel: 'Bekor qilish', invalid: 'Mavjud qoldiq doirasida summa kiriting.' };
  const tracking = paymentTrackingLabels[language];
  const { subscribeOrderLiveUpdate } = useNotifications();
  const orderPath = '/orders/' + encodeURIComponent(orderId);
  const path = '/api' + orderPath + '/payment';
  const [order, setOrder] = useState<CustomerOrderResponse>();
  const [options, setOptions] = useState<Options>();
  const [method, setMethod] = useState('');
  const [cardId, setCardId] = useState('');
  const [amount, setAmount] = useState('');
  const [instructions, setInstructions] = useState<Instructions>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  const [cashAmount, setCashAmount] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const [submittedId, setSubmittedId] = useState<string>();
  const paymentForm = useRef<HTMLFormElement>(null);
  const refreshTracking = useRef<() => void>(() => {});
  const requests = useRef(new Map<string, string>());

  useEffect(() => setSubmittedId(undefined), [orderId]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    window.scrollTo(0, 0);
    setOptions(undefined);
    setOrder(undefined);
    setInstructions(undefined);
    setCashAmount(undefined);
    setBusy(false);
    setCopied('');
    setError('');
    setLoadError('');
    void Promise.all([
      orderApi.getOrderById(session.accessToken, orderId, language),
      fetchWithSessionRefresh(path, { method: 'GET', language, signal: controller.signal }).then(async response => {
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.message || t.failed);
        }
        return response.json() as Promise<Options>;
      }),
    ]).then(([record, data]) => {
      if (controller.signal.aborted) return;
      setOrder(record);
      setOptions(data);
      const first = data.cards[0];
      setMethod(first?.method ?? (data.cashAvailable ? 'CASH' : ''));
      setCardId(first?.cardId ?? '');
      setAmount(suggestAmount(first, data.availableAmount));
    }).catch(failure => {
      if (!controller.signal.aborted) setLoadError(failure instanceof Error ? failure.message : t.failed);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    let update: AbortController | undefined;
    function refresh() {
      update?.abort();
      const current = new AbortController();
      update = current;
      void fetchWithSessionRefresh(path, { method: 'GET', language, signal: current.signal })
        .then(response => response.ok ? response.json() as Promise<Options> : undefined)
        .then(data => {
          if (data && !current.signal.aborted) {
            setOptions(data);
          }
        }).catch(() => { /* The next socket sync will retry. */ });
    }
    refreshTracking.current = refresh;
    const unsubscribe = subscribeOrderLiveUpdate(signal => {
      if (signal.type !== 'event' || signal.orderId === orderId) refresh();
    });
    return () => {
      unsubscribe();
      update?.abort();
      controller.abort();
      pending.current?.abort();
      pending.current = null;
    };
  }, [orderId, path, language, reload, session.accessToken, subscribeOrderLiveUpdate, t.failed]);

  useEffect(() => {
    if (method === 'CASH' && options) {
      if (!options.cashAvailable && options.cards.length) {
        const first = options.cards[0];
        setMethod(first.method);
        setCardId(first.cardId);
        setAmount(suggestAmount(first, options.availableAmount));
      }
    }
  }, [method, options]);

  function selectCard(card?: Card) {
    setCardId(card?.cardId ?? '');
    setAmount(suggestAmount(card, options?.availableAmount ?? ''));
    setInstructions(undefined);
    setCopied('');
    setError('');
  }

  async function openInstructions(id: string, value: string, saved?: Draft) {
    if (pending.current || !options) return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    setCopied('');
    setInstructions(undefined);
    const lastClosed = options.applications.find(item => item.status !== 'DRAFT')?.id;
    const requestId = ['oson.payment.request', profile.id, orderId, id, value, lastClosed ?? 'initial'].join(':');
    let key = saved?.idempotencyKey ?? requests.current.get(requestId);
    try {
      try { key ??= sessionStorage.getItem(requestId) ?? undefined; } catch { /* Storage may be blocked. */ }
      key ??= crypto.randomUUID();
      const idempotencyKey = key;
      requests.current.set(requestId, key);
      // Only the retry identifier is persisted. Instructions and the recipient PAN stay in memory.
      try { sessionStorage.setItem(requestId, key); } catch { /* In-memory retry still works. */ }
      const response = await fetchWithSessionRefresh(path + '/instructions', {
        method: 'POST', language, signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify({ cardId: id, amount: value }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.message || t.failed);
      if (controller.signal.aborted) return;
      setInstructions(data as Instructions);
      refreshTracking.current();
      setOptions(previous => {
        if (!previous || previous.drafts.some(item => item.paymentId === data.paymentId)) return previous;
        return { ...previous, drafts: [{
          paymentId: data.paymentId, idempotencyKey, cardId: id, amount: data.amount,
          method: data.card.method, bankName: data.card.bankName, maskedCardNumber: data.card.maskedCardNumber,
        }, ...previous.drafts] };
      });
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : t.failed);
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  async function submitCash(value: string) {
    if (pending.current) return;
    if (!options?.cashAvailable) {
      setCashAmount(undefined);
      setError(cash.invalid);
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    const last = options.applications.find(item => item.status !== 'DRAFT' && item.status !== 'SUBMITTED' && item.status !== 'UNDER_REVIEW');
    const requestId = ['oson.payment.request', profile.id, orderId, 'CASH', value, last?.id ?? 'initial'].join(':');
    let key = requests.current.get(requestId);
    try {
      try { key ??= sessionStorage.getItem(requestId) ?? undefined; } catch { /* Storage is optional. */ }
      key ??= crypto.randomUUID();
      requests.current.set(requestId, key);
      try { sessionStorage.setItem(requestId, key); } catch { /* Keep the key in memory. */ }
      const response = await fetchWithSessionRefresh(path + '/cash', {
        method: 'POST', language, signal: controller.signal,
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        body: JSON.stringify({ amount: value }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || t.failed);
      if (controller.signal.aborted) return;
      setSubmittedId(result.id);
      setCashAmount(undefined);
      refreshTracking.current();
    } catch (failure) {
      if (!controller.signal.aborted) {
        setCashAmount(undefined);
        setError(failure instanceof Error ? failure.message : t.failed);
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setBusy(false);
      }
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const card = options?.cards.find(item => item.cardId === cardId);
    const requested = cents(amount);
    const available = cents(options?.availableAmount ?? '');
    if (method === 'CASH') {
      if (!options?.cashAvailable || requested == null || available == null || requested <= 0n || requested > available) {
        setError(cash.invalid);
      } else {
        setError('');
        setCashAmount(decimal(requested));
      }
      return;
    }
    if (!card || requested == null || available == null || requested <= 0n || requested > available
      || requested < (cents(card.minimumAmount ?? '') ?? 0n)
      || requested > (cents(card.maximumAmount ?? '') ?? available)) {
      setError(t.invalid);
      return;
    }
    const value = decimal(requested);
    const draft = options?.drafts.find(item => item.cardId === cardId && cents(item.amount) === requested);
    void openInstructions(cardId, value, draft);
  }

  async function copyText(field: string, value: string) {
    try {
      const copiedWithClipboard = navigator.clipboard?.writeText
        ? await navigator.clipboard.writeText(value).then(() => true, () => false)
        : false;
      if (!copiedWithClipboard) {
        const input = document.createElement('textarea');
        input.value = value;
        input.readOnly = true;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        try {
          input.select();
          if (!document.execCommand('copy')) throw new Error();
        } finally {
          input.remove();
        }
      }
      setCopied(field);
    } catch {
      setCopied('error');
    }
  }

  const balance = options?.balance;
  const applications = options?.applications ?? [];
  const latest = applications.find(item => item.status !== 'CANCELLED');
  const inReview = (cents(options?.pending ?? '') ?? 0n) > 0n;
  const paymentStatus = balance && cents(balance.remaining) === 0n ? tracking.paid
    : balance && (cents(balance.netPaid) ?? 0n) > 0n ? tracking.partial
      : inReview ? tracking.status.SUBMITTED : latest ? tracking.status[latest.status] : tracking.empty;
  const paymentTone = paymentStatus === tracking.paid ? 'text-green-800'
    : paymentStatus === tracking.partial || inReview ? 'text-amber-800'
      : latest?.status === 'REJECTED' ? 'text-red-800' : 'text-slate-700';
  const instructionsStatus = applications.find(item => item.id === instructions?.paymentId)?.status;
  const methods = Array.from(new Map(options?.cards.map(card => [card.method, card.methodName])).entries());
  if (options?.cashAvailable) methods.push(['CASH', cash.name]);
  const visibleCards = options?.cards.filter(card => card.method === method) ?? [];
  const activeCard = visibleCards.find(card => card.cardId === cardId);
  return <div className="min-h-screen bg-[#f7f6f2] text-slate-900" style={{ colorScheme: 'light' }}>
    <div><StoreHeader language={language} onLanguageChange={onLanguageChange} profile={profile} profileComplete onLogout={onLogout} /></div>
    <main className="mx-auto min-w-0 w-full max-w-[1040px] space-y-4 px-4 py-5 sm:px-6 sm:py-8">
      <Button icon={<ArrowLeft size={17} />} onClick={() => navigate(orderPath)}>{t.back}</Button>
      <header className="min-w-0 rounded-xl border border-[#e1e6dc] bg-white p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#e6f3e9] text-[#157742]"><WalletCards size={21} /></span>
          <div className="min-w-0"><h1 className="m-0 text-xl font-bold sm:text-2xl">{t.title}</h1>
            {order && <p className="m-0 max-w-full break-all text-sm text-slate-600 [overflow-wrap:anywhere]">{order.orderNumber}</p>}</div>
        </div>
                {balance && <p data-payment-summary className={'mb-0 mt-3 text-sm font-semibold ' + paymentTone}>{paymentStatus}</p>}
        {order && <OrderCostBreakdown order={order} language={language} />}
        {balance && <dl className="mb-0 mt-4 grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-4 gap-2 border-t border-[#edf0ea] pt-3">
          {([[t.total, balance.total], [t.confirmed, balance.confirmed], [financial.refunded, balance.refunded], [financial.net, balance.netPaid], [tracking.pending, options!.pending], [t.remaining, balance.remaining]]).map(([label, value]) =>
            <div key={label} className="min-w-0"><dt className="text-xs text-slate-600">{label}</dt>
              <dd className="mb-0 mt-1 break-words text-sm font-bold sm:text-base">{money(value, balance.currency)}</dd></div>)}
        </dl>}
      </header>
      {loading ? <div className="rounded-xl bg-white p-5"><Skeleton active paragraph={{ rows: 5 }} /></div>
        : loadError ? <Alert type="error" showIcon title={loadError} action={<Button onClick={() => setReload(value => value + 1)}>{t.retry}</Button>} />
        : options && <><div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            {methods.length ? <form ref={paymentForm} className="space-y-4 rounded-xl border border-[#e1e6dc] bg-white p-4 sm:p-5" onSubmit={submit}>
              <fieldset disabled={busy} className="space-y-2">
                <legend className="text-sm font-semibold">{t.methods}</legend>
                <div className="flex flex-wrap gap-2">{methods.map(([key, label]) =>
                  <button key={key} type="button" aria-pressed={method === key}
                    className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${method === key ? 'border-[#15803d] bg-[#e9f6ec] text-[#176039]' : 'border-[#e0e5dd] bg-white'}`}
                    onClick={() => { setMethod(key); selectCard(options.cards.find(item => item.method === key)); }}>{label}</button>)}</div>
              </fieldset>
              {method === "CASH" ? <Alert type="info" showIcon title={cash.warning} /> : <fieldset disabled={busy} className="space-y-2">
                <legend className="text-sm font-semibold">{t.cards}</legend>
                {visibleCards.map(card => <label key={card.cardId} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2.5 ${cardId === card.cardId ? 'border-[#15803d] bg-[#f4faf5]' : 'border-[#e0e5dd]'}`}>
                  <input type="radio" name="bank-card" checked={cardId === card.cardId} onChange={() => selectCard(card)} className="accent-[#15803d]" />
                  <Landmark size={17} className="shrink-0 text-[#157742]" />
                  <span className="min-w-0 flex-1 text-sm font-medium">{card.bankName}<small className="block text-slate-600">{card.cardLabel} · {card.maskedCardNumber}</small></span>
                </label>)}
              </fieldset>}
              <label className="grid gap-1 text-sm font-semibold">{t.amount}
                <Input value={amount} inputMode="decimal" maxLength={20} disabled={busy} onChange={event => setAmount(event.target.value)} suffix={balance?.currency} />
              </label>
              {activeCard && (activeCard.minimumAmount || activeCard.maximumAmount) && <p className="m-0 text-xs text-slate-600">{t.limits}: {activeCard.minimumAmount ? t.from + ' ' + money(activeCard.minimumAmount, balance!.currency) : ''} {activeCard.maximumAmount ? t.to + ' ' + money(activeCard.maximumAmount, balance!.currency) : ''}</p>}
              <Button type="primary" htmlType="submit" icon={<CreditCard size={16} />} loading={busy}>{method === "CASH" ? cash.submit : t.proceed}</Button>
            </form> : (cents(options.availableAmount) ?? 0n) > 0n ? <Alert type="info" showIcon title={t.unavailable} /> : null}
            {options.drafts.length > 0 && <section className="space-y-2 rounded-xl border border-[#e1e6dc] bg-white p-4">
              <h2 className="m-0 text-sm font-semibold">{t.drafts}</h2>
              {options.drafts.map(draft => <div key={draft.paymentId} className="flex flex-wrap items-center justify-between gap-2 border-t border-[#edf0ea] pt-2">
                <div className="text-sm"><strong>{draft.bankName}</strong><p className="m-0 text-xs text-slate-600">{draft.maskedCardNumber} · {money(draft.amount, balance!.currency)}</p></div>
                <Button size="small" disabled={busy} onClick={() => void openInstructions(draft.cardId, draft.amount, draft)}>{t.reopen}</Button>
              </div>)}
            </section>}
          </div>
          <div className="space-y-3">
            {error && <Alert type="error" showIcon title={error} />}
            {instructions && (!instructionsStatus || instructionsStatus === 'DRAFT') && <section aria-label={t.instructions} className="space-y-3 rounded-xl border border-[#dce8db] bg-white p-4 sm:p-5">
              <h2 className="m-0 text-lg font-bold">{t.instructions}</h2>
              <dl className="m-0 divide-y divide-[#edf0ea]">
                {([[t.bank, instructions.card.bankName, null],
                  [t.holder, instructions.holderName, instructions.holderName],
                  [t.number, instructions.cardNumber.replace(/(.{4})(?=.)/g, '$1 '), instructions.cardNumber],
                  [t.exact, money(instructions.amount, instructions.balance.currency), instructions.amount]] as const).map(([label, display, raw]) =>
                    <div key={label} className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
                      <div className="min-w-0 flex-1"><dt className="text-xs text-slate-600">{label}</dt><dd className="m-0 break-words font-semibold tabular-nums [overflow-wrap:anywhere]">{display || t.missing}</dd></div>
                      {raw && <Button className="max-w-full shrink-0" aria-label={t.copy + ': ' + label} icon={copied === label ? <Check size={16} /> : <Copy size={16} />}
                        onClick={() => void copyText(label, raw)}>{copied === label ? t.copied : t.copy}</Button>}
                    </div>)}
              </dl>
              {copied === 'error' && <Alert type="warning" showIcon title={t.failedCopy} />}
              {instructions.instruction && <p className="whitespace-pre-wrap break-words rounded-lg bg-[#f3f8f2] p-3 text-sm">{instructions.instruction}</p>}
              <Alert type="warning" showIcon title={t.tip} />
            </section>}
            {instructions && (!instructionsStatus || instructionsStatus === 'DRAFT') && <PaymentProofForm key={instructions.paymentId} language={language}
              endpoint={path + '/' + instructions.paymentId}
              onSubmitted={() => { setSubmittedId(instructions.paymentId); setInstructions(undefined); setCopied(''); refreshTracking.current(); }} />}
          </div>
        </div>
        {submittedId && !applications.some(item => item.id === submittedId && item.status !== 'DRAFT')
          && <Alert type="success" showIcon title={tracking.status.SUBMITTED} />}
        <PaymentTracking applications={applications} language={language}
          onRetry={methods.length ? () => {
            paymentForm.current?.scrollIntoView({ block: 'start' });
            paymentForm.current?.querySelector('input')?.focus({ preventScroll: true });
          } : undefined} />
        </>
        }
      <Modal open={cashAmount !== undefined} title={cash.confirm} okText={cash.submit}
        cancelText={cash.cancel} confirmLoading={busy} onCancel={() => { if (!pending.current) setCashAmount(undefined); }}
        onOk={() => { if (cashAmount) void submitCash(cashAmount); }}>
        <p>{cash.warning}</p><strong>{money(cashAmount ?? null, balance?.currency ?? '')}</strong>
      </Modal>
    </main>
  </div>;
}

function suggestAmount(card: Card | undefined, available: string) {
  const limit = card?.maximumAmount;
  return limit && (cents(limit) ?? 0n) < (cents(available) ?? 0n) ? limit : available;
}
