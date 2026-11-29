import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../constants';

type Versions = { logoVersion: string | null; bannerVersion: string | null };

export function useBrandingVersions() {
  const [versions, setVersions] = useState<Versions>({ logoVersion: null, bannerVersion: null });

  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function refresh() {
      if (loading || document.visibilityState === 'hidden') return;
      loading = true;
      try {
        const response = await fetch(API_BASE_URL + '/api/site/branding', { cache: 'no-store', signal: controller.signal });
        if (!response.ok) return;
        const next: Versions = await response.json();
        if (!controller.signal.aborted) setVersions(previous =>
          previous.logoVersion === next.logoVersion && previous.bannerVersion === next.bannerVersion ? previous : next);
      } catch {
        // Keep the last known assets while offline.
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    window.addEventListener('oson-branding-updated', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('oson-branding-updated', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return versions;
}

export function brandBannerUrl(version: string): string {
  return API_BASE_URL + '/api/site/brand-banner?v=' + encodeURIComponent(version);
}
