import { useEffect, useState } from 'react';
import type { Language } from '../types/auth';

type Entry = { reportId: string; requestedAt: string | null; completedAt: string | null; status: string };
type Report = {
  totals: Record<'total' | 'inProgress' | 'completed' | 'failed', number>;
  entries: Entry[];
};
type Request = (method: 'GET', path: string, body?: string, signal?: AbortSignal) => Promise<Response>;

const copy = {
  uz: {
    title: 'O‘chirilgan hisoblar', total: 'Jami', inProgress: 'Jarayonda', completed: 'O‘chirilgan', failed: 'Xatolik',
    id: 'Hisobot ID', requested: 'So‘rov sanasi', deleted: 'O‘chirilgan sana', status: 'Holati',
    pending: 'Kutilmoqda', processing: 'Jarayonda', unknown: 'Noma’lum',
    loading: 'Yuklanmoqda…', error: 'Hisobotni yuklab bo‘lmadi.', empty: 'Hisobotlar topilmadi.',
    retry: 'Qayta urinish', prev: 'Oldingi', next: 'Keyingi', page: 'Sahifa',
  },
  ru: {
    title: 'Удалённые аккаунты', total: 'Всего', inProgress: 'В процессе', completed: 'Удалено', failed: 'Ошибка',
    id: 'ID отчёта', requested: 'Дата запроса', deleted: 'Дата удаления', status: 'Статус',
    pending: 'Ожидает', processing: 'В процессе', unknown: 'Неизвестно',
    loading: 'Загрузка…', error: 'Не удалось загрузить отчёт.', empty: 'Отчётов нет.',
    retry: 'Повторить', prev: 'Назад', next: 'Далее', page: 'Страница',
  },
};

export function AdminDeletedAccountsPage({ language, request }: { language: Language; request: Request }) {
  const t = copy[language];
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [report, setReport] = useState<Report>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setReport(undefined);
    setFailed(false);
    void request('GET', '/api/admin/account-deletion-requests/report?page=' + page, undefined, controller.signal)
      .then(async response => {
        if (!response.ok) throw new Error();
        const payload: Report = await response.json();
        if (!controller.signal.aborted) setReport(payload);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [page, retry, request]);

  const formatter = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const date = (value: string | null) => value ? formatter.format(new Date(value)) : '—';
  const statuses: Record<string, string> = { PENDING: t.pending, PROCESSING: t.processing, COMPLETED: t.completed, FAILED: t.failed };

  return <main className="mx-auto max-w-6xl space-y-5 px-4 py-6">
    <h1 className="text-2xl font-semibold">{t.title}</h1>
    {failed ? <div role="alert" className="space-y-2">
      <p>{t.error}</p><button type="button" className="underline" onClick={() => setRetry(retry + 1)}>{t.retry}</button>
    </div> : !report ? <p role="status">{t.loading}</p> : <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(['total', 'inProgress', 'completed', 'failed'] as const).map(key => <div key={key} className="rounded-xl border border-slate-200 bg-white p-4">
          <dt className="text-sm text-slate-600">{t[key]}</dt>
          <dd className="mt-1 text-2xl font-semibold">{report.totals[key].toLocaleString(language)}</dd>
        </div>)}
      </dl>
      {report.entries.length === 0 ? <p>{t.empty}</p> : <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50"><tr>{[t.id, t.requested, t.deleted, t.status].map(label =>
            <th key={label} scope="col" className="whitespace-nowrap px-4 py-3">{label}</th>)}</tr></thead>
          <tbody>{report.entries.map(entry => <tr key={entry.reportId} className="border-t border-slate-200">
            <td className="px-4 py-3 font-mono">{entry.reportId}</td>
            <td className="whitespace-nowrap px-4 py-3">{date(entry.requestedAt)}</td>
            <td className="whitespace-nowrap px-4 py-3">{date(entry.completedAt)}</td>
            <td className="px-4 py-3">{statuses[entry.status] ?? t.unknown}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {(page > 0 || report.totals.total > 50) && <nav aria-label={t.page} className="flex items-center gap-3">
        <button type="button" disabled={page === 0} className="rounded border px-3 py-2 disabled:opacity-40" onClick={() => setPage(page - 1)}>{t.prev}</button>
        <span>{t.page} {page + 1}</span>
        <button type="button" disabled={(page + 1) * 50 >= report.totals.total} className="rounded border px-3 py-2 disabled:opacity-40" onClick={() => setPage(page + 1)}>{t.next}</button>
      </nav>}
    </>}
  </main>;
}
