import { Alert, Button } from 'antd';
import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import type { Language } from '../types/auth';

type Format = 'XLSX' | 'PDF';

export function PaymentReportDownloads({ endpoint, query, language, disabled }: {
  endpoint: string; query: URLSearchParams; language: Language; disabled?: boolean;
}) {
  const [busy, setBusy] = useState<Format>();
  const [error, setError] = useState(false);
  const active = useRef<AbortController | null>(null);
  const ru = language === 'ru';
  useEffect(() => () => active.current?.abort(), []);

  async function download(format: Format) {
    if (active.current || disabled) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(format);
    setError(false);
    const params = new URLSearchParams(query);
    params.set('format',format);
    try {
      const response = await fetchWithSessionRefresh(endpoint + '?' + params, {
        method: 'GET', language, signal: controller.signal,
      });
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'oson-market-finance.' + format.toLowerCase();
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      if (!controller.signal.aborted) setError(true);
    } finally {
      if (active.current === controller) active.current = null;
      if (!controller.signal.aborted) setBusy(undefined);
    }
  }

  return <div data-payment-export className="space-y-2" style={{ colorScheme: 'light' }}>
    <div className="flex flex-wrap gap-2">
      {(['XLSX','PDF'] as const).map(format => {
        const name = format === 'XLSX' ? 'Excel' : 'PDF';
        return <Button key={format} icon={<Download size={15} />} disabled={disabled || busy !== undefined}
          loading={busy === format} onClick={() => void download(format)}>
          {ru ? 'Скачать ' + name : name + ' yuklab olish'}
        </Button>;
      })}
    </div>
    {error && <Alert showIcon type="error" title={ru ? 'Не удалось скачать отчёт.' : 'Hisobotni yuklab bo‘lmadi.'} />}
  </div>;
}

