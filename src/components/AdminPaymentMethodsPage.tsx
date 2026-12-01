import { Alert, Button, ConfigProvider, Modal, Skeleton, theme } from 'antd';
import { Banknote, CreditCard, Power, WalletCards } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import type { Language } from '../types/auth';
import { CardBrand, type Method } from './AdminBankCardsPage';
import './adminBankCards.css';

const endpoint = '/api/admin/payment-methods';
type PaymentMethod = { code: Method | 'CASH'; nameUz: string; nameRu: string; enabled: boolean; readyCards: number | null };
const copy = {
  uz: {
    title: 'To‘lov usullari', cards: 'Bank kartalari', enabled: 'Yoqilgan', disabled: 'O‘chirilgan',
    enable: 'Yoqish', disable: 'O‘chirish', cancel: 'Bekor qilish', retry: 'Qayta urinish',
    ready: 'Tayyor kartalar', unavailable: 'Yoqish uchun tayyor karta kerak.',
    cash: 'Karta yoki skrinshot talab qilinmaydi.',
    enableNote: 'Bu usul yangi to‘lovlar uchun yoqiladi.',
    disableNote: 'Bu usul yangi to‘lovlarda ko‘rinmaydi. Boshlangan arizalar saqlanadi.',
    error: 'To‘lov usulini yangilab bo‘lmadi.', load: 'To‘lov usullarini yuklab bo‘lmadi.',
  },
  ru: {
    title: 'Способы оплаты', cards: 'Банковские карты', enabled: 'Включён', disabled: 'Отключён',
    enable: 'Включить', disable: 'Отключить', cancel: 'Отмена', retry: 'Повторить',
    ready: 'Готовые карты', unavailable: 'Для включения нужна готовая карта.',
    cash: 'Карта и скриншот не требуются.',
    enableNote: 'Этот способ будет включён для новых платежей.',
    disableNote: 'Способ исчезнет из новых платежей. Начатые заявки сохранятся.',
    error: 'Не удалось обновить способ оплаты.', load: 'Не удалось загрузить способы оплаты.',
  },
};

export function AdminPaymentMethodsPage({ language }: { language: Language }) {
  const t = copy[language];
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<PaymentMethod | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    void fetchWithSessionRefresh(endpoint, { method: 'GET', language, signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<PaymentMethod[]>;
      }).then(rows => {
        if (!controller.signal.aborted) setMethods(rows);
      }).catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [language, reload]);

  async function confirm() {
    if (!selected || pending.current) return;
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      const response = await fetchWithSessionRefresh(endpoint + '/' + selected.code + '/activation', {
        method: 'PATCH', language, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !selected.enabled }),
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        setError(typeof problem?.message === 'string' ? problem.message : t.error);
        return;
      }
      setSelected(null);
      setReload(value => value + 1);
    } catch {
      setError(t.error);
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const name = (method: PaymentMethod) => language === 'ru' ? method.nameRu : method.nameUz;
  const action = selected?.enabled ? t.disable : t.enable;

  return <ConfigProvider theme={{ inherit: false, algorithm: theme.defaultAlgorithm, token: {
    colorPrimary: '#15803d', colorBgBase: '#ffffff', colorTextBase: '#14231c', borderRadius: 8,
    fontFamily: "'DM Sans', 'Plus Jakarta Sans', -apple-system, sans-serif",
  } }}>
    <main className="bank-cards-page payment-methods-page">
      <div className="bank-cards-content">
        <header className="bank-cards-header">
          <div className="bank-cards-heading"><span className="bank-cards-emblem"><WalletCards size={22} /></span><h1>{t.title}</h1></div>
          <Link className="payment-methods-link" to="/admin/bank-cards"><CreditCard size={16} />{t.cards}</Link>
        </header>
        {loading ? <div className="payment-methods-grid" aria-busy="true">
          {[1, 2, 3].map(item => <div className="bank-cards-placeholder" key={item}><Skeleton active paragraph={{ rows: 1 }} /></div>)}
        </div> : loadError ? <Alert type="error" title={t.load} showIcon action={<Button onClick={() => setReload(value => value + 1)}>{t.retry}</Button>} />
          : <div className="payment-methods-grid">
            {methods.map(method => {
              const ready = method.code === 'CASH' || (method.readyCards ?? 0) > 0;
              return <article className="payment-method" key={method.code} data-method={method.code}>
                <div className="payment-method-heading">
                  {method.code === 'CASH' ? <span className="bank-cards-emblem"><Banknote size={20} /></span> : <CardBrand method={method.code} />}
                  <h2>{name(method)}</h2>
                  <span className={`bank-card-status ${method.enabled ? '' : 'payment-method-off'}`}>{method.enabled ? t.enabled : t.disabled}</span>
                </div>
                <div className="payment-method-meta">
                  <span>{method.code === 'CASH' ? t.cash : <>{t.ready} <strong>{method.readyCards}</strong></>}</span>
                  {!ready && <small>{t.unavailable}</small>}
                </div>
                <Button icon={<Power size={15} />} disabled={!method.enabled && !ready}
                  onClick={() => { setError(''); setSelected(method); }}>{method.enabled ? t.disable : t.enable}</Button>
              </article>;
            })}
          </div>}
      </div>
      <Modal open={selected !== null} destroyOnHidden centered title={selected ? name(selected) + ' · ' + action : action}
        className="bank-card-modal" okText={action} cancelText={t.cancel} confirmLoading={saving}
        closable={!saving} keyboard={!saving} mask={{ closable: false }} cancelButtonProps={{ disabled: saving }}
        onOk={() => void confirm()} onCancel={() => { if (!pending.current) setSelected(null); }}>
        <p className="payment-method-confirm">{selected?.enabled ? t.disableNote : selected?.code === 'CASH' ? t.cash : t.enableNote}</p>
        {error && <Alert type="error" showIcon title={error} />}
      </Modal>
    </main>
  </ConfigProvider>;
}
