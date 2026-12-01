import { SiteLogo } from './SiteLogo';
import { AccountDeletionFlow } from './AccountDeletionFlow';
import { LegalMarkdown } from './LegalMarkdown';
import { API_BASE_URL } from '../constants';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Language } from '../types/auth';

export function LegalLinks({ language, profile = false }: { language: Language; profile?: boolean }) {
  const ru = language === 'ru';
  const [version, setVersion] = useState('');
  useEffect(() => {
    if (!profile) return;
    let active = true;
    void import('@capacitor/core').then(async ({ Capacitor }) => {
      if (!Capacitor.isNativePlatform()) return;
      const { App } = await import('@capacitor/app');
      const info = await App.getInfo();
      if (active) setVersion(info.version);
    }).catch(() => {});
    return () => { active = false; };
  }, [profile]);
  const links = [
    ['/about', ru ? 'О нас' : 'Biz haqimizda'],
    ['/privacy-policy', ru ? 'Политика конфиденциальности' : 'Maxfiylik siyosati'],
    ['/terms', ru ? 'Условия использования' : 'Foydalanish shartlari'],
    ['/delete-account', ru ? 'Удалить аккаунт' : 'Hisobni o‘chirish'],
    ['/contact', profile ? (ru ? 'Помощь' : 'Yordam markazi') : (ru ? 'Связаться с нами' : 'Biz bilan bog‘lanish')],
  ];
  return <nav className="mx-auto flex max-w-5xl flex-wrap justify-center gap-x-5 gap-y-3 px-4 py-6 text-sm">
    {links.map(([path, label]) => <Link key={path} to={path} className="underline underline-offset-4">{label}</Link>)}
    {version && <span>{ru ? 'Версия приложения' : 'Ilova versiyasi'} {version}</span>}
  </nav>;
}

type Request = (method: 'POST', path: string, body?: string, signal?: AbortSignal) => Promise<Response>;

export function LegalPage({ kind, language, request, eligible, accountId, reviewerDeletion, onAccountDeleted }: {
  kind: 'privacy' | 'terms' | 'delete' | 'contact' | 'about';
  language: Language;
  request: Request;
  eligible: boolean;
  accountId?: string;
  reviewerDeletion?: boolean;
  onAccountDeleted?: () => void;
}) {
  const ru = language === 'ru';
  const titles = ru
    ? { privacy: 'Политика конфиденциальности', terms: 'Условия использования', delete: 'Удаление аккаунта', contact: 'Связаться с нами', about: 'О нас' }
    : { privacy: 'Maxfiylik siyosati', terms: 'Foydalanish shartlari', delete: 'Hisobni o‘chirish', contact: 'Biz bilan bog‘lanish', about: 'Biz haqimizda' };

  const [revision, setRevision] = useState<{ version: string; publishedAt: string; contentUz: string; contentRu: string } | null>();
  useEffect(() => {
    if (kind === 'about' || kind === 'contact' || kind === 'delete') return;
    const controller = new AbortController();
    void fetch(API_BASE_URL + '/api/site/legal/' + kind, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (response.status === 204) { setRevision(null); return; }
        if (!response.ok) throw new Error();
        const document = await response.json();
        if (!controller.signal.aborted) setRevision(document);
      }).catch(() => { if (!controller.signal.aborted) setRevision(null); });
    return () => controller.abort();
  }, [kind]);

  if (kind === 'delete') {
    return <main className="deletion-page">
      <Link className="deletion-brand" to="/" aria-label="Oson Market"><SiteLogo language={language} size="lg" imgClassName="!h-16 !max-w-[240px]" /></Link>
      <AccountDeletionFlow language={language} request={request} eligible={eligible}
        accountId={accountId} reviewerDeletion={reviewerDeletion} onAccountDeleted={onAccountDeleted} />
    </main>;
  }

  return <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:py-12">
    <article className="rounded-2xl border border-slate-200 p-5 sm:p-8">
      <h1 className="mb-6 text-2xl font-bold sm:text-3xl">{titles[kind]}</h1>
      {(kind === 'privacy' || kind === 'terms') && (revision ? <>
        <p className="mb-4 text-sm">{revision.version} · {new Date(revision.publishedAt).toLocaleDateString(language)}</p>
        <LegalMarkdown text={ru ? revision.contentRu : revision.contentUz} />
      </> : <p role="status">{revision === undefined ? (ru ? 'Загрузка…' : 'Yuklanmoqda…')
        : (ru ? 'Документ пока недоступен.' : 'Hujjat hozircha mavjud emas.')}</p>)}
      {kind === 'about' && <p>Oson Market</p>}
      {kind === 'contact' && <div className="grid gap-3"><a className="underline" href="mailto:ziyatovzafar98@gmail.com">ziyatovzafar98@gmail.com</a><a className="underline" href="tel:+905427325572">+90 542 732 55 72</a><Link className="underline" to="/chat">{ru ? 'Чат с поддержкой Oson Market' : 'Oson Market yordam xizmati bilan chat'}</Link></div>}
    </article>
  </main>;
}
