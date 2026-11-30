import { useSyncExternalStore } from 'react';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';

type Versions = { logoVersion: string | null; bannerVersion: string | null; bannerRuVersion: string | null };
const key = 'oson-branding-versions:' + API_BASE_URL;
let versions: Versions = { logoVersion: null, bannerVersion: null, bannerRuVersion: null };
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
  if (saved) versions = { ...versions, ...saved };
} catch {
  // Storage may be unavailable.
}

const listeners = new Set<() => void>();
let pending: Promise<void> | undefined;

async function refresh(force = false) {
  if (pending) {
    if (force) void pending.then(() => refresh(true));
    return;
  }
  if (!force && document.visibilityState === 'hidden') return;
  pending = (async () => {
    try {
      const response = await fetch(API_BASE_URL + '/api/site/branding', { cache: 'no-cache' });
      if (!response.ok) return;
      const data = await response.json();
      const next: Versions = {
        logoVersion: data.logoVersion ?? null,
        bannerVersion: data.bannerVersion ?? null,
        bannerRuVersion: data.bannerRuVersion ?? null,
      };
      if (Object.keys(next).every(key => next[key as keyof Versions] === versions[key as keyof Versions])) return;
      versions = next;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Storage is optional. */ }
      listeners.forEach(listener => listener());
    } catch {
      // Keep the last known public assets while offline.
    }
  })().finally(() => { pending = undefined; });
  return pending;
}

const onUpdate = () => void refresh(true);
const onVisible = () => void refresh();
let timer: number | undefined;

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    onVisible();
    timer = window.setInterval(onVisible, 15000);
    window.addEventListener('focus', onVisible);
    window.addEventListener('oson-branding-updated', onUpdate);
    document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    window.clearInterval(timer);
    window.removeEventListener('focus', onVisible);
    window.removeEventListener('oson-branding-updated', onUpdate);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

export function useBrandingVersions() {
  return useSyncExternalStore(subscribe, () => versions);
}

export function brandBannerUrl(version: string, language: Language = 'uz'): string {
  return API_BASE_URL + '/api/site/brand-banner?lang=' + language + '&v=' + encodeURIComponent(version);
}
