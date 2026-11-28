import { useEffect, useState } from 'react';
import { API_BASE_URL } from './constants';

export function useRecoveryMaintenance() {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function check() {
      try {
        const response = await fetch(API_BASE_URL + '/recovery-maintenance', {
          cache: 'no-store', credentials: 'omit', signal: controller.signal,
        });
        if (response.ok) {
          const status = await response.json();
          if (typeof status.active === 'boolean' && !controller.signal.aborted) setActive(status.active);
        }
      } catch {
        // Keep the last confirmed state while the connection is unavailable.
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(check, 5000);
      }
    }
    void check();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, []);
  return active;
}

export function RecoveryMaintenance({ language, onLanguage }: { language: 'uz' | 'ru'; onLanguage: (value: 'uz' | 'ru') => void }) {
  const ru = language === 'ru';
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f6f2] p-4 text-slate-900">
      <section className="grid w-full max-w-lg gap-4 rounded-xl border border-slate-200 bg-white p-6">
        <p className="font-semibold text-green-800">Oson Market</p>
        <h1 className="text-2xl font-semibold">{ru ? 'Технические работы' : 'Texnik xizmat'}</h1>
        <p role="status">{ru ? 'Магазин временно недоступен. Страница обновится автоматически, когда работы завершатся.' : 'Do‘kon vaqtincha yopiq. Texnik xizmat tugagach, sahifa avtomatik yangilanadi.'}</p>
        <label className="grid gap-1">
          {ru ? 'Язык' : 'Til'}
          <select className="rounded border border-slate-300 p-2" value={language}
            onChange={event => onLanguage(event.target.value === 'ru' ? 'ru' : 'uz')}>
            <option value="uz">O‘zbekcha</option>
            <option value="ru">Русский</option>
          </select>
        </label>
      </section>
    </main>
  );
}
