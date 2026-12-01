import { PaymentReportDownloads } from './PaymentReportDownloads';
import { AdminPaymentStatistics } from './AdminPaymentStatistics';
import { Alert, Button, DatePicker, Input, Modal, Select, Skeleton } from 'antd';
import ruDatePicker from 'antd/es/date-picker/locale/ru_RU';
import uzDatePicker from 'antd/es/date-picker/locale/uz_UZ';
import dayjs from 'dayjs';
import 'dayjs/locale/ru';
import 'dayjs/locale/uz-latn';
import { ArrowLeft, ArrowRight, ChevronDown, Eye, ListFilter, ReceiptText, Search } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import { AdminPaymentReviewPanel } from './AdminPaymentReviewPanel';
import type { Language } from '../types/auth';

type View = 'APPLICATIONS' | 'LEDGER' | 'STATISTICS';
type Status = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
type Kind = 'PAYMENT_CAPTURE' | 'REFUND_PAYOUT' | 'REVERSAL';
type Row = {
  applicationId: string; transactionId: string | null; orderNumber: string; customer: string | null;
  amount: string; currency: string; method: string; status: Status; kind: Kind | null;
  bankName: string | null; cardLast4: string | null; createdAt: string | null; submittedAt: string | null;
  recordedAt: string | null;
};
type Results = { rows: Row[]; page: number; size: number; total: number };
const blank = { q: '', from: '', to: '', min: '', max: '', method: '', status: '' };
const pageSize = 20;
const uzCalendar = { ...uzDatePicker, lang: { ...uzDatePicker.lang, locale: 'uz-latn' } };
const statusTone: Record<Status, string> = {
  DRAFT: 'bg-slate-100 text-slate-700', SUBMITTED: 'bg-amber-50 text-amber-900',
  UNDER_REVIEW: 'bg-amber-50 text-amber-900', APPROVED: 'bg-green-50 text-green-800',
  REJECTED: 'bg-red-50 text-red-800', CANCELLED: 'bg-slate-100 text-slate-700',
};
const copy = {
  uz: {
    title: 'Tranzaksiyalar', applications: 'To‘lov arizalari', ledger: 'Moliyaviy yozuvlar',
    search: 'Ariza, tranzaksiya, buyurtma yoki mijoz', filter: 'Filtrlash', clear: 'Tozalash', toggleFilters: 'Filtrlar',
    from: 'Boshlanish sanasi', to: 'Tugash sanasi', min: 'Eng kam summa', max: 'Eng ko‘p summa',
    method: 'To‘lov usuli', status: 'Holat', all: 'Barchasi', cash: 'Naqd pul', order: 'Buyurtma',
    customer: 'Mijoz', applicationId: 'Ariza raqami', transactionId: 'Tranzaksiya raqami', amount: 'Summa',
    created: 'Yaratilgan', submitted: 'Yuborilgan', recorded: 'Qayd etilgan', bank: 'Bank', card: 'Bank kartasi',
    kind: 'Moliyaviy amal', details: 'Batafsil', close: 'Yopish', empty: 'Mos yozuv topilmadi.',
    failed: 'Ma’lumotni yuklab bo‘lmadi.', retry: 'Qayta urinish', previous: 'Oldingi', next: 'Keyingi',
    invalid: 'Sana va summa oralig‘ini tekshiring. Summada ikki xonagacha kasr qiymat kiriting.',
    applicationHint: 'Arizadagi so‘ralgan summa', ledgerHint: 'Hisobga olingan moliyaviy summa',
    statuses: { DRAFT: 'Boshlangan', SUBMITTED: 'Yuborilgan', UNDER_REVIEW: 'Tekshiruvda', APPROVED: 'Tasdiqlangan', REJECTED: 'Rad etilgan', CANCELLED: 'Bekor qilingan' },
    kinds: { PAYMENT_CAPTURE: 'Tushum', REFUND_PAYOUT: 'Pul qaytarimi', REVERSAL: 'Moliyaviy tuzatish' },
  },
  ru: {
    title: 'Транзакции', applications: 'Заявки на оплату', ledger: 'Финансовые записи',
    search: 'Заявка, транзакция, заказ или клиент', filter: 'Применить', clear: 'Сбросить', toggleFilters: 'Фильтры',
    from: 'Дата начала', to: 'Дата окончания', min: 'Минимальная сумма', max: 'Максимальная сумма',
    method: 'Способ оплаты', status: 'Статус', all: 'Все', cash: 'Наличные', order: 'Заказ',
    customer: 'Клиент', applicationId: 'Номер заявки', transactionId: 'Номер транзакции', amount: 'Сумма',
    created: 'Создано', submitted: 'Отправлено', recorded: 'Проведено', bank: 'Банк', card: 'Банковская карта',
    kind: 'Финансовая операция', details: 'Подробнее', close: 'Закрыть', empty: 'Записей по заданным условиям нет.',
    failed: 'Не удалось загрузить данные.', retry: 'Повторить', previous: 'Назад', next: 'Далее',
    invalid: 'Проверьте диапазоны дат и сумм. В сумме допускается до двух знаков после запятой.',
    applicationHint: 'Запрошенная в заявке сумма', ledgerHint: 'Проведённая финансовая сумма',
    statuses: { DRAFT: 'Создана', SUBMITTED: 'Отправлена', UNDER_REVIEW: 'На проверке', APPROVED: 'Подтверждена', REJECTED: 'Отклонена', CANCELLED: 'Отменена' },
    kinds: { PAYMENT_CAPTURE: 'Поступление', REFUND_PAYOUT: 'Возврат средств', REVERSAL: 'Корректировка' },
  },
};

