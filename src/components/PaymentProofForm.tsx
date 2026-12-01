import { Alert, Button, Modal, Progress } from 'antd';
import { Expand, ImagePlus, Send, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../constants';
import { fetchWithSessionRefresh, sessionManager } from '../services/sessionManager';
import { preparePaymentProofImage, readPaymentProofAsDataUrl } from '../services/paymentProofImage';
import type { Language } from '../types/auth';

const labels = {
  uz: {
    title: 'To\u2018lov skrinshotini yuklash', help: 'Bank ilovasidagi muvaffaqiyatli o\u2018tkazma rasmini tanlang. PNG, JPG, JPEG, WEBP, HEIC yoki HEIF \u2014 8 MB gacha.',
    choose: 'Rasm tanlash', replace: 'Almashtirish', remove: 'Olib tashlash', zoom: 'Kattalashtirish',
    send: 'To\u2018lovni tekshiruvga yuborish', cancel: 'Bekor qilish', close: 'Yopish',
    confirm: 'To\u2018lovni tekshiruvga yuborasizmi?', confirmText: 'O\u2018tkazma summasi va skrinshotni tekshiring. Yuborgandan keyin rasmni almashtira olmaysiz.',
    preparing: 'Rasm tayyorlanmoqda', uploading: 'Rasm yuklanmoqda', submitting: 'Ariza yuborilmoqda',
    invalid: 'PNG, JPG, JPEG, WEBP, HEIC yoki HEIF formatidagi haqiqiy rasmni tanlang.',
    large: 'Rasm hajmi 8 MB dan oshmasligi kerak.', unreadable: 'Bu rasmni ochib bo\u2018lmadi. Boshqa fayl tanlang.',
    network: 'Ulanishni tekshirib, qayta urinib ko\u2018ring.', failed: 'Arizani yuborib bo\u2018lmadi.',
    success: 'To\u2018lov tekshirilmoqda', successText: 'Ariza yuborildi. To\u2018lov bankdagi tushum tekshirilgach tasdiqlanadi.',
  },
  ru: {
    title: '\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044c \u0441\u043a\u0440\u0438\u043d\u0448\u043e\u0442 \u043e\u043f\u043b\u0430\u0442\u044b', help: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0441\u043d\u0438\u043c\u043e\u043a \u0443\u0441\u043f\u0435\u0448\u043d\u043e\u0433\u043e \u043f\u0435\u0440\u0435\u0432\u043e\u0434\u0430 \u0438\u0437 \u0431\u0430\u043d\u043a\u043e\u0432\u0441\u043a\u043e\u0433\u043e \u043f\u0440\u0438\u043b\u043e\u0436\u0435\u043d\u0438\u044f. PNG, JPG, JPEG, WEBP, HEIC \u0438\u043b\u0438 HEIF \u2014 \u0434\u043e 8 \u041c\u0411.',
    choose: '\u0412\u044b\u0431\u0440\u0430\u0442\u044c \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u0435', replace: '\u0417\u0430\u043c\u0435\u043d\u0438\u0442\u044c', remove: '\u0423\u0434\u0430\u043b\u0438\u0442\u044c', zoom: '\u0423\u0432\u0435\u043b\u0438\u0447\u0438\u0442\u044c',
    send: '\u041e\u0442\u043f\u0440\u0430\u0432\u0438\u0442\u044c \u043e\u043f\u043b\u0430\u0442\u0443 \u043d\u0430 \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0443', cancel: '\u041e\u0442\u043c\u0435\u043d\u0430', close: '\u0417\u0430\u043a\u0440\u044b\u0442\u044c',
    confirm: '\u041e\u0442\u043f\u0440\u0430\u0432\u0438\u0442\u044c \u043e\u043f\u043b\u0430\u0442\u0443 \u043d\u0430 \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0443?', confirmText: '\u041f\u0440\u043e\u0432\u0435\u0440\u044c\u0442\u0435 \u0441\u0443\u043c\u043c\u0443 \u043f\u0435\u0440\u0435\u0432\u043e\u0434\u0430 \u0438 \u0441\u043a\u0440\u0438\u043d\u0448\u043e\u0442. \u041f\u043e\u0441\u043b\u0435 \u043e\u0442\u043f\u0440\u0430\u0432\u043a\u0438 \u0437\u0430\u043c\u0435\u043d\u0438\u0442\u044c \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u0435 \u0431\u0443\u0434\u0435\u0442 \u043d\u0435\u043b\u044c\u0437\u044f.',
    preparing: '\u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0430 \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u044f', uploading: '\u0417\u0430\u0433\u0440\u0443\u0437\u043a\u0430 \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u044f', submitting: '\u041e\u0442\u043f\u0440\u0430\u0432\u043a\u0430 \u0437\u0430\u044f\u0432\u043a\u0438',
    invalid: '\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u043a\u043e\u0440\u0440\u0435\u043a\u0442\u043d\u044b\u0439 \u0444\u0430\u0439\u043b PNG, JPG, JPEG, WEBP, HEIC \u0438\u043b\u0438 HEIF.',
    large: '\u0420\u0430\u0437\u043c\u0435\u0440 \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u044f \u043d\u0435 \u0434\u043e\u043b\u0436\u0435\u043d \u043f\u0440\u0435\u0432\u044b\u0448\u0430\u0442\u044c 8 \u041c\u0411.', unreadable: '\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043e\u0442\u043a\u0440\u044b\u0442\u044c \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u0435. \u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u043e\u0439 \u0444\u0430\u0439\u043b.',
    network: '\u041f\u0440\u043e\u0432\u0435\u0440\u044c\u0442\u0435 \u043f\u043e\u0434\u043a\u043b\u044e\u0447\u0435\u043d\u0438\u0435 \u0438 \u043f\u043e\u043f\u0440\u043e\u0431\u0443\u0439\u0442\u0435 \u0435\u0449\u0451 \u0440\u0430\u0437.', failed: '\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043e\u0442\u043f\u0440\u0430\u0432\u0438\u0442\u044c \u0437\u0430\u044f\u0432\u043a\u0443.',
    success: '\u041e\u043f\u043b\u0430\u0442\u0430 \u043d\u0430 \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0435', successText: '\u0417\u0430\u044f\u0432\u043a\u0430 \u043e\u0442\u043f\u0440\u0430\u0432\u043b\u0435\u043d\u0430. \u041e\u043f\u043b\u0430\u0442\u0430 \u0431\u0443\u0434\u0435\u0442 \u043f\u043e\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043d\u0430 \u043f\u043e\u0441\u043b\u0435 \u043f\u0440\u043e\u0432\u0435\u0440\u043a\u0438 \u043f\u043e\u0441\u0442\u0443\u043f\u043b\u0435\u043d\u0438\u044f \u0441\u0440\u0435\u0434\u0441\u0442\u0432 \u0432 \u0431\u0430\u043d\u043a\u0435.',
  },
};

export function PaymentProofStatus({ language }: { language: Language }) {
  const t = labels[language];
  return <Alert type="success" showIcon role="status" title={t.success} description={t.successText} />;
}

export function PaymentProofForm({ endpoint, language, onSubmitted }: {
  endpoint: string; language: Language; onSubmitted: () => void;
}) {
  const t = labels[language];
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [invalidPreview, setInvalidPreview] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [phase, setPhase] = useState<'prepare' | 'upload' | 'submit'>();
  const [progress, setProgress] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const previewFallbackAttempted = useRef(false);
  const previewFallbackFile = useRef<File | undefined>(undefined);
  const pending = useRef<AbortController | null>(null);
  const preparing = useRef(false);
  const uploaded = useRef<{ file: File; proofId: string } | null>(null);

  useEffect(() => {
    if (!file) return;
    let disposed = false;
    let objectUrl: string | undefined;
    previewFallbackAttempted.current = false;
    previewFallbackFile.current = file;

    try {
      objectUrl = URL.createObjectURL(file);
      setPreview(objectUrl);
    } catch {
      console.info('[payment-proof-image]', { stage: 'preview-url', result: 'blob-url-unavailable',
        mimeType: file.type || '(empty)', extension: file.name.split('.').pop()?.toLowerCase() || '(none)',
        sizeBytes: file.size });
      void readPaymentProofAsDataUrl(file).then(dataUrl => {
        if (!disposed) setPreview(dataUrl);
      }).catch(() => {
        if (!disposed) {
          setInvalidPreview(true);
          setError(t.unreadable);
          console.info('[payment-proof-image]', { stage: 'preview-data-url', result: 'filereader-failed' });
        }
      });
    }

    return () => {
      disposed = true;
      if (previewFallbackFile.current === file) previewFallbackFile.current = undefined;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);
  useEffect(() => () => pending.current?.abort(), []);

  async function choose(next?: File) {
    if (!next || pending.current || preparing.current) return;
    preparing.current = true;
    setPhase('prepare');
    setError('');
    try {
      const prepared = await preparePaymentProofImage(next);
      setInvalidPreview(false);
      setPreview('');
      setFile(prepared);
      uploaded.current = null;
    } catch (failure) {
      const reason = failure instanceof Error ? failure.message : 'invalid';
      const diagnosticCode = reason === 'tooLarge' || reason === 'unreadable' || reason === 'invalid' ? reason : 'unknown';
      console.info('[payment-proof-image]', { stage: 'prepare', result: 'failed', code: diagnosticCode,
        mimeType: next.type || '(empty)', extension: next.name.split('.').pop()?.toLowerCase() || '(none)',
        sizeBytes: next.size });
      setError(reason === 'tooLarge' ? t.large : reason === 'unreadable' ? t.unreadable : t.invalid);
      setFile(undefined);
      setPreview('');
      setInvalidPreview(false);
      uploaded.current = null;
    } finally {
      preparing.current = false;
      setPhase(undefined);
    }
  }

  async function send() {
    if (!confirm || !file || invalidPreview || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setConfirm(false);
    setError('');
    setProgress(0);
    try {
      let saved = uploaded.current;
      if (saved?.file !== file) {
        setPhase('upload');
        const proofId = await uploadProof(endpoint, file, language, controller.signal, setProgress);
        saved = { file, proofId };
        uploaded.current = saved;
      }
      setPhase('submit');
      const response = await fetchWithSessionRefresh(endpoint + '/submit', {
        method: 'POST', language, signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proofId: saved.proofId }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || body?.status !== 'SUBMITTED') throw new Error(body?.message || t.failed);
      if (!controller.signal.aborted) onSubmitted();
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error && failure.message ? failure.message : t.network);
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setPhase(undefined);
    }
  }

  return <section data-payment-proof className="space-y-3 rounded-xl border border-[#dce8db] bg-white p-4 sm:p-5">
    <h2 className="m-0 flex items-center gap-2 text-lg font-bold"><ImagePlus size={20} className="shrink-0 text-[#157742]" />{t.title}</h2>
    <p className="m-0 text-sm text-slate-600">{t.help}</p>
    <input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif,.png,.jpg,.jpeg,.webp,.heic,.heif"
      onChange={event => { void choose(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
    {file && preview && !invalidPreview && <button type="button" aria-label={t.zoom}
      className="relative grid w-full place-items-center overflow-hidden rounded-lg border border-[#e1e6dc] bg-slate-50"
      onClick={() => setZoom(true)}>
      <img alt={t.title} src={preview} className="h-44 w-full object-contain"
        onError={() => {
          if (!file || file !== previewFallbackFile.current || previewFallbackAttempted.current || preview.startsWith('data:')) {
            setInvalidPreview(true);
            setError(t.unreadable);
            console.info('[payment-proof-image]', { stage: 'preview-data-url', result: 'failed' });
            return;
          }
          previewFallbackAttempted.current = true;
          console.info('[payment-proof-image]', { stage: 'preview-url', result: 'retry-with-filereader-data-url',
            mimeType: file.type || '(empty)', extension: file.name.split('.').pop()?.toLowerCase() || '(none)',
            sizeBytes: file.size });
          void readPaymentProofAsDataUrl(file).then(dataUrl => {
            if (file === previewFallbackFile.current) setPreview(dataUrl);
          }).catch(() => {
            if (file === previewFallbackFile.current) {
              setInvalidPreview(true);
              setError(t.unreadable);
              console.info('[payment-proof-image]', { stage: 'preview-data-url', result: 'failed' });
            }
          });
        }} />
      <Expand aria-hidden="true" size={18} className="absolute bottom-2 right-2 rounded bg-white p-0.5 text-slate-800" />
    </button>}
    <div className="flex flex-wrap gap-2">
      <Button icon={<ImagePlus size={16} />} disabled={!!phase} onClick={() => picker.current?.click()}>
        {file ? t.replace : t.choose}
      </Button>
      {file && <Button icon={<Trash2 size={16} />} disabled={!!phase} onClick={() => {
        setFile(undefined); setPreview(''); setInvalidPreview(false); setError(''); uploaded.current = null;
      }}>{t.remove}</Button>}
    </div>
    {phase && <div role="status" className="text-sm text-slate-700">
      {phase === 'prepare' ? t.preparing : phase === 'upload' ? <>{t.uploading}<Progress percent={progress} /></> : t.submitting}
    </div>}
    {error && <Alert role="alert" type="error" showIcon title={error} />}
    <Button type="primary" className="max-w-full" icon={<Send size={16} />} loading={!!phase}
      disabled={!file || !preview || invalidPreview} onClick={() => setConfirm(true)}>{t.send}</Button>
    <Modal title={t.title} open={zoom} onCancel={() => setZoom(false)} width={920}
      footer={<Button onClick={() => setZoom(false)}>{t.close}</Button>} styles={{ container: { colorScheme: 'light' } }}>
      {zoom && <img alt={t.title} src={preview} className="max-h-[70dvh] w-full object-contain" />}
    </Modal>
    <Modal title={t.confirm} open={confirm} okText={t.send} cancelText={t.cancel}
      onOk={() => void send()} onCancel={() => setConfirm(false)} styles={{ container: { colorScheme: 'light' } }}>
      <p className="m-0 text-slate-700">{t.confirmText}</p>
    </Modal>
  </section>;
}

async function uploadProof(endpoint: string, file: File, language: Language, signal: AbortSignal,
  reportProgress: (percent: number) => void) {
  const t = labels[language];
  const form = new FormData();
  form.append('file', file);
  function request(token?: string): Promise<XMLHttpRequest> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) { reject(signal.reason); return; }
      const xhr = new XMLHttpRequest();
      const abort = () => xhr.abort();
      xhr.open('PUT', API_BASE_URL + endpoint + '/proof');
      xhr.responseType = 'json';
      xhr.timeout = 120_000;
      xhr.setRequestHeader('Accept-Language', language);
      if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.upload.onprogress = event => {
        if (event.lengthComputable) reportProgress(Math.round(100 * event.loaded / event.total));
      };
      xhr.onload = () => resolve(xhr);
      xhr.onerror = xhr.ontimeout = () => reject(new Error(t.network));
      xhr.onabort = () => reject(signal.reason);
      xhr.onloadend = () => signal.removeEventListener('abort', abort);
      signal.addEventListener('abort', abort);
      xhr.send(form);
    });
  }
  let response = await request(await sessionManager.ensureValidAccessToken(language));
  if (response.status === 401 && !signal.aborted) {
    const session = await sessionManager.refreshSession(language, 'reactive-401');
    reportProgress(0);
    response = await request(session.accessToken);
  }
  if (response.status !== 200 || !response.response?.proofId) {
    throw new Error(response.status === 413 ? t.large : response.response?.message || t.failed);
  }
  return response.response.proofId as string;
}

