import { Button } from 'antd';
import { History, RotateCcw } from 'lucide-react';
import type { Language } from '../types/auth';

export type PaymentStatus = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type PaymentApplication = {
  id: string; method: string; currency: string; status: PaymentStatus; amount: string;
  createdAt: string | null; rejectionReason: string | null; history: { status: PaymentStatus; at: string }[];
};

export const paymentTrackingLabels = {
  uz: { requested: 'Ariza summasi', history: 'To‘lovlar tarixi', empty: 'To‘lov boshlanmagan', pending: 'Tekshiruvda', partial: 'Qisman to‘langan',
    paid: 'To‘liq to‘langan', retry: 'Qayta to‘lov yuborish', timeline: 'Holatlar tarixi', reason: 'Rad etish sababi',
    cash: 'Naqd pul', unavailable: 'Sana mavjud emas', track: 'To‘lovni kuzatish',
    status: { DRAFT: 'To‘lov arizasi boshlangan', SUBMITTED: 'To‘lov tekshirilmoqda', UNDER_REVIEW: 'To‘lov tekshirilmoqda',
      APPROVED: 'To‘lov tasdiqlangan', REJECTED: 'To‘lov rad etilgan', CANCELLED: 'Ariza bekor qilingan' },
    submitted: 'Tekshiruvga yuborildi', review: 'Admin tekshiruvga oldi' },
  ru: { requested: 'Сумма заявки', history: 'История платежей', empty: 'Оплата не начата', pending: 'На проверке', partial: 'Частично оплачено',
    paid: 'Полностью оплачено', retry: 'Отправить новый платёж', timeline: 'История статусов', reason: 'Причина отклонения',
    cash: 'Наличные', unavailable: 'Дата неизвестна', track: 'Отследить оплату',
    status: { DRAFT: 'Заявка на оплату создана', SUBMITTED: 'Оплата проверяется', UNDER_REVIEW: 'Оплата проверяется',
      APPROVED: 'Оплата подтверждена', REJECTED: 'Оплата отклонена', CANCELLED: 'Заявка отменена' },
    submitted: 'Отправлено на проверку', review: 'Принято на проверку администратором' },
};

const tones: Record<PaymentStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-700',
  SUBMITTED: 'bg-amber-50 text-amber-900',
  UNDER_REVIEW: 'bg-amber-50 text-amber-900',
  APPROVED: 'bg-green-50 text-green-800',
  REJECTED: 'bg-red-50 text-red-800',
  CANCELLED: 'bg-slate-100 text-slate-700',
};

export function PaymentTracking({ applications, language, onRetry }: {
  applications: PaymentApplication[]; language: Language; onRetry?: () => void;
}) {
  const t = paymentTrackingLabels[language];
  const dates = new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'uz-UZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return <section aria-label={t.history} data-payment-tracking className="space-y-3 rounded-xl border border-[#dce8db] bg-white p-4 sm:p-5">
    <h2 className="m-0 flex items-center gap-2 text-lg font-bold"><History size={19} className="text-[#157742]" />{t.history}</h2>
    {!applications.length && <p className="m-0 text-sm text-slate-600">{t.empty}</p>}
    <ul className="m-0 list-none divide-y divide-[#edf0ea] p-0">
      {applications.map(item => <li key={item.id} data-payment-status={item.status} className="space-y-2 py-3">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
          <strong className="min-w-0 break-words text-sm [overflow-wrap:anywhere]">{t.requested}: {item.amount.replace(/\B(?=(\d{3})+(?!\d)(?:\.|$))/g, ' ')} {item.currency} · {item.method === 'CASH' ? t.cash : item.method === 'MASTERCARD' ? 'Mastercard' : item.method}</strong>
          <span className={'max-w-full whitespace-normal break-words rounded-full px-2.5 py-1 text-xs font-semibold ' + tones[item.status]}>{t.status[item.status]}</span>
        </div>
        <p className="m-0 break-words text-xs text-slate-600">№ {item.id} · {item.createdAt ? dates.format(new Date(item.createdAt)) : t.unavailable}</p>
        {item.rejectionReason && <p className="m-0 whitespace-pre-wrap break-words rounded-lg bg-red-50 p-2 text-sm text-red-900"><strong>{t.reason}</strong> · {item.rejectionReason}</p>}
        {item.history.length > 0 && <details className="text-sm text-slate-700">
          <summary className="cursor-pointer font-medium">{t.timeline}</summary>
          <ol className="mb-0 mt-2 list-none space-y-2 border-l border-[#dce8db] pl-3">
            {item.history.map((change, index) => <li key={index}>
              {change.status === 'SUBMITTED' ? t.submitted : change.status === 'UNDER_REVIEW' ? t.review : t.status[change.status]}
              <time className="ml-2 text-xs text-slate-500" dateTime={change.at}>{dates.format(new Date(change.at))}</time>
            </li>)}
          </ol>
        </details>}
        {item.status === 'REJECTED' && onRetry && <Button icon={<RotateCcw size={15} />} onClick={onRetry}>{t.retry}</Button>}
      </li>)}
    </ul>
  </section>;
}
