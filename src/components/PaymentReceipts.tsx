import { Capacitor, registerPlugin } from '@capacitor/core';
import { Alert, Button, Modal, Skeleton } from 'antd';
import { Download, FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import type { Language } from '../types/auth';

type Receipt = { id: string; number: string; transactionId: string; amount: string; currency: string };
type Preview = { pages: number; png: string };
const FileSaver = registerPlugin<{ save(options: { name: string; mimeType: string; data: string }): Promise<{ saved: boolean }> }>('ChatFileSaver');
const labels = {
  uz: { refund: 'Qaytarim', title: 'To‘lov tasdiqnomalari', show: 'PDF ko‘rish', download: 'PDF yuklab olish', previous: 'Oldingi', next: 'Keyingi', failed: 'Tasdiqnomani yuklab bo‘lmadi.', retry: 'Qayta urinish' },
  ru: { refund: 'Возврат', title: 'Подтверждения оплаты', show: 'Открыть PDF', download: 'Скачать PDF', previous: 'Назад', next: 'Далее', failed: 'Не удалось загрузить подтверждение.', retry: 'Повторить' },
};

export function PaymentReceipts({ orderId, language, transactionId, refresh }: {
  orderId: string; language: Language; transactionId?: string; refresh?: unknown;
}) {
  const t = labels[language];
  const root = '/api/orders/' + orderId + '/payment-receipts';
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [selected, setSelected] = useState<Receipt>();
  const [page, setPage] = useState(0);
  const [preview, setPreview] = useState<Preview>();
  const [attempt, setAttempt] = useState(0);
  const [listAttempt, setListAttempt] = useState(0);
  const [listError, setListError] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const pdfPath = selected ? root + '/' + selected.id : undefined;

  useEffect(() => {
    const controller = new AbortController();
    setReceipts([]);
    setListError(false);
    void fetchWithSessionRefresh(root, { method: 'GET', language, signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json() as Receipt[];
        if (!controller.signal.aborted) setReceipts(data);
      }).catch(() => { if (!controller.signal.aborted) setListError(true); });
    return () => controller.abort();
  }, [root, language, transactionId, refresh, listAttempt]);

  useEffect(() => {
    if (!pdfPath) return;
    const controller = new AbortController();
    setPreview(undefined);
    setPreviewError(false);
    void fetchWithSessionRefresh(pdfPath + '/preview?page=' + page, { method: 'GET', language, signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json() as Preview;
        if (!controller.signal.aborted) setPreview(data);
      }).catch(() => { if (!controller.signal.aborted) setPreviewError(true); });
    return () => controller.abort();
  }, [pdfPath, language, page, attempt]);

  async function download() {
    if (!selected || !pdfPath || downloading) return;
    setDownloading(true);
    setDownloadError(false);
    try {
      const response = await fetchWithSessionRefresh(pdfPath, { method: 'GET', language });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) throw new Error();
      const blob = await response.blob();
      const name = selected.number + '.pdf';
      if (Capacitor.getPlatform() === 'android') {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = reject;
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.readAsDataURL(blob);
        });
        await FileSaver.save({ name, mimeType: 'application/pdf', data });
      } else {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = name;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }

  const visible = transactionId ? receipts.filter(receipt => receipt.transactionId === transactionId) : receipts;
  if (listError) return <Alert type="error" showIcon title={t.failed}
    action={<Button onClick={() => setListAttempt(value => value + 1)}>{t.retry}</Button>} />;
  if (!visible.length) return null;
  return <section data-payment-receipts className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-slate-900" style={{ colorScheme: 'light' }}>
    <h3 className="m-0 flex items-center gap-2 text-sm font-semibold"><FileText size={17} />{t.title}</h3>
    <ul className="m-0 list-none divide-y divide-slate-100 p-0">
      {visible.map(receipt => <li key={receipt.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <span className="min-w-0 break-all text-xs text-slate-600">{receipt.number.startsWith('OM-R-') && t.refund + ' · '}{receipt.number} · {receipt.amount} {receipt.currency}</span>
        <Button onClick={() => { setPage(0); setPreview(undefined); setPreviewError(false); setDownloadError(false); setSelected(receipt); }}>{t.show}</Button>
      </li>)}
    </ul>
    <Modal title={t.title} width={760} open={!!selected} onCancel={() => setSelected(undefined)} destroyOnHidden
      styles={{ container: { colorScheme: 'light' } }}
      footer={<Button icon={<Download size={17} />} type="primary" loading={downloading} onClick={() => void download()}>{t.download}</Button>}>
      {downloadError && <Alert type="error" showIcon title={t.failed} />}
      {previewError ? <Alert type="error" showIcon title={t.failed} action={<Button onClick={() => setAttempt(value => value + 1)}>{t.retry}</Button>} />
        : !preview ? <Skeleton active />
          : <>
            <img data-receipt-preview src={'data:image/png;base64,' + preview.png} alt={selected?.number} className="mx-auto block w-full max-w-[650px] rounded border border-slate-200" />
            {preview.pages > 1 && <div className="mt-2 flex items-center justify-between gap-2">
              <Button disabled={page === 0} onClick={() => setPage(page - 1)}>{t.previous}</Button>
              <span>{page + 1} / {preview.pages}</span>
              <Button disabled={page + 1 >= preview.pages} onClick={() => setPage(page + 1)}>{t.next}</Button>
            </div>}
          </>}
    </Modal>
  </section>;
}
