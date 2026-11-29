import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { Alert, Button, Spin } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { SupportChat } from './SupportChat';
import { formatOrderDateTime } from '../utils/orderStatus';

type Props = ComponentProps<typeof SupportChat>;
type Message = { id: string; title: string; body: string; createdAt: string; readAt: string | null };
const path = '/api/profile/system-messages';

export function CustomerChat(props: Props) {
  const [params, setParams] = useSearchParams();
  const system = params.get('system') === '1';
  const [unread, setUnread] = useState(0);
  const [messages, setMessages] = useState<Message[]>();
  const [depth, setDepth] = useState(1);
  const [more, setMore] = useState(false);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<string>();
  const refresh = useCallback(() => setVersion((n) => n + 1), []);
  const ru = props.language === 'ru';

  useEffect(() => {
    let active = true;
    void props.request(path + '/unread').then(async (response) => {
      if (response.ok) {
        const data = await response.json();
        if (active) setUnread(data.count);
      }
    }).catch(() => {});
    if (system) {
      setError(false);
      setLoading(true);
      void (async () => {
        const rows: Message[] = [];
        let batch: Message[] = [];
        for (let page = 0; page < depth && active; page += 1) {
          const cursor = rows.at(-1)?.id;
          const response = await props.request(path + (cursor ? '?before=' + cursor : ''));
          if (!response.ok) throw new Error();
          batch = await response.json();
          rows.push(...batch);
          if (batch.length < 30) break;
        }
        if (active) {
          setMessages(rows);
          setMore(batch.length === 30);
        }
      })().catch(() => { if (active) setError(true); })
        .finally(() => { if (active) setLoading(false); });
    }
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

  async function read(id: string) {
    if (pending) return;
    setPending(id);
    setError(false);
    try {
      const result = await props.request(path + '/' + id + '/read', { method: 'POST' });
      if (!result.ok) throw new Error();
      setMessages((rows) => rows?.map((row) => row.id === id ? { ...row, readAt: new Date().toISOString() } : row));
      refresh();
    } catch { setError(true); }
    finally { setPending(undefined); }
  }

  return (
    <div className="mx-auto max-w-6xl bg-white">
      <nav aria-label={ru ? 'Чаты' : 'Suhbatlar'} className="flex flex-wrap gap-2 border-b border-slate-200 px-4 py-2" style={props.onBack ? { minHeight: 52, paddingTop: "calc(8px + env(safe-area-inset-top))" } : undefined}>
        {props.onBack && system && <Button onClick={props.onBack}>{ru ? 'Назад' : 'Orqaga'}</Button>}
        <Button type={system ? 'default' : 'primary'} onClick={() => setParams({})} aria-pressed={!system}>
          {ru ? 'Администратор' : 'Admin'}
        </Button>
        <Button type={system ? 'primary' : 'default'} onClick={() => setParams({ system: '1' })} aria-pressed={system}>
          {ru ? 'Системные сообщения' : 'Tizim xabarlari'} ({unread})
        </Button>
      </nav>
      <div hidden={system}><SupportChat {...props} active={!system} onSystemChanged={refresh} /></div>
      {system && <main className="space-y-3 px-4 pb-20 pt-4">
        {error && <Alert type="error" title={ru ? 'Не удалось загрузить данные.' : 'Ma’lumotni yuklab bo‘lmadi.'}
          action={<Button onClick={refresh}>{ru ? 'Повторить' : 'Qayta urinish'}</Button>} />}
        {!messages && !error && <Spin />}
        {messages?.length === 0 && <p>{ru ? 'Сообщений пока нет.' : 'Hozircha tizim xabarlari yo‘q.'}</p>}
        {messages?.map((message) => <article key={message.id}
          className="space-y-2 rounded-xl border border-slate-200 p-4 text-slate-900">
          <h2 className="font-semibold">{message.title}</h2>
          <p className="whitespace-pre-wrap break-words">{message.body}</p>
          <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
            <time dateTime={message.createdAt}>{formatOrderDateTime(message.createdAt, props.language)}</time>
            <span>{message.readAt ? (ru ? 'Прочитано' : 'O‘qilgan') : (ru ? 'Не прочитано' : 'O‘qilmagan')}</span>
            {!message.readAt && <Button size="small" loading={pending === message.id} onClick={() => void read(message.id)}>
              {ru ? 'Отметить прочитанным' : 'O‘qilgan deb belgilash'}
            </Button>}
          </div>
        </article>)}
        {more && <Button loading={loading} onClick={() => setDepth((n) => n + 1)}>{ru ? 'Загрузить ещё' : 'Yana yuklash'}</Button>}
      </main>}
    </div>
  );
}