export function AdminPaymentTransactionsPage({ language }: { language: Language }) {
  const t = copy[language];
  const [view, setView] = useState<View>('APPLICATIONS');
  const [draft, setDraft] = useState(blank);
  const [filters, setFilters] = useState(blank);
  const [page, setPage] = useState(0);
  const [rev, setRev] = useState(0);
  const [data, setData] = useState<Results>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [selected, setSelected] = useState<Row>();
  const [reviewBusy, setReviewBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const methods = ['VISA', 'MASTERCARD', 'HUMO', 'UZCARD', 'CASH'];
  const methodName = (method: string) => method === 'CASH' ? t.cash : method === 'MASTERCARD' ? 'Mastercard' : method;
  const dateFormat = new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'uz-UZ', {
    timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  const date = (value: string | null) => value ? dateFormat.format(new Date(value)) : '—';
  const amount = (row: Row) => row.amount.replace(/\B(?=(\d{3})+(?!\d)(?:\.|$))/g, ' ') + ' ' + row.currency;
  const masked = (row: Row) => row.cardLast4 ? '•••• ' + row.cardLast4 : '—';

  useEffect(() => {
    if (view === 'STATISTICS') return;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    setData(undefined);
    const query = new URLSearchParams({ view, page: String(page), size: String(pageSize) });
    for (const [name, value] of Object.entries(filters)) if (value) query.set(name, value);
    void fetchWithSessionRefresh('/api/admin/payments/transactions?' + query, {
      method: 'GET', language, signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error();
      const result = await response.json() as Results;
      if (!controller.signal.aborted) setData(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [view, page, language, filters, rev]);

  function apply(event: FormEvent) {
    event.preventDefault();
    const min = draft.min.trim().replace(',', '.');
    const max = draft.max.trim().replace(',', '.');
    const valid = (value: string) => !value || /^\d{1,17}(?:\.\d{1,2})?$/.test(value);
    const units = (value: string) => {
      const [whole, fraction = ''] = value.split('.');
      return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
    };
    if (!valid(min) || !valid(max) || (min && max && units(min) > units(max)) ||
        (draft.from && draft.to && draft.from > draft.to)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setPage(0);
    setFilters({ ...draft, q: draft.q.trim(), min, max });
  }

  const change = (key: keyof typeof blank, value: string) => setDraft(previous => ({ ...previous, [key]: value }));
  const detailFields = selected ? [
    [t.applicationId, selected.applicationId], [t.transactionId, selected.transactionId], [t.order, selected.orderNumber],
    [t.customer, selected.customer], [t.amount, amount(selected)], [t.method, methodName(selected.method)],
    [t.bank, selected.bankName], [t.card, masked(selected)], [t.status, t.statuses[selected.status]],
    [t.kind, selected.kind ? t.kinds[selected.kind] : null], [t.created, date(selected.createdAt)],
    [t.submitted, date(selected.submittedAt)], ...(selected.recordedAt ? [[t.recorded, date(selected.recordedAt)]] : []),
  ] : [];
  return <main className="min-h-screen bg-[#f7f6f2] text-slate-900" style={{ colorScheme: 'light' }}>
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6 sm:py-8">
      <header className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-green-100 text-green-800"><ReceiptText size={22} /></span>
        <h1 className="m-0 text-2xl font-bold sm:text-3xl">{t.title}</h1>
      </header>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border border-[#e1e6dc] bg-white p-1" role="group" aria-label={t.title}>
        {(['APPLICATIONS', 'LEDGER', 'STATISTICS'] as const).map(tab => <button key={tab} type="button" aria-pressed={view === tab}
          onClick={() => { setPage(0); setView(tab); }} className={'rounded-lg px-3 py-2 text-sm font-semibold transition-colors ' +
            (view === tab ? 'bg-green-100 text-green-900' : 'text-slate-600 hover:bg-slate-50')}>
          {tab === 'APPLICATIONS' ? t.applications : tab === 'LEDGER' ? t.ledger : language === 'ru' ? 'Статистика' : 'Statistika'}
        </button>)}
      </div>
      {view === 'STATISTICS' ? <AdminPaymentStatistics language={language} /> : <>
      <PaymentReportDownloads endpoint="/api/admin/payments/transactions/export" language={language}
        query={new URLSearchParams({ view, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) })} />
      <Button className="sm:!hidden" aria-expanded={filtersOpen} aria-controls="transaction-filters"
        icon={<ChevronDown size={16} className={filtersOpen ? 'rotate-180' : ''} />}
        onClick={() => setFiltersOpen(value => !value)}>{t.toggleFilters}</Button>
      <form id="transaction-filters" onSubmit={apply}
        className={(filtersOpen ? 'block' : 'hidden sm:block') + ' space-y-3 rounded-xl border border-[#e1e6dc] bg-white p-4'}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-700 sm:col-span-2">
            {t.search}<Input name="q" prefix={<Search size={15} />} maxLength={160} value={draft.q} onChange={e => change('q', e.target.value)} />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-700">
            {t.method}<Select aria-label={t.method} value={draft.method} onChange={value => change('method', value)}
              options={[{ label: t.all, value: '' }, ...methods.map(value => ({ label: methodName(value), value }))]} />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold text-slate-700">
            {t.status}<Select aria-label={t.status} value={draft.status} onChange={value => change('status', value)}
              options={[{ label: t.all, value: '' }, ...Object.entries(t.statuses).map(([value, label]) => ({ label, value }))]} />
          </label>
          {(['from', 'to'] as const).map(key => <label key={key} className="grid min-w-0 gap-1 text-xs font-semibold text-slate-700">
            {t[key]}<DatePicker locale={language === 'ru' ? ruDatePicker : uzCalendar} format="DD.MM.YYYY"
              placeholder={language === 'ru' ? 'ДД.ММ.ГГГГ' : 'KK.OO.YYYY'} value={draft[key] ? dayjs(draft[key]) : null}
              onChange={value => change(key, value ? value.format('YYYY-MM-DD') : '')} />
          </label>)}
          {(['min', 'max'] as const).map(key => <label key={key} className="grid min-w-0 gap-1 text-xs font-semibold text-slate-700">
            {t[key]}<Input name={key} inputMode="decimal" maxLength={20} value={draft[key]}
              onChange={e => change(key, e.target.value)} />
          </label>)}
        </div>
        {invalid && <Alert type="warning" showIcon title={t.invalid} />}
        <div className="flex flex-wrap gap-2">
          <Button htmlType="submit" type="primary" icon={<ListFilter size={16} />}>{t.filter}</Button>
          <Button onClick={() => { setDraft(blank); setFilters(blank); setPage(0); setInvalid(false); }}>{t.clear}</Button>
        </div>
      </form>
      <section aria-label={view === 'APPLICATIONS' ? t.applications : t.ledger} className="rounded-xl border border-[#e1e6dc] bg-white" aria-busy={loading}>
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="m-0 text-base font-bold">{view === 'APPLICATIONS' ? t.applications : t.ledger}</h2>
          <p className="mb-0 mt-1 text-xs text-slate-600">{view === 'APPLICATIONS' ? t.applicationHint : t.ledgerHint}</p>
        </div>
        {loading ? <div className="p-4"><Skeleton active paragraph={{ rows: 4 }} /></div>
          : failed ? <div className="p-4"><Alert type="error" showIcon title={t.failed}
            action={<Button onClick={() => setRev(value => value + 1)}>{t.retry}</Button>} /></div>
          : !data?.rows.length ? <p className="m-0 p-5 text-sm text-slate-600">{t.empty}</p>
          : <ul className="m-0 list-none divide-y divide-slate-100 p-0">
            {data.rows.map(row => <li data-payment-row key={view === 'LEDGER' ? row.transactionId! : row.applicationId}
              className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1.1fr_1fr_1fr_auto] lg:items-start">
              <div className="min-w-0">
                <strong className="block text-sm">{t.order} {row.orderNumber}</strong>
                <span className="block text-sm text-slate-600">{row.customer || '—'}</span>
                <span className="mt-1 block break-all text-xs text-slate-500">{t.applicationId} · {row.applicationId}</span>
                {row.transactionId && <span className="block break-all text-xs text-slate-500">{t.transactionId} · {row.transactionId}</span>}
              </div>
              <div><strong className="block text-sm tabular-nums">{amount(row)}</strong>
                <span className="text-xs text-slate-600">{methodName(row.method)}{row.cardLast4 && ' · ' + masked(row)}</span></div>
              <div className="flex flex-wrap items-start gap-1">
                <span className={'rounded-full px-2.5 py-1 text-xs font-semibold ' + statusTone[row.status]}>{t.statuses[row.status]}</span>
                {view === 'LEDGER' && row.kind && <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs text-green-900">{t.kinds[row.kind]}</span>}
              </div>
              <dl className="m-0 space-y-1 text-xs text-slate-600">
                <div><dt className="inline font-semibold">{t.created}</dt><dd className="ml-1 inline">{date(row.createdAt)}</dd></div>
                <div><dt className="inline font-semibold">{t.submitted}</dt><dd className="ml-1 inline">{date(row.submittedAt)}</dd></div>
                {view === 'LEDGER' && <div><dt className="inline font-semibold">{t.recorded}</dt><dd className="ml-1 inline">{date(row.recordedAt)}</dd></div>}
              </dl>
              <div><Button icon={<Eye size={15} />} onClick={() => setSelected(row)}>{t.details}</Button></div>
            </li>)}
          </ul>}
        {data && data.total > pageSize && <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 p-4">
          <Button aria-label={t.previous} icon={<ArrowLeft size={15} />} disabled={page === 0} onClick={() => setPage(page - 1)}>{t.previous}</Button>
          <span className="text-sm tabular-nums text-slate-600">{page + 1} / {Math.ceil(data.total / pageSize)}</span>
          <Button aria-label={t.next} icon={<ArrowRight size={15} />} disabled={(page + 1) * pageSize >= data.total} onClick={() => setPage(page + 1)}>{t.next}</Button>
        </div>}
      </section>
      </>}
    </div>
    <Modal title={t.details} width={780} open={!!selected} destroyOnHidden
      closable={!reviewBusy} keyboard={!reviewBusy} mask={{ closable: !reviewBusy }}
      onCancel={() => { if (!reviewBusy) setSelected(undefined); }}
      footer={<Button disabled={reviewBusy} onClick={() => setSelected(undefined)}>{t.close}</Button>} styles={{ container: { colorScheme: 'light' } }}>
      {selected?.submittedAt && <AdminPaymentReviewPanel key={selected.applicationId}
        id={selected.applicationId} language={language} onBusy={setReviewBusy}
        onChanged={status => { setSelected(row => row && { ...row, status }); setRev(value => value + 1); }} />}
      <dl className="m-0 mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 py-3">{detailFields.map(([label, value]) =>
        <div key={label} className="min-w-0"><dt className="text-xs text-slate-600">{label}</dt>
          <dd className="m-0 break-words text-sm font-semibold">{value || '—'}</dd></div>)}</dl>

    </Modal>
  </main>;
}

