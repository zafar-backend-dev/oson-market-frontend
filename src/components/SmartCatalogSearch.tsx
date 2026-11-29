import { useEffect, useState } from 'react';
import { Input } from 'antd';
import { Search, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { API_BASE_URL } from '../constants';
import type { Language } from '../types/auth';

interface Product {
  id: string;
  slug: string | null;
  title: string;
  shortDescription: string | null;
  imageUrl: string | null;
  price: number | null;
}

interface Result {
  products: Product[];
  correction: string | null;
  nearby: boolean;
  hasMore: boolean;
}

const labels = {
  uz: {
    recent: 'Oxirgi qidiruvlar', clear: 'Tarixni o‘chirish', tips: 'Mahsulot tavsiyalari',
    searching: 'Qidirilmoqda…', empty: 'Mahsulot topilmadi.', near: 'Aniq natija topilmadi. Yaqin mahsulotlar',
    error: 'Qidiruvni yuklab bo‘lmadi.', retry: 'Qayta urinib ko‘ring', more: 'Yana ko‘rsatish',
    correction: 'Balki siz quyidagini demoqchidirsiz?', noPrice: 'Narx ko‘rsatilmagan', all: 'Barcha natijalar',
  },
  ru: {
    recent: 'Недавние запросы', clear: 'Очистить историю', tips: 'Подсказки по товарам',
    searching: 'Идёт поиск…', empty: 'Товары не найдены.', near: 'Точных результатов нет. Похожие товары',
    error: 'Не удалось загрузить результаты.', retry: 'Повторить', more: 'Показать ещё',
    correction: 'Возможно, вы имели в виду', noPrice: 'Цена не указана', all: 'Все результаты',
  },
} as const;

const storageKey = 'oson-catalog-search-history';
const clickable = 'rounded-md px-2 py-1 text-sm font-medium text-green-800 hover:bg-green-50';

function readHistory(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === 'string').slice(0, 8);
    }
  } catch {
    // Searches still work when storage is unavailable.
  }
  return [];
}

function highlight(text: string, query: string) {
  const terms = query.match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!terms.length) return text;
  const matches = new RegExp('(' + terms.sort((a, b) => b.length - a.length).join('|') + ')', 'giu');
  return text.split(matches).map((part, i) => i % 2
    ? <mark key={i} className="rounded-sm bg-yellow-100 text-inherit">{part}</mark>
    : part);
}

function productLink(product: Product): string {
  return '/products/' + encodeURIComponent(product.slug || product.id);
}

