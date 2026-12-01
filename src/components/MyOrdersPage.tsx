import { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Empty, Pagination, Skeleton } from 'antd';
import { ArrowRight, ClipboardList, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../contexts/NotificationContext';
import { translations } from '../i18n/translations';
import { AuthApiError } from '../services/authApi';
import { orderApi } from '../services/orderApi';
import type { AuthSession, Language, UserProfile } from '../types/auth';
import type { CustomerOrderResponse } from '../types/order';
import {
  formatOrderDateTime,
  getOrderStatusTone,
} from '../utils/orderStatus';
import { OrderItemThumbnail, OrderPaymentOverview, orderFulfillmentLabel } from './OrderPaymentOverview';
import { isProfileComplete } from '../utils/validation';
import { StoreHeader } from './StoreHeader';

interface MyOrdersPageProps {
  language: Language;
  onLanguageChange: (lang: Language) => void;
  profile: UserProfile;
  session: AuthSession;
  onUnauthorized: (message?: string) => void;
  onLogout: () => void;
}

export function MyOrdersPage({
  language,
  onLanguageChange,
  profile,
  session,
  onUnauthorized,
  onLogout,
}: MyOrdersPageProps) {
  const navigate = useNavigate();
  const { subscribeOrderLiveUpdate } = useNotifications();
  const t = translations[language];
  const to = t.orders;
  const tc = t.catalog;

  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [totalElements, setTotalElements] = useState(0);
  const [orders, setOrders] = useState<CustomerOrderResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hasAccessToken = Boolean(session.accessToken);

  const loadOrders = useCallback(
    async (targetPage: number, targetSize: number, silent = false) => {
      if (!silent) {
        setLoading(true);
        setErrorMessage(null);
      }
      try {
        const res = await orderApi.listOrders(
          session.accessToken,
          { page: targetPage, size: targetSize },
          language,
        );
        const content = Array.isArray(res.content) ? res.content : [];
        setOrders(content);
        setTotalElements(res.page?.totalElements ?? content.length);
      } catch (error) {
        if (error instanceof AuthApiError) {
          if (error.status === 401) {
            onUnauthorized(error.message);
            return;
          }
          if (!silent) setErrorMessage(error.message);
        } else if (!silent) {
          setErrorMessage(
            language === 'ru'
              ? 'Не удалось загрузить заказы.'
              : 'Buyurtmalarni yuklab bo‘lmadi.',
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, onUnauthorized, hasAccessToken],
  );

  useEffect(() => {
    void loadOrders(page, size);
  }, [loadOrders, page, size]);

  useEffect(() => {
    return subscribeOrderLiveUpdate(() => {
      void loadOrders(page, size, true);
    });
  }, [subscribeOrderLiveUpdate, loadOrders, page, size]);

  const profileComplete = isProfileComplete(profile);

  return (
    <div className="min-h-screen bg-[#f7f6f2] text-slate-900 flex flex-col" style={{ colorScheme: 'light' }}>
      <StoreHeader
        language={language}
        onLanguageChange={onLanguageChange}
        profile={profile}
        profileComplete={profileComplete}
        onLogout={onLogout}
      />

      <main className="min-w-0 flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        <div className="min-w-0 bg-white border border-[#e6e4dd] rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>{t.brandName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {to.totalCountLabel}: {totalElements}
              </span>
            </div>
            <h1 className="max-w-full break-words text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-display">
              {to.myOrdersTitle}
            </h1>
            <p className="max-w-full break-words text-sm text-slate-600">{to.myOrdersSubtitle}</p>
          </div>

          <Button
            size="large"
            icon={<RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />}
            onClick={() => void loadOrders(page, size)}
            disabled={loading}
            className="!min-h-[44px] shrink-0"
          >
            {to.refreshButton}
          </Button>
        </div>

        {errorMessage && (
          <Alert
            type="error"
            showIcon
            title={errorMessage}
            action={
              <Button
                type="primary"
                size="small"
                onClick={() => void loadOrders(page, size)}
              >
                {tc.retryButton}
              </Button>
            }
          />
        )}

        <section className="bg-white border border-[#e6e4dd] rounded-xl overflow-hidden">
          {loading && orders.length === 0 ? (
            <div className="p-6">
              <Skeleton active paragraph={{ rows: 5 }} />
            </div>
          ) : errorMessage && orders.length === 0 ? null : orders.length === 0 ? (
            <div className="p-8 sm:p-12">
              <Empty
                image={<ClipboardList className="w-10 h-10 text-slate-300 mx-auto" />}
                description={
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900">{to.emptyTitle}</div>
                    <div className="text-sm text-slate-500 max-w-md mx-auto">
                      {to.emptyDescription}
                    </div>
                  </div>
                }
              >
                <Button
                  type="primary"
                  size="large"
                  onClick={() => navigate('/')}
                  className="!min-h-[44px]"
                >
                  {to.goToCatalogButton}
                </Button>
              </Empty>
            </div>
          ) : (
            <>
              <div className="grid min-w-0 gap-3 p-3 sm:p-4 xl:grid-cols-2">
                {orders.map(order => {
                  const tone = getOrderStatusTone(order.status);
                  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
                  const detail = `/orders/${encodeURIComponent(order.id)}`;
                  return <article key={order.id} className="min-w-0 space-y-3 rounded-xl border border-[#e3e8e0] bg-white p-3 shadow-sm sm:p-4">
                    <div className="flex min-w-0 gap-3">
                      <OrderItemThumbnail key={order.items[0]?.thumbnailUrl} item={order.items[0]} />
                      <div className="min-w-0 flex-1">
                        <button type="button" onClick={() => navigate(detail)}
                          className="block max-w-full break-all text-left font-mono text-sm font-bold text-slate-900 hover:text-[#15803d] [overflow-wrap:anywhere]">
                          {order.orderNumber}
                        </button>
                        <p className="m-0 break-words text-xs leading-4 text-slate-500">{formatOrderDateTime(order.placedAt, language)} · {units} {tc.cartItemsCountSuffix}</p>
                        {order.items[0]?.title && <p className="m-0 whitespace-normal break-words text-sm font-medium leading-5 text-slate-700 [overflow-wrap:anywhere]">{order.items[0].title}</p>}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-600">{to.orderStatusLabel}</span>
                      <span className={`max-w-full whitespace-normal break-words rounded-full bg-[#f7f8f4] px-2.5 py-1 text-xs font-semibold leading-4 ${tone.text}`}>
                        {orderFulfillmentLabel(order.status, language)}
                      </span>
                    </div>
                    <OrderPaymentOverview order={order} language={language} />
                    <Button type="link" size="small" onClick={() => navigate(detail)}
                      className="!h-auto !min-h-10 !max-w-full !whitespace-normal !px-0 !text-left !font-semibold !text-[#15803d]">
                      {to.viewDetailsAction}<ArrowRight size={15} />
                    </Button>
                  </article>;
                })}
              </div>

              {totalElements > size && (
                <div className="border-t border-[#f2f0ea] px-4 py-3.5 flex justify-end">
                  <Pagination
                    current={page + 1}
                    pageSize={size}
                    total={totalElements}
                    showSizeChanger
                    pageSizeOptions={['10', '20', '50']}
                    onChange={(nextPage, nextSize) => {
                      setPage(nextPage - 1);
                      setSize(nextSize);
                    }}
                  />
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
