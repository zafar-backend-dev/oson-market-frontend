import { useEffect, useState, useSyncExternalStore } from 'react';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';

const DAY_MS = 86_400_000;
const listeners = new Set<() => void>();
let duration = 7;
let refreshTimer: number | undefined;
let refreshRequest: AbortController | undefined;

export function publishBadgeDays(days: number) {
  refreshRequest?.abort();
  duration = days;
  listeners.forEach(listener => listener());
}

function refreshDays() {
  if (refreshRequest || document.visibilityState === 'hidden') return;
  const request = new AbortController();
  refreshRequest = request;
  void fetch(API_BASE_URL + '/api/catalog/new-product-badge', { cache: 'no-store', signal: request.signal })
    .then(async response => {
      if (!response.ok) return;
      const { days } = await response.json();
      if (!request.signal.aborted && Number.isInteger(days) && days >= 0 && days <= 365 && days !== duration) {
        duration = days;
        listeners.forEach(listener => listener());
      }
    }).catch(() => {}).finally(() => { if (refreshRequest === request) refreshRequest = undefined; });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    refreshDays();
    refreshTimer = window.setInterval(refreshDays, 15_000);
    window.addEventListener('focus', refreshDays);
    window.addEventListener('online', refreshDays);
    document.addEventListener('visibilitychange', refreshDays);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    window.clearInterval(refreshTimer);
    window.removeEventListener('focus', refreshDays);
    window.removeEventListener('online', refreshDays);
    document.removeEventListener('visibilitychange', refreshDays);
    refreshRequest?.abort();
    refreshRequest = undefined;
  };
}

export function NewProductBadge({ createdAt, language }: { createdAt?: string | null; language: Language }) {
  const days = useSyncExternalStore(subscribe, () => duration);
  const [tick, update] = useState(0);
  const created = createdAt ? Date.parse(createdAt) : NaN;
  const expires = created + days * DAY_MS;
  const now = Date.now();
  const isNew = days > 0 && created <= now && now < expires;

  useEffect(() => {
    const remaining = expires - Date.now();
    if (!isNew || remaining <= 0) return;
    const timer = window.setTimeout(() => update(value => value + 1), Math.min(remaining, 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [expires, isNew, tick]);

  return isNew ? <span data-new-product className="pointer-events-none absolute left-2 top-2 z-20 rounded-full bg-[#166534] px-2.5 py-1 text-[11px] font-semibold leading-none text-white shadow-sm">
    {language === 'ru' ? 'Новинка' : 'Yangi'}
  </span> : null;
}
