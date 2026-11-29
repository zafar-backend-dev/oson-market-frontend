import { useRef, useState } from 'react';
import { Alert, Button, Input, Select } from 'antd';
import { fetchWithSessionRefresh, sessionManager } from '../services/sessionManager';
import { adminUserApi } from '../services/adminUserApi';
import type { Language } from '../types/auth';
import type { AdminUserRecord } from '../types/adminUser';

const fields = ['titleUz', 'bodyUz', 'titleRu', 'bodyRu'] as const;
const initial = { titleUz: '', bodyUz: '', titleRu: '', bodyRu: '' };

export function AdminSystemMessageForm({ language }: { language: Language }) {
  const ru = language === 'ru';
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [recipient, setRecipient] = useState<string>();
  const [content, setContent] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState(false);
  const [count, setCount] = useState<number>();
  const pending = useRef(false);
  const searchSequence = useRef(0);

  async function search() {
    const token = sessionManager.getCurrentAccessToken();
    if (!token || !query.trim()) return;
    const id = ++searchSequence.current;
    setSearching(true);
    setError(false);
    try {
      const result = await adminUserApi.listUsers(token, { q: query.trim(), role: 'USER', size: 20 }, language);
      if (id === searchSequence.current) setUsers(result.content);
    } catch { if (id === searchSequence.current) setError(true); }
    finally { if (id === searchSequence.current) setSearching(false); }
  }

  async function send() {
    const accessToken = sessionManager.getCurrentAccessToken();
    if (!accessToken || pending.current || (!all && !recipient) || fields.some((key) => !content[key].trim())) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    setCount(undefined);
    try {
      const response = await fetchWithSessionRefresh('/api/admin/system-messages', {
        method: 'POST', accessToken, language, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all, recipient: all ? null : recipient, content }),
      });
      if (!response.ok) throw new Error();
      setCount((await response.json()).count);
      setContent(initial);
    } catch { setError(true); }
    finally { pending.current = false; setBusy(false); }
  }

  return <main className="mx-auto max-w-5xl px-4 py-6 sm:px-8">
    <h1 className="text-2xl font-bold text-slate-900">{ru ? 'Отправить системное сообщение' : 'Tizim xabari yuborish'}</h1>
    <div className="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <Select className="w-full sm:w-72" disabled={busy} value={all ? 'all' : 'one'}
        onChange={(value) => setAll(value === 'all')} options={[
          { value: 'one', label: ru ? 'Одному пользователю' : 'Bitta foydalanuvchiga' },
          { value: 'all', label: ru ? 'Всем пользователям' : 'Barcha foydalanuvchilarga' },
        ]} />
      {!all && <div className="flex flex-wrap gap-2">
        <Input.Search className="max-w-sm" value={query} maxLength={255} loading={searching} disabled={busy}
          onChange={(e) => { searchSequence.current += 1; setSearching(false); setQuery(e.target.value); setUsers([]); setRecipient(undefined); }}
          onSearch={() => void search()} placeholder={ru ? 'Имя пользователя или email' : 'Login yoki email'} />
        <Select className="min-w-52" disabled={busy} value={recipient} onChange={setRecipient}
          placeholder={ru ? 'Выберите пользователя' : 'Foydalanuvchini tanlang'}
          loading={searching} notFoundContent={ru ? 'Пользователи не найдены' : 'Foydalanuvchilar topilmadi'}
          options={users.map((user) => {
            const name = [user.firstName, user.lastName].filter(Boolean).join(' ');
            return { value:user.id, label:[name, user.email].filter(Boolean).join(' · ') || user.username };
          })} />
      </div>}
      <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
        {fields.map((key) => {
          const title = key.startsWith('title');
          const label = (title ? (ru ? 'Заголовок' : 'Sarlavha') : (ru ? 'Текст' : 'Matn')) + ' (' + key.slice(-2).toUpperCase() + ')';
          const props = { value: content[key], disabled: busy, 'aria-label': label, placeholder: label,
            maxLength: title ? 160 : 4000,
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
              setContent((current) => ({ ...current, [key]: e.target.value })) };
          return <label key={key} className="space-y-1.5">
            <span className="block text-sm font-semibold text-slate-700">{label}</span>
            {title ? <Input {...props} /> : <Input.TextArea rows={4} {...props} />}
          </label>;
        })}
      </div>
      <Button type="primary" loading={busy} disabled={(!all && !recipient) || fields.some((key) => !content[key].trim())}
        onClick={() => void send()}>{ru ? 'Отправить' : 'Yuborish'}</Button>
      {count !== undefined && <Alert type="success" title={(ru ? 'Получателей: ' : 'Qabul qiluvchilar: ') + count} />}
      {error && <Alert type="error" title={ru ? 'Не удалось выполнить действие.' : 'Amal bajarilmadi.'} />}
    </div>
  </main>;
}
