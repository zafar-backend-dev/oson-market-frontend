import { useState } from 'react';
import { Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import { CreditCard, History, ImageOff } from 'lucide-react';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';
import type { CustomerOrderItem, CustomerOrderResponse } from '../types/order';
import { getOrderStatusLabel } from '../utils/orderStatus';
import { paymentTrackingLabels } from './PaymentTracking';

const copy = {
  uz: { payment: 'To‘lov holati', total: 'Jami', confirmed: 'Tasdiqlangan', remaining: 'Qolgan', pending: 'Tekshiruvda',
    unpaid: 'To‘lanmagan', partial: 'Qisman to‘langan', paid: 'To‘langan', unknown: 'Mavjud emas',
    pay: 'To‘lov qilish', rest: 'Qolgan summani to‘lash' },
  ru: { payment: 'Статус оплаты', total: 'Итого', confirmed: 'Подтверждено', remaining: 'Осталось', pending: 'На проверке',
    unpaid: 'Не оплачено', partial: 'Частично оплачено', paid: 'Оплачено', unknown: 'Нет данных',
    pay: 'Оплатить', rest: 'Оплатить остаток' },
};

export const orderFinanceLabels = {
  uz: { subtotal: 'Mahsulotlar summasi', discount: 'Chegirma', shipping: 'Yetkazish narxi', pickup: 'Olib ketish',
    free: 'Bepul yetkazish', distance: 'Masofa', tariff: 'Kilometr tarifi', refunded: 'Qaytarilgan', net: 'Sof to‘langan' },
  ru: { subtotal: 'Стоимость товаров', discount: 'Скидка', shipping: 'Стоимость доставки', pickup: 'Самовывоз',
    free: 'Бесплатная доставка', distance: 'Расстояние', tariff: 'Тариф за км', refunded: 'Возвращено', net: 'Чистая оплата' },
};

export function OrderCostBreakdown({ order, language }: { order: CustomerOrderResponse; language: Language }) {
  const t = orderFinanceLabels[language];
  const amount = (value: number | null | undefined) => money(value, order.currency, '—');
  const values = [[t.subtotal, amount(order.subtotal)], [t.discount, amount(order.discountTotal)],
    [t.shipping, order.fulfillmentMethod === 'PICKUP' ? t.pickup
      : order.fulfillmentMethod === 'DELIVERY' && order.shippingTotal === 0 ? t.free : amount(order.shippingTotal)]];
  if (order.distanceKm != null) values.push([t.distance, order.distanceKm + ' km']);
  if (order.pricePerKm != null) values.push([t.tariff, amount(order.pricePerKm)]);
  return <dl className="mb-0 mt-3 grid grid-cols-1 gap-2 text-sm min-[360px]:grid-cols-2 sm:grid-cols-3">
    {values.map(([label, value]) => <div key={label} className="min-w-0">
      <dt className="text-xs text-slate-600">{label}</dt><dd className="m-0 break-words font-semibold">{value}</dd>
    </div>)}
  </dl>;
}

function money(value: string | number | null | undefined, currency: string, unknown: string) {
  if (value == null) return unknown;
  const [whole, cents] = String(value).split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (cents && /[1-9]/.test(cents) ? '.' + cents : '') + ' ' + currency;
}

export function orderFulfillmentLabel(status: CustomerOrderResponse['status'], language: Language) {
  if (status === 'NEW_UNPAID' || status === 'NEW_PAID' || status === 'PENDING') {
    return language === 'ru' ? 'Новый' : 'Yangi';
  }
  return getOrderStatusLabel(status, language);
}

export function OrderItemThumbnail({ item }: { item?: CustomerOrderItem }) {
  const [failed, setFailed] = useState(false);
  const path = item?.thumbnailUrl;
  return <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#e6ebe5] bg-[#f4f7f3] text-slate-400">
    {path && !failed
      ? <img className="size-full object-cover" src={API_BASE_URL + path} alt={item?.title ?? ''} loading="lazy" onError={() => setFailed(true)} />
      : <ImageOff size={20} aria-hidden="true" />}
  </span>;
}

export function OrderPaymentOverview({ order, language, admin = false }: {
  order: CustomerOrderResponse; language: Language; admin?: boolean;
}) {
  const t = copy[language];
  const navigate = useNavigate();
  const summary = order.payment;
  const refunded = Number(summary?.refunded ?? 0) > 0;
  const net = summary?.netPaid === undefined ? summary?.confirmed : summary.netPaid;
  const paid = summary?.remaining == null ? Boolean(order.paidAt || order.status === 'NEW_PAID')
    : Number(summary.remaining) === 0;
  const partial = !paid && Number(net ?? 0) > 0;
  const pending = Boolean(summary?.pending && Number(summary.pending) > 0);
  const status = paid ? t.paid : partial ? t.partial : pending ? t.pending : refunded ? orderFinanceLabels[language].refunded : summary ? t.unpaid : t.unknown;
  const tone = paid ? 'bg-green-50 text-green-800' : partial || pending ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700';
  const values = [[t.total, order.grandTotal], [t.confirmed, summary?.confirmed], [orderFinanceLabels[language].refunded, summary?.refunded], [orderFinanceLabels[language].net, net], [t.remaining, summary?.remaining]] as const;
  return <section aria-label={t.payment} className="order-payment-overview min-w-0 space-y-3 rounded-lg border border-[#e2e9e2] bg-[#fafcf9] p-3">
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
      <h2 className="m-0 text-xs font-semibold text-slate-700">{t.payment}</h2>
      <span className={`max-w-full whitespace-normal break-words rounded-full px-2.5 py-1 text-xs font-semibold leading-4 ${tone}`}>{status}</span>
    </div>
    <dl className="grid grid-cols-1 gap-x-3 gap-y-2 min-[360px]:grid-cols-2">
      {values.map(([label, value]) => <div className="min-w-0" key={label}>
        <dt className="text-xs text-slate-600">{label}</dt>
        <dd className="mt-0.5 break-words text-[13px] font-semibold leading-5 text-slate-900 tabular-nums [overflow-wrap:anywhere]">{money(value, order.currency, t.unknown)}</dd>
      </div>)}
    </dl>
    {pending && <p className="m-0 text-xs text-amber-800">{t.pending} · {money(summary?.pending, order.currency, t.unknown)}</p>}
    {!admin && <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">{summary?.payable && <Button type="primary" icon={<CreditCard size={16} />}
      className="!h-auto !min-h-10 !min-w-0 !max-w-full !whitespace-normal !px-2 !text-sm"
      onClick={() => navigate('/orders/' + encodeURIComponent(order.id) + '/payment')}>{partial ? t.rest : t.pay}</Button>}
      <Button icon={<History size={15} />} className="!h-auto !min-h-10 !min-w-0 !max-w-full !whitespace-normal !px-2 !text-sm" onClick={() => navigate('/orders/' + encodeURIComponent(order.id) + '/payment')}>{paymentTrackingLabels[language].track}</Button>
    </div>}
  </section>;
}
