import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../constants';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import { decodeChatImage } from '../services/chatImage';
import { brandBannerUrl, useBrandingVersions } from '../services/brandingVersions';
import { AVATAR_MAX_SOURCE_BYTES, prepareAvatarFile } from '../utils/avatarUpload';
import type { Language } from '../types/auth';

export function AdminBrandAssets({ language }: { language: Language }) {
  return <div className="grid gap-4 lg:grid-cols-2">
    <BannerEditor language={language} bannerLanguage="uz" />
    <BannerEditor language={language} bannerLanguage="ru" />
  </div>;
}

function BannerEditor({ language, bannerLanguage }: { language: Language; bannerLanguage: Language }) {
  const ru = language === 'ru';
  const versions = useBrandingVersions();
  const bannerVersion = bannerLanguage === 'ru' ? versions.bannerRuVersion : versions.bannerVersion;
  const label = bannerLanguage === 'ru' ? (ru ? 'Русский баннер' : 'Ruscha banner')
    : (ru ? 'Узбекский баннер' : 'O‘zbekcha banner');
  const [selected, setSelected] = useState<File>();
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!selected) { setPreview(''); return; }
    const url = URL.createObjectURL(selected);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selected]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setNotice('');
    setFailed(false);
    try { await action(); }
    catch {
      setFailed(true);
      setNotice(ru ? 'Не удалось обработать изображение или запрос.' : 'Rasm yoki so‘rovni qayta ishlab bo‘lmadi.');
    } finally { setBusy(false); }
  }

  async function save(remove: boolean) {
    const body = remove ? undefined : new FormData();
    if (body && selected) body.append('file', selected);
    const response = await fetchWithSessionRefresh('/api/admin/site/brand-banner?lang=' + bannerLanguage, {
      method: remove ? 'DELETE' : 'PUT', language, body,
    });
    if (!response.ok) throw new Error();
    setSelected(undefined);
    window.dispatchEvent(new Event('oson-branding-updated'));
    setNotice(remove ? (ru ? 'Баннер удалён.' : 'Banner o‘chirildi.') : (ru ? 'Баннер сохранён.' : 'Banner saqlandi.'));
  }

  async function download(kind: 'logo' | 'banner') {
    const banner = kind === 'banner';
    const response = await fetch(banner && bannerVersion
      ? brandBannerUrl(bannerVersion, bannerLanguage) : API_BASE_URL + '/api/site/logo');
    if (!response.ok) throw new Error();
    const image = await decodeChatImage(new File([await response.blob()], 'branding.png', { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    canvas.width = banner ? 1024 : 512;
    canvas.height = banner ? 500 : 512;
    const context = canvas.getContext('2d', { alpha: !banner });
    if (!context) throw new Error();
    if (banner) {
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    const scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob || (!banner && blob.size > 1024 * 1024)) throw new Error();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = banner ? 'oson-market-banner-' + bannerLanguage + '-1024x500.png' : 'oson-market-logo-512x512.png';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const source = preview || (bannerVersion ? brandBannerUrl(bannerVersion, bannerLanguage) : '');
  const button = 'rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-50';
  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
    <h2 className="text-lg font-semibold">{label}</h2>
    <input type="file" accept="image/*,.svg,.heic,.heif" disabled={busy}
      aria-label={ru ? 'Выбрать баннер' : 'Banner tanlash'}
      onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        void run(async () => {
          setSelected(undefined);
          if (file.size > AVATAR_MAX_SOURCE_BYTES) throw new Error();
          setSelected(await prepareAvatarFile(file, true));
        });
      }} />
    {source && <div className="grid gap-3 sm:grid-cols-2">
      {['bg-white', 'bg-slate-950'].map(background => <div className={`rounded-lg border p-2 ${background}`} key={background}>
        <img src={source} alt={ru ? 'Предпросмотр баннера' : 'Banner ko‘rinishi'} className="mx-auto h-28 w-full object-contain" />
      </div>)}
    </div>}
    {notice && <p role={failed ? 'alert' : 'status'}>{notice}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={busy || !selected} onClick={() => void run(() => save(false))}>{ru ? 'Сохранить баннер' : 'Bannerni saqlash'}</button>
      <button type="button" className={button} disabled={busy || !bannerVersion} onClick={() => {
        if (window.confirm(ru ? 'Удалить баннер бренда?' : 'Brend banneri o‘chirilsinmi?')) void run(() => save(true));
      }}>{ru ? 'Удалить баннер' : 'Bannerni o‘chirish'}</button>
    </div>
    <h3 className="font-semibold">Google Play</h3>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={button} disabled={busy} onClick={() => void run(() => download('logo'))}>{ru ? 'Логотип 512×512' : 'Logo 512×512'}</button>
      <button type="button" className={button} disabled={busy || !bannerVersion} onClick={() => void run(() => download('banner'))}>{ru ? 'Баннер 1024×500' : 'Banner 1024×500'}</button>
    </div>
  </section>;
}
