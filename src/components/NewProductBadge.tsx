import { useEffect, useState } from 'react';
import type { Language } from '../types/auth';

const NEW_PRODUCT_MS = 7 * 24 * 60 * 60 * 1000;

export function NewProductBadge({ createdAt, language }: { createdAt?: string | null; language: Language }) {
  const [now, setNow] = useState(Date.now);
  const created = createdAt ? Date.parse(createdAt) : NaN;
  const expires = created + NEW_PRODUCT_MS;
  const isNew = created <= now && now < expires;

  useEffect(() => {
    const remaining = expires - Date.now();
    if (!isNew || remaining <= 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), remaining);
    return () => window.clearTimeout(timer);
  }, [expires, isNew]);

  return isNew ? <span data-new-product className="pointer-events-none absolute left-2 top-2 z-20 rounded-full bg-[#166534] px-2.5 py-1 text-[11px] font-semibold leading-none text-white shadow-sm">
    {language === 'ru' ? 'Новинка' : 'Yangi'}
  </span> : null;
}
