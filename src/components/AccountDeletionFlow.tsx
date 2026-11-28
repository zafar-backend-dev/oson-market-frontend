import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';
import { clearPendingCheckoutDraft, useCart } from '../contexts/CartContext';

const text = {
  uz: {
    stages: ['Hisobni tasdiqlash', 'O‘chirish oqibatlari', 'Yakuniy rozilik', 'Hisobni o‘chirish'],
    send: 'Tasdiqlash havolasini yuborish',
    sent: 'Agar email faol hisobga bog‘langan bo‘lsa, tasdiqlash havolasi yuboriladi. Spam papkasini ham tekshiring.',
    intro: 'Davom etish uchun email orqali havola yuboramiz.',
    again: 'Yangi havola so‘rash',
    checking: 'Havola tekshirilmoqda…',
    invalid: 'Havola yaroqsiz, muddati o‘tgan yoki ishlatilgan. Yangi havola so‘rang.',
    error: 'So‘rovni bajarib bo‘lmadi. Birozdan so‘ng qayta urinib ko‘ring.',
    next: 'Davom etish', back: 'Orqaga', step: 'Bosqich', wait: 'Kuting…',
    consequence: 'Profil, profil rasmi, chat va hisobga bog‘langan sessiyalar hamda qurilma bildirishnoma ma’lumotlari tozalanadi.',
    retention: 'Faol buyurtma yoki qaytarimni yakunlash uchun zarur ma’lumotlar jarayon tugaguncha saqlanishi mumkin. Moliyaviy yozuvlar majburiy saqlash muddati davomida qoladi.',
    privacy: 'Maxfiylik siyosati',
    agreement: 'Hisobim va unga tegishli ma’lumotlarni o‘chirish oqibatlarini tushundim.',
    reason: 'Sabab (ixtiyoriy)', noReason: 'Sabab ko‘rsatmaslik',
    reasons: ['Maxfiylik', 'Hisobdan foydalanmayman', 'Boshqa sabab'],
    final: 'Tasdiqlaganingizdan so‘ng hisob bloklanadi, barcha qurilmalardagi sessiyalar bekor qilinadi va o‘chirish boshlanadi. Bu qarorni ortga qaytarib bo‘lmaydi.',
    remove: 'Hisobimni butunlay o‘chirish',
    status: 'Holatni tekshirish', pending: 'So‘rov qabul qilindi. O‘chirish jarayoni davom etmoqda.',
    failed: 'O‘chirish vaqtincha to‘xtadi. Tizim avtomatik qayta urinadi.', done: 'Hisob o‘chirildi.',
  },
  ru: {
    stages: ['Подтверждение аккаунта', 'Последствия удаления', 'Окончательное согласие', 'Удаление аккаунта'],
    send: 'Отправить ссылку для подтверждения',
    sent: 'Если с этим адресом связан активный аккаунт, мы отправим ссылку. Проверьте также папку «Спам».',
    intro: 'Чтобы продолжить, запросите ссылку по электронной почте.',
    again: 'Запросить новую ссылку',
    checking: 'Проверяем ссылку…',
    invalid: 'Ссылка недействительна, просрочена или уже использована. Запросите новую ссылку.',
    error: 'Не удалось выполнить запрос. Попробуйте ещё раз чуть позже.',
    next: 'Продолжить', back: 'Назад', step: 'Шаг', wait: 'Подождите…',
    consequence: 'Будут удалены профиль, его фотография, переписка, сеансы и данные уведомлений устройств, связанных с аккаунтом.',
    retention: 'Данные, необходимые для активного заказа или возврата, могут сохраняться до завершения операции. Финансовые записи сохраняются в течение обязательного срока.',
    privacy: 'Политика конфиденциальности',
    agreement: 'Я понимаю последствия удаления аккаунта и связанных с ним данных.',
    reason: 'Причина (необязательно)', noReason: 'Не указывать причину',
    reasons: ['Конфиденциальность', 'Не пользуюсь аккаунтом', 'Другая причина'],
    final: 'После подтверждения аккаунт будет заблокирован, сеансы на всех устройствах завершатся и начнётся удаление. Отменить это решение будет невозможно.',
    remove: 'Удалить мой аккаунт навсегда',
    status: 'Проверить статус', pending: 'Запрос принят. Удаление ещё выполняется.',
    failed: 'Удаление временно приостановлено. Система автоматически повторит попытку.', done: 'Аккаунт удалён.',
  },
};

type Request = (method: 'POST', path: string, body?: string, signal?: AbortSignal) => Promise<Response>;
const reasonValues = ['privacy', 'unused', 'other'];

