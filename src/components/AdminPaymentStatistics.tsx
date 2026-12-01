import { PaymentReportDownloads } from './PaymentReportDownloads';
import { Alert, Button, DatePicker, Select, Skeleton } from 'antd';
import ruDatePicker from 'antd/es/date-picker/locale/ru_RU';
import uzDatePicker from 'antd/es/date-picker/locale/uz_UZ';
import type { Dayjs } from 'dayjs';
import { Activity, ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import type { Language } from '../types/auth';
import { DailyTrendChart, type DailyChartSeriesConfig } from './StatisticsCharts';

type Period = 'TODAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM';
type Row = { currency: string; dimension: 'TOTAL' | 'METHOD' | 'DAY' | 'MONTH'; method: string | null; bucket: string | null;
  gross: string; refunded: string; net: string; transactions: number; approved: number; pending: number; rejected: number };
type Report = { from: string; to: string; rows: Row[] };
const uzCalendar = { ...uzDatePicker, lang: { ...uzDatePicker.lang, locale: 'uz-latn' } };
const periods = ['TODAY', 'WEEK', 'MONTH', 'YEAR', 'CUSTOM'] as const;
const copy = {
  uz: { periods: { TODAY: 'Bugun', WEEK: 'Shu hafta', MONTH: 'Shu oy', YEAR: 'Shu yil', CUSTOM: 'Sana oralig‘i' },
    from: 'Boshlanish', to: 'Tugash', apply: 'Qo‘llash', currency: 'Valyuta', gross: 'Tushum', refunded: 'Qaytarildi', net: 'Sof tushum',
    transactions: 'Tranzaksiyalar', approved: 'Tasdiqlangan', pending: 'Tekshiruvda', rejected: 'Rad etilgan',
    chart: 'Tushum dinamikasi', day: 'Kunlik', month: 'Oylik', methods: 'To‘lov usullari', method: 'Usul', cash: 'Naqd pul',
    empty: 'Bu davrda moliyaviy harakat yo‘q.', fail: 'Statistikani yuklab bo‘lmadi.', retry: 'Qayta urinish',
    invalid: 'Sana oralig‘ini tekshiring.', timezone: 'Toshkent vaqti' },
  ru: { periods: { TODAY: 'Сегодня', WEEK: 'Эта неделя', MONTH: 'Этот месяц', YEAR: 'Этот год', CUSTOM: 'Период' },
    from: 'Начало', to: 'Конец', apply: 'Применить', currency: 'Валюта', gross: 'Поступления', refunded: 'Возвращено', net: 'Чистые поступления',
    transactions: 'Транзакции', approved: 'Подтверждено', pending: 'На проверке', rejected: 'Отклонено',
    chart: 'Динамика поступлений', day: 'По дням', month: 'По месяцам', methods: 'Способы оплаты', method: 'Способ', cash: 'Наличные',
    empty: 'За этот период нет финансовых операций.', fail: 'Не удалось загрузить статистику.', retry: 'Повторить',
    invalid: 'Проверьте даты.', timezone: 'Время Ташкента' },
};

function chartPoints(report: Report, currency: string, dimension: 'DAY' | 'MONTH') {
  const monthly = dimension === 'MONTH';
  const first = new Date((monthly ? report.from.slice(0, 7) + '-01' : report.from) + 'T00:00:00Z');
  const end = new Date(report.to + 'T00:00:00Z');
  if ((end.getTime() - first.getTime()) / 86_400_000 > (monthly ? 3650 : 366)) {
    return report.rows.filter(row => row.currency === currency && row.dimension === dimension && row.bucket)
      .map(row => ({ date: row.bucket!, gross: row.gross, refunded: row.refunded }));
  }

  const rows = new Map(report.rows.filter(row => row.currency === currency && row.dimension === dimension)
    .map(row => [row.bucket, row]));
  const points = [];
  for (const date = first; date <= end; monthly ? date.setUTCMonth(date.getUTCMonth() + 1) : date.setUTCDate(date.getUTCDate() + 1)) {
    const key = date.toISOString().slice(0, 10);
    const row = rows.get(key);
    points.push({ date: key, gross: row?.gross ?? '0.00', refunded: row?.refunded ?? '0.00' });
  }
  return points;
}

export function AdminPaymentStatistics({ language }: { language: Language }) {
  const t = copy[language];
  const [period, setPeriod] = useState<Period>('TODAY');
  const [from, setFrom] = useState<Dayjs | null>(null);
  const [to, setTo] = useState<Dayjs | null>(null);
  const [range, setRange] = useState<{ from: string; to: string }>();
  const [report, setReport] = useState<Report>();
  const [currency, setCurrency] = useState('');
  const [dimension, setDimension] = useState<'DAY' | 'MONTH'>('DAY');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setReport(undefined);
    setError('');
    if (period === 'CUSTOM' && !range) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const query = new URLSearchParams({ period, ...(period === 'CUSTOM' ? range : {}) });
    void fetchWithSessionRefresh('/api/admin/payments/statistics?' + query, { method: 'GET', language, signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error(response.status === 400 ? t.invalid : t.fail);
        const result = await response.json() as Report;
        if (controller.signal.aborted) return;
        setReport(result);
        setCurrency(current => result.rows.some(row => row.currency === current) ? current : result.rows[0]?.currency ?? '');
      }).catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : t.fail);
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt, language, period, range, t.fail, t.invalid]);

  const total = report?.rows.find(row => row.currency === currency && row.dimension === 'TOTAL');
  const methods = report?.rows.filter(row => row.currency === currency && row.dimension === 'METHOD') ?? [];
  const currencies = report?.rows.filter(row => row.dimension === 'TOTAL').map(row => row.currency) ?? [];
  const integer = new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'uz-UZ');
  const money = (value: string) => {
    const [major, minor] = value.split('.');
    return (major === '-0' ? '−0' : integer.format(BigInt(major))) + (minor ? ',' + minor : '') + ' ' + currency;
  };
  const series: DailyChartSeriesConfig[] = [
    { key: 'gross', label: t.gross, color: '#15803d', shape: 'circle' },
    { key: 'refunded', label: t.refunded, color: '#b45309', shape: 'diamond' },
  ];

  return <div data-payment-statistics className="space-y-4">
    <div className="space-y-3 rounded-xl border border-[#e1e6dc] bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        {periods.map(item => <Button key={item} type={period === item ? 'primary' : 'default'} aria-pressed={period === item}
          onClick={() => { setPeriod(item); setDimension(item === 'YEAR' ? 'MONTH' : 'DAY'); }}>{t.periods[item]}</Button>)}
        {currencies.length > 0 && <Select className="ml-auto min-w-24" aria-label={t.currency} value={currency} onChange={setCurrency}
          options={currencies.map(value => ({ value, label: value }))} />}
      </div>
      {period === 'CUSTOM' && <form className="flex flex-wrap items-center gap-2" onSubmit={event => {
        event.preventDefault();
        if (!from || !to || to.isBefore(from, 'day')) { setError(t.invalid); return; }
        setRange({ from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD') });
      }}>
        <DatePicker value={from} onChange={setFrom} placeholder={t.from} format="DD.MM.YYYY" locale={language === 'ru' ? ruDatePicker : uzCalendar} />
        <DatePicker value={to} onChange={setTo} placeholder={t.to} format="DD.MM.YYYY" locale={language === 'ru' ? ruDatePicker : uzCalendar} />
        <Button type="primary" htmlType="submit">{t.apply}</Button>
      </form>}
      {report && <PaymentReportDownloads endpoint="/api/admin/payments/statistics/export" language={language}
        query={new URLSearchParams({ period: 'CUSTOM', from: report.from, to: report.to, ...(currency ? { currency } : {}) })} />}
      {report && <p className="m-0 text-xs text-slate-500">{report.from} — {report.to} · {t.timezone}</p>}
    </div>
    {error && <Alert showIcon type="error" title={error} action={error !== t.invalid && <Button onClick={() => setAttempt(value => value + 1)}>{t.retry}</Button>} />}
    {loading ? <div className="rounded-xl bg-white p-4"><Skeleton active /></div>
      : report && !total ? <p className="rounded-xl border border-[#e1e6dc] bg-white p-4 text-sm text-slate-600">{t.empty}</p>
      : report && total && <>
        <dl className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {([[t.gross, money(total.gross), ArrowDownLeft], [t.refunded, money(total.refunded), ArrowUpRight],
            [t.net, money(total.net), Wallet], [t.transactions, integer.format(total.transactions), Activity]] as const)
            .map(([label, value, Icon]) => <div key={label} className="min-w-0 rounded-xl border border-[#e1e6dc] bg-white p-3 sm:p-4">
              <dt className="flex items-center gap-2 text-sm text-slate-600"><Icon size={16} className="shrink-0 text-green-700" />{label}</dt>
              <dd className="m-0 mt-2 break-words text-base font-bold tabular-nums sm:text-xl">{value}</dd>
            </div>)}
        </dl>
        <dl className="m-0 flex flex-wrap gap-x-6 gap-y-2 rounded-xl border border-[#e1e6dc] bg-white p-3 text-sm">
          {([[t.approved, total.approved], [t.pending, total.pending], [t.rejected, total.rejected]] as const)
            .map(([label, value]) => <div key={label} className="flex gap-2"><dt className="text-slate-600">{label}</dt>
              <dd className="m-0 font-semibold tabular-nums">{integer.format(value)}</dd></div>)}
        </dl>
        <section className="rounded-xl border border-[#e1e6dc] bg-white p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-base font-bold">{t.chart}</h2>
            <div className="flex gap-1">
              {(['DAY', 'MONTH'] as const).map(item => <Button key={item} aria-pressed={dimension === item}
                type={dimension === item ? 'primary' : 'default'} onClick={() => setDimension(item)}>{item === 'DAY' ? t.day : t.month}</Button>)}
            </div>
          </div>
          <DailyTrendChart key={currency + dimension} language={language} points={chartPoints(report, currency, dimension)}
            series={series} formatValue={value => money(String(value))} />
        </section>
        <section className="rounded-xl border border-[#e1e6dc] bg-white p-3 sm:p-4">
          <h2 className="mb-3 mt-0 text-base font-bold">{t.methods}</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-sm">
              <thead className="bg-green-50 text-green-950"><tr>{[t.method, t.gross, t.refunded, t.net, t.transactions, t.approved, t.pending, t.rejected]
                .map(label => <th scope="col" className="px-3 py-2 font-semibold" key={label}>{label}</th>)}</tr></thead>
              <tbody>{methods.map(row => <tr key={row.method} className="border-b border-slate-100">
                <th scope="row" className="whitespace-nowrap px-3 py-2 font-medium">{row.method === 'CASH' ? t.cash : row.method === 'MASTERCARD' ? 'Mastercard' : row.method}</th>
                {[money(row.gross), money(row.refunded), money(row.net), integer.format(row.transactions), integer.format(row.approved),
                  integer.format(row.pending), integer.format(row.rejected)].map((value,index) => <td key={index} className="whitespace-nowrap px-3 py-2 tabular-nums">{value}</td>)}
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      </>}
  </div>;
}

