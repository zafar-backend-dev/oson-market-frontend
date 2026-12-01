import { ExpandableChatText } from './ExpandableChatText';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import { Alert, Button, ConfigProvider, Spin, theme } from 'antd';
import { Capacitor } from '@capacitor/core';
import { ArrowLeft, Bell, ChevronRight, Headphones } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { SupportChat, type ChatPreview } from './SupportChat';
import { formatOrderDateTime } from '../utils/orderStatus';
import './customerChat.css';

type Props = ComponentProps<typeof SupportChat>;
type Message = { id: string; title: string; body: string; createdAt: string; readAt: string | null; hasTarget?: boolean };
const path = '/api/profile/system-messages';

export function CustomerChat(props: Props) {
  const navigate = useNavigate();
  const [invalidTargets, setInvalidTargets] = useState<string[]>([]);
  const [params, setParams] = useSearchParams();
  const system = params.get('system') === '1';
  const admin = !system && params.get('thread') === 'admin';
  const [systemUnread, setSystemUnread] = useState(0);
  const [adminUnread, setAdminUnread] = useState(0);
  const [preview, setPreview] = useState<ChatPreview>();
  const [messages, setMessages] = useState<Message[]>();
  const [depth, setDepth] = useState(1);
  const [more, setMore] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const articles = useRef<HTMLElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const native = Capacitor.isNativePlatform();
  const readInFlight = useRef(new Set<string>());
  const refresh = useCallback(() => setVersion(n => n + 1), []);
  async function openTarget(id: string) {
    try {
      const response = await props.request(path + '/' + encodeURIComponent(id) + '/target');
      if (!response.ok) throw new Error();
      const target = await response.json() as { path: string };
      if (!/^\/products\/[a-f0-9-]{36}#comments$/i.test(target.path)) throw new Error();
      navigate(target.path);
    } catch {
      setInvalidTargets(items => [...items, id]);
    }
  }
  const ru = props.language === 'ru';
  const t = ru
    ? { chats:'Чат', admin:'Поддержка', system:'Системные сообщения', empty:'Сообщений пока нет',
        back:'Назад', error:'Не удалось загрузить данные.', retry:'Повторить', more:'Загрузить ещё', unread:'Непрочитано' }
    : { chats:'Chat', admin:'Admin', system:'Tizim xabarlari', empty:'Hozircha xabarlar yo‘q',
        back:'Orqaga', error:'Ma’lumotni yuklab bo‘lmadi.', retry:'Qayta urinish', more:'Yana yuklash', unread:'O‘qilmagan' };
  const returnToList = () => setParams({}, { replace:true });

  useEffect(() => {
    const viewport = window.visualViewport;
    const syncViewport = () => {
      if (viewport && !native) shell.current?.style.setProperty('--chat-viewport', viewport.height + 'px');
    };
    syncViewport();
    viewport?.addEventListener('resize', syncViewport);
    return () => {
      viewport?.removeEventListener('resize', syncViewport);
    };
  }, [native]);

  useEffect(() => {
    let active = true;
    void props.request(path + '/unread').then(async response => {
      if (!response.ok) return;
      const data = await response.json();
      if (active) setSystemUnread(data.count);
    }).catch(() => {});
    setError(false);
    setLoading(true);
    void (async () => {
      const rows: Message[] = [];
      let batch: Message[] = [];
      for (let page = 0; page < (system ? depth : 1) && active; page += 1) {
        const cursor = rows.at(-1)?.id;
        const response = await props.request(path + (cursor ? '?before=' + cursor : ''));
        if (!response.ok) throw new Error();
        batch = await response.json();
        rows.push(...batch);
        if (batch.length < 30) break;
      }
      if (active) { setMessages(rows); setMore(batch.length === 30); }
    })().catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version, system, props.request, depth]);

  useEffect(() => {
    window.addEventListener('oson-system-message-push', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('oson-system-message-push', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  useEffect(() => {
    if (!system || !articles.current) return;
    const nodes = [...articles.current.querySelectorAll<HTMLElement>('[data-unread-id]')];
    const observer = new IntersectionObserver(entries => {
      if (document.visibilityState !== 'visible') return;
      for (const entry of entries) {
        const id = (entry.target as HTMLElement).dataset.unreadId;
        if (!entry.isIntersecting || !id || readInFlight.current.has(id)) continue;
        readInFlight.current.add(id);
        void props.request(path + '/' + id + '/read', { method:'POST' }).then(response => {
          if (!response.ok) throw new Error();
          setMessages(rows => rows?.map(row => row.id === id ? {...row, readAt:new Date().toISOString()} : row));
          refresh();
        }).catch(() => setError(true)).finally(() => { readInFlight.current.delete(id); });
      }
    });
    const observe = () => nodes.forEach(node => { observer.unobserve(node); observer.observe(node); });
    observe();
    document.addEventListener('visibilitychange', observe);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', observe); };
  }, [system, messages, props.request, refresh]);

  const conversations = [
    { label:t.admin, icon:Headphones, preview:preview?.text, time:preview?.createdAt, count:adminUnread, query:'thread=admin' },
    { label:t.system, icon:Bell, preview:messages?.[0]?.title, time:messages?.[0]?.createdAt, count:systemUnread, query:'system=1' },
  ];
  return (
    <ConfigProvider theme={{ algorithm: theme.defaultAlgorithm, token: { colorBgBase: '#ffffff', colorTextBase: '#0f172a' } }}>
    <div ref={shell} className="customer-chat mx-auto flex max-w-5xl flex-col overflow-hidden bg-white text-slate-900"
      data-native={native} style={{ colorScheme: 'light' }}>
      {!admin && !system && <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-8 sm:py-10" style={native ? { paddingTop:'calc(24px + env(safe-area-inset-top))' } : undefined}>
        <header className="mb-6 flex items-center gap-3">
          {props.onBack && <Button icon={<ArrowLeft size={18}/>} onClick={props.onBack} aria-label={t.back} />}
          <h1 className="text-2xl font-bold sm:text-3xl">{t.chats}</h1>
        </header>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {conversations.map(({ label, icon:Icon, preview:text, time, count, query }) =>
            <button type="button" key={label} onClick={() => setParams(query)}
              className="flex w-full items-center gap-4 border-b border-slate-100 px-4 py-5 text-left last:border-0 hover:bg-emerald-50/50 sm:px-6">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-800"><Icon size={23}/></span>
              <span className="min-w-0 flex-1"><span className="block font-semibold">{label}</span><span className="block truncate text-sm text-slate-500">{text || t.empty}</span></span>
              <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-slate-500">
                {time && <time dateTime={time}>{formatOrderDateTime(time, props.language)}</time>}
                {count > 0 && <span aria-label={t.unread + ' ' + count} className="rounded-full bg-emerald-700 px-2 py-0.5 text-white">{count}</span>}
              </span>
              <ChevronRight size={18} className="shrink-0 text-slate-400"/>
            </button>)}
        </div>
      </main>}
      <div className={admin ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        <SupportChat {...props} onBack={returnToList} active={admin} onSystemChanged={refresh} onPreview={setPreview} onUnreadCount={setAdminUnread} />
      </div>
      {system && <main className="flex min-h-0 flex-1 flex-col bg-[#f5f8f6]">
        <header className="flex shrink-0 items-center gap-3 border-b border-emerald-100 px-4 py-4 sm:px-8" style={native ? {paddingTop:'calc(16px + env(safe-area-inset-top))'} : undefined}>
          <Button icon={<ArrowLeft size={18}/>} onClick={returnToList} aria-label={t.back}/>
          <Bell size={20} className="text-emerald-700"/><h1 className="text-lg font-bold">{t.system}</h1>
        </header>
        <section ref={articles} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-8">
        {error && <Alert type="error" title={t.error} action={<Button onClick={refresh}>{t.retry}</Button>}/>}
        {!messages && !error && <Spin/>}
        {messages?.length === 0 && <p className="py-10 text-center text-slate-500">{t.empty}</p>}
        {messages?.map(message => <article key={message.id} data-unread-id={message.readAt ? undefined : message.id}
          className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm sm:p-6">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold text-emerald-950">{message.title}</h2>
            <time className="text-xs text-slate-500" dateTime={message.createdAt}>{formatOrderDateTime(message.createdAt, props.language)}</time>
          </div>
          <div className="text-sm text-slate-700"><ExpandableChatText text={message.body} language={props.language} /></div>
          {message.hasTarget && (invalidTargets.includes(message.id)
            ? <p role="status" className="mt-2 text-xs text-slate-500">{ru ? 'Обсуждение недоступно.' : 'Muhokamaga kirib bo‘lmaydi.'}</p>
            : <Button className="mt-2" onClick={() => void openTarget(message.id)}>
                {ru ? 'Открыть обсуждение' : 'Muhokamani ochish'}
              </Button>)}
        </article>)}
        {more && <Button loading={loading} onClick={() => setDepth(n => n + 1)}>{t.more}</Button>}
        </section>
      </main>}
    </div>
    </ConfigProvider>
  );
}