export function AccountDeletionFlow({ language, request, eligible, accountId, onAccountDeleted }: {
  language: Language;
  request: Request;
  eligible: boolean;
  accountId?: string;
  onAccountDeleted?: () => void;
}) {
  const { clearCart } = useCart();
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [linkLanguage, setLinkLanguage] = useState<Language>();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState('');
  const [receipt, setReceipt] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<'invalid' | 'error'>();
  const t = text[linkLanguage ?? language];

  function send(action: string, payload: object, signal: AbortSignal) {
    return fetch(API_BASE_URL + '/api/site/account-deletion/' + action, {
      method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal,
      headers: { 'Content-Type': 'application/json', 'Accept-Language': language },
      body: JSON.stringify(payload),
    });
  }

  useEffect(() => {
    if (!token) return;
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);
    const [id, secret, extra] = token.split('.');
    if (!id || !secret || extra !== undefined) {
      setError('invalid');
      window.clearTimeout(timer);
      return;
    }
    let active = true;
    void send('inspect', { id, secret }, controller.signal).then(async (response) => {
      if (!active) return;
      if (!response.ok) { setError(response.status === 400 ? 'invalid' : 'error'); return; }
      const result = await response.json();
      if (!active) return;
      setMaskedEmail(result.maskedEmail);
      if (result.language === 'uz' || result.language === 'ru') setLinkLanguage(result.language);
    }).catch(() => { if (active) setError('error'); });
    return () => { active = false; window.clearTimeout(timer); controller.abort(); };
  }, [token, language]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const signal = AbortSignal.timeout(25000);
      if (receipt) {
        const response = await send('status', { receipt }, signal);
        if (!response.ok) throw new Error();
        setStatus((await response.json()).status);
      } else if (!token) {
        const response = eligible
          ? await request('POST', '/api/users/delete-account/request-link', undefined, signal)
          : await send('request-link', { email }, signal);
        if (!response.ok) throw new Error();
        setSent(true);
      } else if (step === 3 && confirmed) {
        const [id, secret] = token.split('.');
        const response = await send('confirm', { id, secret, confirmed, reason: reason || undefined }, signal);
        if (response.status === 400) { setError('invalid'); return; }
        if (!response.ok) throw new Error();
        const result = await response.json();
        setReceipt(result.receipt);
        setToken('');
        if (accountId && result.accountId === accountId) {
          clearCart();
          clearPendingCheckoutDraft();
          onAccountDeleted?.();
        }
      }
    } catch {
      setError('error');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function requestAgain() {
    setToken('');
    setMaskedEmail('');
    setStep(0);
    setConfirmed(false);
    setReason('');
    setSent(false);
    setError(undefined);
  }

  const primary = 'rounded-lg bg-green-700 px-4 py-3 font-semibold text-white disabled:opacity-60';
  return <section lang={linkLanguage ?? language} className="mt-6 space-y-4 border-t border-slate-200 pt-5">
    {error && <p role="alert" className="text-red-700">{t[error]}</p>}
    {receipt ? <form onSubmit={submit} className="space-y-3">
      <p role="status">{status === 'COMPLETED' ? t.done : status === 'FAILED' ? t.failed : t.pending}</p>
      {status !== 'COMPLETED' && <button className={primary} disabled={busy}>{busy ? t.wait : t.status}</button>}
    </form> : !token ? sent ? <>
      <p role="status">{t.sent}</p>
      <button type="button" className="underline" onClick={requestAgain}>{t.again}</button>
    </> : <form onSubmit={submit} className="space-y-3">
      <p>{t.intro}</p>
      {!eligible && <label className="block">Email
        <input className="mt-1 block w-full rounded-lg border border-slate-300 p-2" value={email}
          onChange={event => setEmail(event.target.value)} required type="email" autoComplete="email" maxLength={255} />
      </label>}
      <button className={primary} disabled={busy}>{busy ? t.wait : t.send}</button>
    </form> : error === 'invalid' || (!maskedEmail && error) ?
      <button type="button" className="underline" onClick={requestAgain}>{t.again}</button>
      : !maskedEmail ? <p role="status">{t.checking}</p>
      : <form onSubmit={submit} className="space-y-4">
        <p className="text-sm font-medium text-green-800">{t.step} {step + 1}/4</p>
        <h2 className="text-xl font-semibold" aria-live="polite">{t.stages[step]}</h2>
        {step === 0 && <p dir="ltr">{maskedEmail}</p>}
        {step === 1 && <>
          <p>{t.consequence}</p>
          <p>{t.retention}</p>
          <Link to="/privacy-policy" target="_blank" rel="noopener noreferrer" className="underline">{t.privacy}</Link>
        </>}
        {step === 2 && <>
          <label className="flex items-start gap-2">
            <input className="mt-1" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
            {t.agreement}
          </label>
          <label className="block">{t.reason}
            <select className="mt-1 block w-full rounded-lg border border-slate-300 p-2" value={reason}
              onChange={e => setReason(e.target.value)}>
              <option value="">{t.noReason}</option>
              {reasonValues.map((value, index) => <option key={value} value={value}>{t.reasons[index]}</option>)}
            </select>
          </label>
        </>}
        {step === 3 && <p className="rounded-lg bg-red-50 p-4 text-red-900">{t.final}</p>}
        <div className="flex flex-wrap items-center gap-3">
          {step > 0 && <button type="button" disabled={busy} className="rounded-lg border px-4 py-3"
            onClick={() => setStep(step - 1)}>{t.back}</button>}
          {step < 3 ? <button type="button" className={primary} disabled={step === 2 && !confirmed}
            onClick={() => setStep(step + 1)}>{t.next}</button>
            : <button type="submit" className="rounded-lg bg-red-700 px-4 py-3 font-semibold text-white disabled:opacity-60"
              disabled={busy || !confirmed}>{busy ? t.wait : t.remove}</button>}
        </div>
      </form>}
  </section>;
}
