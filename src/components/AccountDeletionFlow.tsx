import { Archive, ArrowLeft, ArrowRight, Check, CircleAlert, ClipboardCheck, Clock3, LoaderCircle, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import './AccountDeletionFlow.css';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';
import { clearPendingCheckoutDraft, useCart } from '../contexts/CartContext';

const text = {
  uz: {
    confirmTitle: 'Ishonchingiz komilmi?',
    cancel: 'Bekor qilish',
    confirmDelete: 'Ha, hisobni o‘chirish',
    title: 'Hisobni o‘chirish',
    progress: 'Tasdiqlash bosqichlari',
    descriptions: ['Quyidagi email o‘chiriladigan hisobga tegishli ekanini tekshiring.', 'Hisobingiz bilan bog‘liq ma’lumotlarga nima bo‘lishini ko‘rib chiqing.', 'Davom etish uchun oqibatlarni tushunganingizni tasdiqlang.', 'Hisobni o‘chirishdan oldin qaroringizni yana bir bor tekshiring.'],
    deletedLabel: 'O‘chiriladigan ma’lumotlar', retainedLabel: 'Saqlanishi mumkin bo‘lgan yozuvlar',
    expiry: 'Tasdiqlash havolasi 15 daqiqa amal qiladi.',
    sentTitle: 'Pochtangizni tekshiring', pendingTitle: 'O‘chirish so‘rovi qabul qilindi',
    failedTitle: 'Jarayon vaqtincha to‘xtadi', invalidTitle: 'Havola yaroqsiz',
    home: 'Do‘konga qaytish', help: 'Yordam',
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
    confirmTitle: 'Вы уверены?',
    cancel: 'Отмена',
    confirmDelete: 'Да, удалить аккаунт',
    title: 'Удаление аккаунта',
    progress: 'Этапы подтверждения',
    descriptions: ['Убедитесь, что адрес ниже относится к аккаунту, который вы хотите удалить.', 'Узнайте, что произойдёт с данными вашего аккаунта.', 'Подтвердите, что понимаете последствия удаления.', 'Проверьте своё решение перед окончательным удалением аккаунта.'],
    deletedLabel: 'Данные, которые будут удалены', retainedLabel: 'Записи, которые могут сохраниться',
    expiry: 'Ссылка для подтверждения действует 15 минут.',
    sentTitle: 'Проверьте почту', pendingTitle: 'Запрос на удаление принят',
    failedTitle: 'Удаление временно приостановлено', invalidTitle: 'Ссылка недействительна',
    home: 'Вернуться в магазин', help: 'Помощь',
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
const stageIcons = [ShieldCheck, Archive, ClipboardCheck, Trash2];
const reasonValues = ['privacy', 'unused', 'other'];

export function AccountDeletionFlow({ language, request, eligible, accountId, reviewerDeletion, onAccountDeleted }: {
  language: Language;
  request: Request;
  eligible: boolean;
  accountId?: string;
  reviewerDeletion?: boolean;
  onAccountDeleted?: () => void;
}) {
  const { clearCart } = useCart();
  const [token, setToken] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [linkLanguage, setLinkLanguage] = useState<Language>();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [reviewerPassword, setReviewerPassword] = useState('');
  const reviewerMode = eligible && reviewerDeletion === true;
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState('');
  const [receipt, setReceipt] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const confirmation = useRef<HTMLDialogElement>(null);
  const openedAt = useRef(0);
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
    if (token || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const signal = AbortSignal.timeout(25000);
      if (receipt) {
        const response = await send('status', { receipt }, signal);
        if (!response.ok) throw new Error();
        setStatus((await response.json()).status);
      } else if (reviewerMode && !token) {
        const response = await request(
          'POST',
          '/api/users/delete-account/reviewer-link',
          JSON.stringify({ password: reviewerPassword }),
          signal
        );
        setReviewerPassword('');
        if (!response.ok) throw new Error();
        const result = await response.json();
        if (typeof result.token !== 'string' || !result.token) throw new Error();
        setToken(result.token);
      } else if (!token) {
        const response = eligible
          ? await request('POST', '/api/users/delete-account/request-link', undefined, signal)
          : await send('request-link', { email }, signal);
        if (!response.ok) throw new Error();
        setSent(true);
      }
    } catch {
      setError('error');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function openConfirmation() {
    if (!token || step !== 3 || !confirmed || pending.current || confirmation.current?.open) return;
    openedAt.current = performance.now();
    confirmation.current?.showModal();
  }

  async function confirmDeletion(clickCount: number) {
    if (!confirmation.current?.open || clickCount > 1 || performance.now() - openedAt.current < 450
        || pending.current || !token || step !== 3 || !confirmed) return;
    pending.current = true;
    confirmation.current.close();
    setBusy(true);
    setError(undefined);
    try {
      const signal = AbortSignal.timeout(25000);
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

    } catch {
      setError('error');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  useEffect(() => {
    const close = () => confirmation.current?.close();
    window.addEventListener('popstate', close);
    return () => window.removeEventListener('popstate', close);
  }, []);
  function requestAgain() {
    setReviewerPassword('');
    setToken('');
    setMaskedEmail('');
    setStep(0);
    setConfirmed(false);
    setReason('');
    setSent(false);
    setError(undefined);
  }

  const Icon = stageIcons[step];
  const showSteps = !!token && !!maskedEmail && error !== 'invalid' && !receipt;
  return <section className="deletion-card" lang={linkLanguage ?? language} aria-label={t.title}>
    {showSteps && <ol className="deletion-progress" aria-label={t.progress}>
      {t.stages.map((label, index) => <li key={label} aria-current={index === step ? 'step' : undefined}
        data-state={index === step ? 'current' : index < step ? 'done' : 'next'}>
        <span className="deletion-number">{index + 1}</span>
        <span>{label}</span>
      </li>)}
    </ol>}
    {error === 'error' && <p className="deletion-notice" role="alert"><CircleAlert size={18} aria-hidden="true" />{t.error}</p>}
    {receipt ? <form onSubmit={submit} className="deletion-form">
      <div className="deletion-content deletion-state" key={status} role="status">
        <span className="deletion-icon" data-tone={status === 'FAILED' ? 'warning' : 'green'}>
          {status === 'COMPLETED' ? <Check /> : status === 'FAILED' ? <CircleAlert /> : <Clock3 />}
        </span>
        <h1>{status === 'COMPLETED' ? t.done : status === 'FAILED' ? t.failedTitle : t.pendingTitle}</h1>
        {status !== 'COMPLETED' && <p>{status === 'FAILED' ? t.failed : t.pending}</p>}
      </div>
      <div className="deletion-actions">
        {status !== 'COMPLETED' && <button className="deletion-button" disabled={busy}>{busy ? t.wait : t.status}</button>}
        {status === 'COMPLETED' && <Link className="deletion-button" to="/">{t.home}<ArrowRight size={18} aria-hidden="true" /></Link>}
      </div>
    </form> : !token ? sent ? <div className="deletion-form">
      <div className="deletion-content deletion-state" role="status">
        <span className="deletion-icon"><Mail /></span>
        <h1>{t.sentTitle}</h1>
        <p>{t.sent}</p><p>{t.expiry}</p>
      </div>
      <div className="deletion-actions"><button type="button" className="deletion-button deletion-secondary" onClick={requestAgain}>{t.again}</button></div>
    </div> : <form onSubmit={submit} className="deletion-form">
      <div className="deletion-content">
        <span className="deletion-icon"><Mail /></span>
        <h1>{t.title}</h1>
        {reviewerMode ? <>
          <p>{language === 'ru' ? 'Подтвердите текущий пароль.' : 'Joriy parolingizni tasdiqlang.'}</p>
          <label className="deletion-field">
            {language === 'ru' ? 'Пароль' : 'Parol'}
            <input type="password" required maxLength={72}
              autoComplete="current-password"
              value={reviewerPassword}
              onChange={e => setReviewerPassword(e.target.value)} />
          </label>
        </> : <p>{t.intro} {t.expiry}</p>}
        {!eligible && <label className="deletion-field">{language === 'ru' ? 'Электронная почта' : 'Elektron pochta'}
          <input value={email} onChange={event => setEmail(event.target.value)} required type="email"
            autoComplete="email" maxLength={255} placeholder="name@example.com" />
        </label>}
      </div>
      <div className="deletion-actions"><button className="deletion-button" disabled={busy}>
        {busy ? t.wait : reviewerMode ? t.next : t.send}<ArrowRight size={18} aria-hidden="true" />
      </button></div>
    </form> : error === 'invalid' || (!maskedEmail && error) ? <div className="deletion-form">
      <div className="deletion-content deletion-state" role="alert">
        <span className="deletion-icon" data-tone="warning"><CircleAlert /></span>
        <h1>{error === 'invalid' ? t.invalidTitle : t.failedTitle}</h1>
        {error === 'invalid' && <p>{t.invalid}</p>}
      </div>
      <div className="deletion-actions"><button type="button" className="deletion-button" onClick={requestAgain}>{t.again}</button></div>
    </div> : !maskedEmail ? <div className="deletion-content deletion-state" role="status">
      <span className="deletion-icon"><LoaderCircle className="deletion-spinner" /></span><h1>{t.checking}</h1>
    </div> : <div className="deletion-form">
      <div className="deletion-content" key={step}>
        <span className="deletion-icon" data-tone={step === 3 ? 'warning' : 'green'}><Icon /></span>
        <div className="deletion-heading" aria-live="polite">
          <p className="deletion-step-label">{t.step} {step + 1}/4</p>
          <h1>{t.stages[step]}</h1>
          <p>{t.descriptions[step]}</p>
        </div>
        {step === 0 && <div className="deletion-panel deletion-email" dir="ltr"><Mail size={19} aria-hidden="true" />{maskedEmail}</div>}
        {step === 1 && <>
          <div className="deletion-panel"><strong>{t.deletedLabel}</strong><p>{t.consequence}</p></div>
          <div className="deletion-panel"><strong>{t.retainedLabel}</strong><p>{t.retention}</p></div>
        </>}
        {step === 2 && <>
          <label className="deletion-panel deletion-consent">
            <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />{t.agreement}
          </label>
          <label className="deletion-field">{t.reason}
            <select value={reason} onChange={e => setReason(e.target.value)}>
              <option value="">{t.noReason}</option>
              {reasonValues.map((value, index) => <option key={value} value={value}>{t.reasons[index]}</option>)}
            </select>
          </label>
        </>}
        {step === 3 && <div className="deletion-panel deletion-danger"><CircleAlert size={20} aria-hidden="true" /><p>{t.final}</p></div>}
      </div>
      <div className="deletion-actions">
        {step > 0 && <button type="button" disabled={busy} className="deletion-button deletion-secondary"
          onClick={() => setStep(step - 1)}><ArrowLeft size={17} aria-hidden="true" />{t.back}</button>}
        {step < 3 ? <button type="button" className="deletion-button" disabled={step === 2 && !confirmed}
          onClick={() => setStep(step + 1)}>{t.next}<ArrowRight size={18} aria-hidden="true" /></button>
          : <button type="button" className="deletion-button deletion-destructive" disabled={busy || !confirmed} onClick={openConfirmation}>
            {busy ? t.wait : t.remove}<Trash2 size={18} aria-hidden="true" />
          </button>}
      </div>
    </div>}
    <dialog ref={confirmation} className="deletion-dialog" aria-labelledby="deletion-confirm-title"
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="deletion-dialog-content">
        <h2 id="deletion-confirm-title">{t.confirmTitle}</h2>
        <p>{t.final}</p>
        <div className="deletion-dialog-actions">
          <button type="button" autoFocus className="deletion-button deletion-secondary"
            onClick={() => confirmation.current?.close()}>{t.cancel}</button>
          <button type="button" className="deletion-button deletion-destructive"
            onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }}
            onClick={event => void confirmDeletion(event.detail)}>{t.confirmDelete}</button>
        </div>
      </div>
    </dialog>
    <footer className="deletion-footer">
      <Link to="/privacy-policy">{t.privacy}</Link>
      <a href="mailto:ziyatovzafar98@gmail.com"><Mail size={15} aria-hidden="true" />{t.help}</a>
    </footer>
  </section>;
}
