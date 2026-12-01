import { Alert, Button, Modal, Progress } from 'antd';
import { Expand, ImagePlus, Send, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from '../constants';
import { fetchWithSessionRefresh, sessionManager } from '../services/sessionManager';
import type { Language } from '../types/auth';

const formats = ['image/png', 'image/jpeg', 'image/webp'];
const maxBytes = 8 * 1024 * 1024;
const labels = {
  uz: {
    title: 'To‘lov skrinshotini yuklash', help: 'Bank ilovasidagi muvaffaqiyatli o‘tkazma rasmini tanlang. PNG, JPG, JPEG yoki WEBP · 8 MB gacha.',
    choose: 'Rasm tanlash', replace: 'Almashtirish', remove: 'Olib tashlash', zoom: 'Kattalashtirish',
    send: 'To‘lovni tekshiruvga yuborish', cancel: 'Bekor qilish', close: 'Yopish',
    confirm: 'To‘lovni tekshiruvga yuborasizmi?', confirmText: 'O‘tkazma summasi va skrinshotni tekshiring. Yuborgandan keyin rasmni almashtira olmaysiz.',
    uploading: 'Rasm yuklanmoqda', submitting: 'Ariza yuborilmoqda', invalid: 'PNG, JPG, JPEG yoki WEBP formatidagi rasmni tanlang.',
    large: 'Rasm hajmi 8 MB dan oshmasligi kerak.', unreadable: 'Bu rasmni ochib bo‘lmadi. Boshqa fayl tanlang.',
    network: 'Ulanishni tekshirib, qayta urinib ko‘ring.', failed: 'Arizani yuborib bo‘lmadi.',
    success: 'To‘lov tekshirilmoqda', successText: 'Ariza yuborildi. To‘lov bankdagi tushum tekshirilgach tasdiqlanadi.',
  },
  ru: {
    title: 'Загрузить скриншот оплаты', help: 'Выберите скриншот успешного перевода из приложения банка. PNG, JPG, JPEG или WEBP · до 8 МБ.',
    choose: 'Выбрать изображение', replace: 'Заменить', remove: 'Удалить', zoom: 'Увеличить',
    send: 'Отправить оплату на проверку', cancel: 'Отмена', close: 'Закрыть',
    confirm: 'Отправить оплату на проверку?', confirmText: 'Проверьте сумму перевода и скриншот. После отправки заменить изображение нельзя.',
    uploading: 'Загрузка изображения', submitting: 'Отправка заявки', invalid: 'Выберите изображение в формате PNG, JPG, JPEG или WEBP.',
    large: 'Размер изображения не должен превышать 8 МБ.', unreadable: 'Не удалось открыть изображение. Выберите другой файл.',
    network: 'Проверьте подключение и повторите попытку.', failed: 'Не удалось отправить заявку.',
    success: 'Оплата проверяется', successText: 'Заявка отправлена. Оплату подтвердят после проверки поступления средств.',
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
  const [phase, setPhase] = useState<'upload' | 'submit'>();
  const [progress, setProgress] = useState(0);
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const uploaded = useRef<{ file: File; proofId: string } | null>(null);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => () => pending.current?.abort(), []);

  function choose(next?: File) {
    if (!next || pending.current) return;
    if (!formats.includes(next.type) && (next.type || !/\.(png|jpe?g|webp)$/i.test(next.name))) {
      setError(t.invalid);
      return;
    }
    if (!next.size || next.size > maxBytes) {
      setError(next.size ? t.large : t.invalid);
      return;
    }
    setError('');
    setInvalidPreview(false);
    setPreview('');
    setFile(next);
    uploaded.current = null;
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
    <input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
      onChange={event => { choose(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
    {file && preview && !invalidPreview && <button type="button" aria-label={t.zoom}
      className="relative grid w-full place-items-center overflow-hidden rounded-lg border border-[#e1e6dc] bg-slate-50"
      onClick={() => setZoom(true)}>
      <img alt={t.title} src={preview} className="h-44 w-full object-contain"
        onError={() => { setInvalidPreview(true); setError(t.unreadable); }} />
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
      {phase === 'upload' ? <>{t.uploading}<Progress percent={progress} /></> : t.submitting}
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