interface Props {
  language: Language;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

export function SmartCatalogSearch({ language, value, onChange, placeholder }: Props) {
  const t = labels[language];
  const query = value.trim();
  const [request, setRequest] = useState({ query: '', language, page: 0 });
  const [received, setReceived] = useState<{ query: string; language: Language; result: Result } | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [focused, setFocused] = useState(false);
  const [history, setHistory] = useState(readHistory);

  useEffect(() => {
    if (!query) {
      setRequest({ query: '', language, page: 0 });
      setReceived(null);
      setLoading(false);
      setFailed(false);
      return;
    }
    const timer = window.setTimeout(() => setRequest({ query, language, page: 0 }), 240);
    return () => window.clearTimeout(timer);
  }, [language, query]);

  useEffect(() => {
    if (!request.query || request.query !== query || request.language !== language) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ q: query, page: String(request.page), size: '20' });
    setLoading(true);
    setFailed(false);
    fetch(API_BASE_URL + '/api/catalog/search?' + params, {
      signal: controller.signal,
      headers: { 'Accept-Language': language },
    }).then(async response => {
      if (!response.ok) throw new Error('Search failed');
      const result: Result = await response.json();
      if (controller.signal.aborted) return;
      setReceived(previous => {
        if (!request.page || previous?.query !== query || previous.language !== language) {
          return { query, language, result };
        }
        const ids = new Set(previous.result.products.map(product => product.id));
        return { query, language, result: { ...previous.result, hasMore: result.hasMore, products: [
          ...previous.result.products, ...result.products.filter(product => !ids.has(product.id)),
        ] } };
      });
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [language, query, request, revision]);

  const storeHistory = (next: string[]) => {
    setHistory(next);
    try {
      if (next.length) localStorage.setItem(storageKey, JSON.stringify(next));
      else localStorage.removeItem(storageKey);
    } catch {
      // History remains available for the current session.
    }
  };

  const remember = (text: string) => {
    if (text) storeHistory([text, ...history.filter(item => item.toLowerCase() !== text.toLowerCase())].slice(0, 8));
  };

  const selectQuery = (text: string) => {
    onChange(text);
    remember(text);
    setFocused(false);
  };

  const result = received?.query === query && received.language === language ? received.result : null;
  const pending = !!query && (request.query !== query || request.language !== language || loading);
  const price = new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'uz-UZ', { style: 'currency', currency: 'UZS', maximumFractionDigits: 0 });
  const renderProduct = (product: Product, compact: boolean) => (
    <li key={product.id} className="min-w-0">
      <Link to={productLink(product)} onClick={() => remember(query)}
        className="flex min-w-0 gap-3 rounded-lg border border-slate-200 p-2 hover:border-green-600">
        {product.imageUrl
          ? <img src={API_BASE_URL + product.imageUrl} alt="" loading="lazy"
              className={compact ? 'h-11 w-11 shrink-0 rounded object-contain' : 'h-16 w-16 shrink-0 rounded object-contain'} />
          : <ShoppingBag aria-hidden="true" className="h-10 w-10 shrink-0 p-2 text-slate-400" />}
        <span className="min-w-0 text-sm">
          <span className="block break-words font-semibold">{highlight(product.title, query)}</span>
          {!compact && product.shortDescription && <span className="line-clamp-2 text-slate-600">{highlight(product.shortDescription, query)}</span>}
          <span className="block text-sm text-slate-700">{product.price == null ? t.noPrice : price.format(product.price)}</span>
        </span>
      </Link>
    </li>
  );

  return (
    <div className="space-y-3" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
    }}>
      <form role="search" onSubmit={event => {
        event.preventDefault();
        remember(query);
        setFocused(false);
      }}>
        <Input size="large" allowClear value={value} maxLength={160}
          onChange={event => { onChange(event.target.value); setFailed(false); }}
          onFocus={() => setFocused(true)}
          onKeyDown={event => { if (event.key === 'Escape') setFocused(false); }}
          prefix={<Search aria-hidden="true" className="mr-1 h-4 w-4 text-slate-500" />}
          placeholder={placeholder} aria-label={placeholder} />
      </form>
      {focused && !query && history.length > 0 && (
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">{t.recent}</span>
            <button type="button" className={clickable} onClick={() => storeHistory([])}>{t.clear}</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {history.map(item => <button key={item} type="button" className={clickable} onClick={() => selectQuery(item)}>{item}</button>)}
          </div>
        </div>
      )}
      {focused && result && !result.nearby && result.products.length > 0 && (
        <>
          <ul aria-label={t.tips} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {result.products.slice(0, 3).map(product => renderProduct(product, true))}
          </ul>
          <button type="button" className={clickable} onClick={() => selectQuery(query)}>{t.all}</button>
        </>
      )}
      <div aria-live="polite" className="space-y-2">
        {pending && <p className="text-sm text-slate-600">{t.searching}</p>}
        {query && failed && <p className="text-sm text-red-800">{t.error}{' '}
          <button type="button" className={clickable} onClick={() => setRevision(n => n + 1)}>{t.retry}</button>
        </p>}
        {result?.correction && <p className="text-sm text-slate-700">{t.correction}{' '}
          <button type="button" className={clickable} onClick={() => selectQuery(result.correction!)}>{result.correction}</button>
        </p>}
        {result?.nearby && <p className="text-sm text-slate-700">{t.near}</p>}
        {result && !result.products.length && <p className="text-sm text-slate-700">{t.empty}</p>}
      </div>
      {result && (!focused || result.nearby) && result.products.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {result.products.map(product => renderProduct(product, false))}
        </ul>
      )}
      {result?.hasMore && (!focused || result.nearby) && (
        <button type="button" className={clickable} disabled={pending}
          onClick={() => { remember(query); setRequest(previous => ({ query, language, page: previous.page + 1 })); }}>{t.more}</button>
      )}
    </div>
  );
}
