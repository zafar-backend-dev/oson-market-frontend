import { useRef, useState } from 'react';
import { Alert, App, Input, Modal, Radio } from 'antd';
import { AuthApiError } from '../services/apiError';
import type { CommentReportReason } from '../services/catalogSocialApi';
import type { ProductComment } from '../types/catalog';
import { CommentIdentityPreview } from './CommentIdentityPreview';
import { useCommentOverlayBack } from './useCommentOverlayBack';
import type { Language } from '../types/auth';

export const reasons: Record<CommentReportReason, Record<Language, string>> = {
  SPAM: { uz: 'Spam', ru: 'Спам' },
  INSULT: { uz: 'Haqorat', ru: 'Оскорбление' },
  INAPPROPRIATE: { uz: 'Nomaqbul kontent', ru: 'Неприемлемый контент' },
  MISINFORMATION: { uz: 'Yolg‘on ma’lumot', ru: 'Ложная информация' },
  PERSONAL_DATA: { uz: 'Shaxsiy ma’lumotlarni oshkor qilish', ru: 'Раскрытие персональных данных' },
  OTHER: { uz: 'Boshqa sabab', ru: 'Другая причина' },
};

export const commentReportCopy = {
  uz: {
    actions: 'Izoh amallari',
    title: 'Shikoyat qilish',
    reason: 'Shikoyat sababi',
    details: 'Qo‘shimcha izoh (ixtiyoriy)',
    privacy: 'Izohga telefon raqami, email yoki boshqa shaxsiy ma’lumotlarni yozmang.',
    cancel: 'Bekor qilish',
    submit: 'Yuborish',
    sent: 'Shikoyat yuborildi.',
    duplicate: 'Bu izoh ustidan avval shikoyat yuborgansiz.',
    rateLimit: 'Bir daqiqadan keyin qayta urinib ko‘ring.',
    unavailable: 'Bu izoh ustidan shikoyat yuborib bo‘lmaydi.',
    signIn: 'Shikoyat yuborish uchun hisobingizga qayta kiring.',
    error: 'Shikoyat yuborilmadi. Qayta urinib ko‘ring.',
  },
  ru: {
    actions: 'Действия с комментарием',
    title: 'Пожаловаться',
    reason: 'Причина жалобы',
    details: 'Дополнительный комментарий (необязательно)',
    privacy: 'Укажите причину без номера телефона, email или других персональных данных.',
    cancel: 'Отмена',
    submit: 'Отправить',
    sent: 'Жалоба отправлена.',
    duplicate: 'Вы уже пожаловались на этот комментарий.',
    rateLimit: 'Повторите попытку через минуту.',
    unavailable: 'На этот комментарий нельзя пожаловаться.',
    signIn: 'Войдите в аккаунт снова, чтобы отправить жалобу.',
    error: 'Не удалось отправить жалобу. Попробуйте ещё раз.',
  },
};

export type ReportTargetKind = 'comment' | 'author';

export const authorReportCopy = {
  uz: {
    title: 'Foydalanuvchi ustidan shikoyat qilish',
    duplicate: 'Bu foydalanuvchi ustidan avval shikoyat yuborgansiz.',
    unavailable: 'Bu foydalanuvchi ustidan shikoyat yuborib bo‘lmaydi.',
  },
  ru: {
    title: 'Пожаловаться на пользователя',
    duplicate: 'Вы уже пожаловались на этого пользователя.',
    unavailable: 'На этого пользователя нельзя пожаловаться.',
  },
};

export function CommentReportDialog({ language, kind, target, onClose, onSubmit }: {
  kind: ReportTargetKind;
  target: ProductComment;
  language: Language;
  onClose: () => void;
  onSubmit: (reason: CommentReportReason, details: string) => Promise<boolean>;
}) {
  const copy = kind === 'author'
    ? { ...commentReportCopy[language], ...authorReportCopy[language] }
    : commentReportCopy[language];
  const { message } = App.useApp();
  const [reason, setReason] = useState<CommentReportReason>();
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const pending = useRef(false);
  useCommentOverlayBack(true, () => { if (!pending.current) onClose(); });

  async function submit() {
    if (!reason || pending.current) return;
    pending.current = true;
    setSending(true);
    setError('');
    try {
      if (await onSubmit(reason, details)) {
        void message.success(copy.sent);
        onClose();
      } else {
        setError(copy.signIn);
      }
    } catch (err) {
      const status = err instanceof AuthApiError ? err.status : 0;
      switch (status) {
        case 401: setError(copy.signIn); break;
        case 403:
        case 404: setError(copy.unavailable); break;
        case 409: setError(copy.duplicate); break;
        case 429: setError(copy.rateLimit); break;
        default: setError(copy.error);
      }
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return (
    <Modal
      open
      centered
      keyboard={false}
      zIndex={1350}
      width={440}
      title={copy.title}
      okText={copy.submit}
      cancelText={copy.cancel}
      okButtonProps={{ disabled: !reason }}
      cancelButtonProps={{ disabled: sending }}
      confirmLoading={sending}
      onOk={() => void submit()}
      onCancel={() => { if (!pending.current) onClose(); }}
    >
      <div className="max-h-[58dvh] space-y-4 overflow-y-auto px-1 py-3">
        <CommentIdentityPreview language={language} name={target.authorUsername} avatarUrl={target.authorAvatarUrl} />
        {kind === 'comment' && <p className="line-clamp-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 [overflow-wrap:anywhere]">{target.body}</p>}
        <fieldset>
          <legend className="mb-2 font-medium">{copy.reason}</legend>
          <Radio.Group value={reason} onChange={(event) => setReason(event.target.value)} disabled={sending} className="!grid gap-1">
            {Object.entries(reasons).map(([value, labels]) => (
              <Radio key={value} value={value} className="rounded-lg border border-slate-200 px-3 py-2">{labels[language]}</Radio>
            ))}
          </Radio.Group>
        </fieldset>
        <div>
          <label htmlFor="comment-report-details" className="mb-1 block font-medium">{copy.details}</label>
          <Input.TextArea id="comment-report-details" value={details} maxLength={500} showCount rows={3}
            onChange={(event) => setDetails(event.target.value)} disabled={sending} />
          <p className="mt-1 text-xs text-slate-600">{copy.privacy}</p>
        </div>
        {error && <Alert type="error" title={error} showIcon />}
      </div>
    </Modal>
  );
}
