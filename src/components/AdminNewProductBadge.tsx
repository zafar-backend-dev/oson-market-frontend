import { useEffect, useState } from 'react';
import { Button, InputNumber } from 'antd';
import { API_BASE_URL } from '../constants';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import type { Language } from '../types/auth';
import { publishBadgeDays } from './NewProductBadge';

export function AdminNewProductBadge({ language }: { language: Language }) {
  const ru = language === 'ru';
  const [saved, setSaved] = useState<number>();
  const [days, setDays] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<'saved' | 'error'>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(API_BASE_URL + '/api/catalog/new-product-badge', { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data: { days: number } = await response.json();
        if (!controller.signal.aborted) { setSaved(data.days); setDays(data.days); }
      }).catch(() => { if (!controller.signal.aborted) setNotice('error'); });
    return () => controller.abort();
  }, [retry]);

  const valid = days !== null && Number.isInteger(days) && days >= 0 && days <= 365;
  async function save() {
    if (!valid || busy || days === saved) return;
    setBusy(true);
    setNotice(undefined);
    try {
      const response = await fetchWithSessionRefresh('/api/admin/catalog/new-product-badge', {
        method: 'PUT', language, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days }),
      });
      if (!response.ok) throw new Error();
      const result: { days: number } = await response.json();
      setSaved(result.days);
      setDays(result.days);
      publishBadgeDays(result.days);
      setNotice('saved');
    } catch {
      setNotice('error');
    } finally {
      setBusy(false);
    }
  }

  return <section className="space-y-2 rounded-xl border border-[#e6e4dd] bg-white p-4">
    <h2 className="font-semibold">{ru ? 'Срок показа метки «Новинка»' : '«Yangi» belgisi muddati'}</h2>
    <p className="text-sm text-slate-600">{ru ? 'От 0 до 365 дней с даты создания товара. 0 отключает метку.' : 'Mahsulot yaratilgan sanadan 0–365 kun. 0 belgini o‘chiradi.'}</p>
    <div className="flex flex-wrap items-center gap-2">
      <InputNumber aria-label={ru ? 'Количество дней' : 'Kunlar soni'} min={0} max={365} step={1}
        value={days} onChange={setDays} disabled={saved === undefined || busy} />
      <Button type="primary" loading={busy} disabled={saved === undefined || !valid || saved === days} onClick={() => void save()}>
        {ru ? 'Сохранить' : 'Saqlash'}
      </Button>
      {notice === 'error' && saved === undefined && <Button onClick={() => { setNotice(undefined); setRetry(n => n + 1); }}>
        {ru ? 'Повторить' : 'Qayta urinish'}
      </Button>}
    </div>
    {notice === 'saved' && <p role="status" className="text-sm text-green-800">{ru ? 'Сохранено.' : 'Saqlandi.'}</p>}
    {notice === 'error' && <p role="alert" className="text-sm text-red-800">{ru ? 'Не удалось загрузить или сохранить настройку.' : 'Sozlamani yuklash yoki saqlash amalga oshmadi.'}</p>}
  </section>;
}
