import { Alert, Button, ConfigProvider, Input, Modal, Skeleton, theme } from 'antd';
import { ArrowLeftRight, CircleAlert, CreditCard, Globe2, Landmark, Pencil, Plus, Power, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { fetchWithSessionRefresh } from '../services/sessionManager';
import type { Language } from '../types/auth';
import './adminBankCards.css';

const methods = ['VISA', 'MASTERCARD', 'HUMO', 'UZCARD'] as const;
export type Method = typeof methods[number];
type Details = {
  holderName: string; currency: string; country: string;
  minimumAmount: string | null; maximumAmount: string | null;
  instructionUz: string | null; instructionRu: string | null;
};
const brands: Record<Method, string> = { VISA: 'VISA', MASTERCARD: 'Mastercard', HUMO: 'HUMO', UZCARD: 'UZCARD' };
type Card = {
  id: string; method: Method; bankName: string; cardLabel: string; maskedCardNumber: string;
  active: boolean; retiredAt: string | null;
  details: Details | null;
};
type Dialog = { kind: 'add' } | { kind: 'edit' | 'replace' | 'toggle'; card: Card };
const endpoint = '/api/admin/payment-bank-cards';
const brandAssets: Record<Method, string> = { VISA: 'visa.svg', MASTERCARD: 'mastercard.svg', HUMO: 'humo.png', UZCARD: 'uzcard.png' };

export function CardBrand({ method }: { method: Method }) {
  return <span className="bank-card-brand">
    <img src={`/payment-brands/${brandAssets[method]}`} alt={brands[method]} />
  </span>;
}

const copy = {
  uz: {
    title: 'Bank kartalari', add: 'Karta qo‘shish', active: 'Faol', inactive: 'Faol emas', retired: 'Arxiv',
    edit: 'Tahrirlash', replace: 'Raqamni almashtirish', deactivate: 'Faolsizlantirish', activate: 'Faollashtirish',
    bank: 'Bank nomi', label: 'Karta nomi', method: 'To‘lov tizimi', number: 'Karta raqami', save: 'Saqlash',
    cancel: 'Bekor qilish', retry: 'Qayta urinish', empty: 'Hali bank kartalari yo‘q', noneActive: 'Faol kartalar yo‘q',
    noneInactive: 'Faol bo‘lmagan kartalar yo‘q', replaceNote: 'Avvalgi karta arxivga o‘tadi. Uning tarixi saqlanadi.',
    deactivateNote: 'Bu karta yangi to‘lovlar uchun ko‘rsatilmaydi.', activateNote: 'Karta faol kartalar ro‘yxatiga qaytadi.',
    failed: 'Amal bajarilmadi. Qayta urinib ko‘ring.', loadedError: 'Kartalar ro‘yxatini yuklab bo‘lmadi.',
    required: 'Barcha kerakli maydonlarni to‘ldiring.', added: 'Karta qo‘shildi.', edited: 'Karta yangilandi.',
    replaced: 'Karta raqami almashtirildi.', toggled: 'Karta holati yangilandi.', loading: 'Kartalar yuklanmoqda',
    holder: 'Karta egasining ism-familiyasi', currency: 'Valyuta kodi', country: 'Mamlakat kodi',
    minimum: 'Minimal summa', maximum: 'Maksimal summa', instructionsUz: 'Yo‘riqnoma (UZ)', instructionsRu: 'Yo‘riqnoma (RU)',
    missing: 'To‘lov uchun tayyor emas',
    bankDetails: 'Karta va bank', paymentDetails: 'To‘lov shartlari', helpDetails: 'Mijozga yo‘riqnoma', holderShort: 'Karta egasi',
  },
  ru: {
    title: 'Банковские карты', add: 'Добавить карту', active: 'Активные', inactive: 'Неактивные', retired: 'Архив',
    edit: 'Редактировать', replace: 'Заменить номер', deactivate: 'Деактивировать', activate: 'Активировать',
    bank: 'Название банка', label: 'Название карты', method: 'Платёжная система', number: 'Номер карты', save: 'Сохранить',
    cancel: 'Отмена', retry: 'Повторить', empty: 'Банковских карт пока нет', noneActive: 'Активных карт нет',
    noneInactive: 'Неактивных карт нет', replaceNote: 'Прежняя карта будет архивирована. Её история сохранится.',
    deactivateNote: 'Карта перестанет отображаться для новых платежей.', activateNote: 'Карта вернётся в список активных.',
    failed: 'Не удалось выполнить действие. Повторите попытку.', loadedError: 'Не удалось загрузить список карт.',
    required: 'Заполните все обязательные поля.', added: 'Карта добавлена.', edited: 'Карта обновлена.',
    replaced: 'Номер карты заменён.', toggled: 'Статус карты обновлён.', loading: 'Загрузка карт',
    holder: 'Имя и фамилия держателя', currency: 'Код валюты', country: 'Код страны',
    minimum: 'Минимальная сумма', maximum: 'Максимальная сумма', instructionsUz: 'Инструкция (UZ)', instructionsRu: 'Инструкция (RU)',
    missing: 'Не готова к оплате',
    bankDetails: 'Карта и банк', paymentDetails: 'Условия оплаты', helpDetails: 'Инструкция для покупателя', holderShort: 'Держатель карты',
  },
};

export function AdminBankCardsPage({ language }: { language: Language }) {
  const t = copy[language];
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const [reload, setReload] = useState(0);

  const request = useCallback(async (path: string, method: 'GET' | 'POST' | 'PATCH', body?: object, signal?: AbortSignal) => {
    const response = await fetchWithSessionRefresh(endpoint + path, {
      method, language, signal,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      throw new Error(typeof data?.message === 'string' ? data.message : t.failed);
    }
    return response.json();
  }, [language, t.failed]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    void request('', 'GET', undefined, controller.signal).then((data: Card[]) => {
      if (!controller.signal.aborted) setCards(data);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [reload, request]);

  function open(next: Dialog) {
    setError('');
    setNotice('');
    setDialog(next);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dialog || inFlight.current) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? '').trim();
    const card = dialog.kind === 'add' ? null : dialog.card;
    const bankName = field('bankName');
    const cardLabel = field('cardLabel');
    const cardNumber = field('cardNumber');
    const details = {
      holderName: field('holderName'), currency: field('currency'), country: field('country'),
      minimumAmount: field('minimumAmount').replace(',', '.') || null,
      maximumAmount: field('maximumAmount').replace(',', '.') || null,
      instructionUz: field('instructionUz') || null, instructionRu: field('instructionRu') || null,
    };
    if (((dialog.kind === 'add' || dialog.kind === 'edit') &&
        (!bankName || !cardLabel || !details.holderName || !details.currency || !details.country))
        || ((dialog.kind === 'add' || dialog.kind === 'replace') && !cardNumber)) {
      setError(t.required);
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      let updated: Card;
      switch (dialog.kind) {
        case 'add':
          updated = await request('', 'POST', { bankName, cardLabel, cardNumber, method: field('method'), details });
          setNotice(t.added);
          break;
        case 'edit':
          updated = await request('/' + dialog.card.id, 'PATCH', { bankName, cardLabel, details });
          setNotice(t.edited);
          break;
        case 'replace':
          updated = await request('/' + dialog.card.id + '/replacement', 'POST', { cardNumber });
          setNotice(t.replaced);
          setReload(value => value + 1);
          break;
        case 'toggle':
          updated = await request('/' + dialog.card.id + '/activation', 'PATCH', { active: !dialog.card.active });
          setNotice(t.toggled);
          break;
      }
      if (dialog.kind !== 'replace') {
        setCards(items => card ? items.map(item => item.id === updated.id ? updated : item) : [updated, ...items]);
      }
      setDialog(null);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t.failed);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  const selected = dialog && dialog.kind !== 'add' ? dialog.card : null;
  const action = dialog?.kind === 'add' ? t.add : dialog?.kind === 'edit' ? t.edit
    : dialog?.kind === 'replace' ? t.replace : selected?.active ? t.deactivate : t.activate;
  const groups = [
    { name: t.active, list: cards.filter(card => card.active), empty: t.noneActive },
    { name: t.inactive, list: cards.filter(card => !card.active), empty: t.noneInactive },
  ];

  return <ConfigProvider theme={{
    inherit: false,
    algorithm: theme.defaultAlgorithm,
    token: { colorPrimary: '#15803d', colorTextBase: '#14231c', colorBgBase: '#ffffff',
      colorBgLayout: '#f7f6f2', colorBorder: '#dbe5dc', colorBorderSecondary: '#e5ece6',
      borderRadius: 8, fontFamily: "'DM Sans', 'Plus Jakarta Sans', -apple-system, sans-serif" },
  }}>
    <main className="bank-cards-page" data-theme="light">
      <div className="bank-cards-content">
        <header className="bank-cards-header">
          <div className="bank-cards-heading"><span className="bank-cards-emblem"><CreditCard size={22} /></span><h1>{t.title}</h1></div>
          <Button type="primary" icon={<Plus size={17} />} onClick={() => open({ kind: 'add' })}>{t.add}</Button>
        </header>
        {notice && <Alert className="bank-cards-feedback" type="success" showIcon title={notice} closable onClose={() => setNotice('')} />}
        {loading ? <div className="bank-cards-grid" aria-label={t.loading} aria-busy="true">
          {[1, 2, 3].map(key => <div className="bank-cards-placeholder" key={key}><Skeleton active paragraph={{ rows: 2 }} /></div>)}
        </div> : loadError ? <Alert type="error" showIcon title={t.loadedError} action={
          <Button icon={<RefreshCw size={15} />} onClick={() => setReload(value => value + 1)}>{t.retry}</Button>
        } /> : cards.length === 0 ? <div className="bank-cards-empty"><CreditCard size={28} /><p>{t.empty}</p></div>
          : groups.map(group => <section className="bank-cards-group" key={group.name} aria-label={group.name}>
            <h2>{group.name}<span>{group.list.length}</span></h2>
            {group.list.length === 0 ? <p className="bank-cards-empty-row">{group.empty}</p> : <div className="bank-cards-grid">
              {group.list.map(card => <article className="bank-card" key={card.id} data-active={card.active} data-brand={card.method}>
                <div className="bank-card-face">
                  <div className="bank-card-top"><span className="bank-card-bank"><Landmark size={15} aria-hidden="true" />{card.bankName}</span><CardBrand method={card.method} /></div>
                  <div className="bank-card-number"><CreditCard size={18} aria-hidden="true" /><span>{card.maskedCardNumber}</span></div>
                  <div className="bank-card-details">{card.details ? <>
                    <span><small>{t.holderShort}</small>{card.details.holderName}</span><strong>{card.details.currency}</strong>
                  </> : <span>{t.missing}</span>}</div>
                </div>
                <div className="bank-card-bottom">
                  <span>{card.cardLabel}</span>
                  {card.details && <span className="bank-card-country"><Globe2 size={13} aria-hidden="true" />{card.details.country}</span>}
                  <span className="bank-card-status">{card.retiredAt ? t.retired : card.active ? t.active : t.inactive}</span>
                </div>
                {!card.retiredAt && <div className="bank-card-actions">
                  <Button type="text" size="small" icon={<Pencil size={15} />} title={t.edit} aria-label={t.edit} onClick={() => open({ kind: 'edit', card })} />
                  <Button type="text" size="small" icon={<ArrowLeftRight size={16} />} title={t.replace} aria-label={t.replace} onClick={() => open({ kind: 'replace', card })} />
                  <Button type="text" size="small" icon={<Power size={16} />} title={card.active ? t.deactivate : t.activate} aria-label={card.active ? t.deactivate : t.activate} onClick={() => open({ kind: 'toggle', card })} />
                </div>}
              </article>)}
            </div>}
          </section>)}
      </div>
      <Modal open={dialog !== null} destroyOnHidden title={action} centered width={dialog?.kind === 'add' || dialog?.kind === 'edit' ? 574 : 440}
        className="bank-card-modal"
        footer={null} closable={!saving} mask={{ closable: false }} keyboard={!saving}
        onCancel={() => { if (!inFlight.current) setDialog(null); }}>
        {dialog && <form className="bank-card-form" onSubmit={submit} autoComplete="off" noValidate>
          {selected && <div className="bank-card-selected"><CreditCard size={18} /><span>{selected.cardLabel}</span><strong>{selected.maskedCardNumber}</strong></div>}
          {(dialog.kind === 'add' || dialog.kind === 'edit') && <>
            <fieldset className="bank-card-fields"><legend>{t.bankDetails}</legend><div className="bank-card-form-grid">
              {dialog.kind === 'add' && <>
                <label>{t.method}<select name="method">
                  {methods.map(method => <option value={method} key={method}>{brands[method]}</option>)}
                </select></label>
                <label>{t.number}<Input name="cardNumber" required maxLength={32} inputMode="numeric"
                  autoComplete="off" spellCheck={false} placeholder="0000 0000 0000 0000" /></label>
              </>}
              <label>{t.bank}<Input name="bankName" defaultValue={selected?.bankName} required maxLength={150} /></label>
              <label>{t.label}<Input name="cardLabel" defaultValue={selected?.cardLabel} required maxLength={100} /></label>
              <label className="bank-card-holder-input">{t.holder}<Input name="holderName" defaultValue={selected?.details?.holderName} required maxLength={150} /></label>
            </div></fieldset>
            <fieldset className="bank-card-fields"><legend>{t.paymentDetails}</legend><div className="bank-card-form-grid">
              <label>{t.currency}<Input name="currency" defaultValue={selected?.details?.currency} required maxLength={8} placeholder="UZS" /></label>
              <label>{t.country}<Input name="country" defaultValue={selected?.details?.country} required maxLength={2} placeholder="UZ" /></label>
              <label>{t.minimum}<Input name="minimumAmount" defaultValue={selected?.details?.minimumAmount ?? undefined} inputMode="decimal" maxLength={20} /></label>
              <label>{t.maximum}<Input name="maximumAmount" defaultValue={selected?.details?.maximumAmount ?? undefined} inputMode="decimal" maxLength={20} /></label>
            </div></fieldset>
            <fieldset className="bank-card-fields"><legend>{t.helpDetails}</legend><div className="bank-card-form-grid">
              <label>{t.instructionsUz}<Input.TextArea name="instructionUz" defaultValue={selected?.details?.instructionUz ?? undefined} autoSize={{ minRows: 1, maxRows: 3 }} maxLength={1000} /></label>
              <label>{t.instructionsRu}<Input.TextArea name="instructionRu" defaultValue={selected?.details?.instructionRu ?? undefined} autoSize={{ minRows: 1, maxRows: 3 }} maxLength={1000} /></label>
            </div></fieldset>
          </>}
          {dialog.kind === 'replace' && <label>{t.number}
            <Input name="cardNumber" required maxLength={32} inputMode="numeric" autoComplete="off"
              spellCheck={false} size="large" placeholder="0000 0000 0000 0000" />
          </label>}
          {(dialog.kind === 'replace' || dialog.kind === 'toggle') && <p className="bank-card-form-note"><CircleAlert size={16} />
            {dialog.kind === 'replace' ? t.replaceNote : selected?.active ? t.deactivateNote : t.activateNote}
          </p>}
          {error && <Alert type="error" showIcon title={error} />}
          <div className="bank-card-form-actions">
            <Button disabled={saving} onClick={() => setDialog(null)}>{t.cancel}</Button>
            <Button type="primary" danger={dialog.kind === 'toggle' && selected?.active}
              htmlType="submit" loading={saving}>{dialog.kind === 'edit' ? t.save : action}</Button>
          </div>
        </form>}
      </Modal>
    </main>
  </ConfigProvider>;
}
