import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { PUBLIC_SITE_ORIGIN } from '../constants';
import { useCart } from '../contexts/CartContext';
import type { Language } from '../types/auth';

type Route = [path: string, uz: string, ru: string, uzDescription?: string, ruDescription?: string];
export const pageRoutes: Route[] = [
  ['/', 'Onlayn do‘kon', 'Интернет-магазин', 'Oson Market katalogidan mahsulot tanlang va buyurtma bering.', 'Выбирайте товары в каталоге Oson Market и оформляйте заказы.'],
  ['/catalog', 'Katalog', 'Каталог', 'Oson Market mahsulotlarini kategoriyalar bo‘yicha ko‘ring.', 'Смотрите товары Oson Market по категориям.'],
  ['/branches', 'Filiallar', 'Филиалы', 'Oson Market filiallari va manzillarini ko‘ring.', 'Найдите филиалы и адреса Oson Market.'],
  ['/about', 'Biz haqimizda', 'О нас', 'Oson Market do‘koni haqida ma’lumot.', 'Информация о магазине Oson Market.'],
  ['/products/:idOrSlug', 'Mahsulot', 'Товар', 'Oson Market katalogidagi mahsulot tafsilotlari.', 'Информация о товаре в каталоге Oson Market.'],
  ['/catalog/products/:idOrSlug', 'Mahsulot', 'Товар', 'Oson Market katalogidagi mahsulot tafsilotlari.', 'Информация о товаре в каталоге Oson Market.'],
  ['/privacy-policy', 'Maxfiylik siyosati', 'Политика конфиденциальности', 'Oson Market shaxsiy ma’lumotlarni qanday boshqarishi haqida.', 'Как Oson Market обрабатывает персональные данные.'],
  ['/terms', 'Foydalanish qoidalari', 'Правила использования', 'Oson Market xizmatidan foydalanish qoidalari.', 'Правила использования сервиса Oson Market.'],
  ['/contact', 'Bog‘lanish', 'Контакты', 'Oson Market bilan bog‘lanish usullari.', 'Как связаться с Oson Market.'],
  ['/download', 'Ilovani yuklab olish', 'Скачать приложение', 'Oson Market Android ilovasini yuklab oling.', 'Скачайте приложение Oson Market для Android.'],
  ['/delete-account', 'Hisobni o‘chirish', 'Удаление аккаунта'],
  ['/auth/sign-in', 'Kirish', 'Вход'],
  ['/auth/sign-in/verify', 'Kirishni tasdiqlash', 'Подтверждение входа'],
  ['/auth/sign-up', 'Ro‘yxatdan o‘tish', 'Регистрация'],
  ['/auth/sign-up/verify', 'Ro‘yxatdan o‘tishni tasdiqlash', 'Подтверждение регистрации'],
  ['/auth/forgot-password', 'Parolni tiklash', 'Восстановление пароля'],
  ['/auth/reset-password', 'Yangi parol', 'Новый пароль'],
  ['/auth/google/callback', 'Google orqali kirish', 'Вход через Google'],
  ['/profile', 'Mening profilim', 'Мой профиль'],
  ['/security', 'Hisob xavfsizligi', 'Безопасность аккаунта'],
  ['/chat', 'Xabarlar', 'Сообщения'],
  ['/orders', 'Mening buyurtmalarim', 'Мои заказы'],
  ['/orders/:orderId', 'Buyurtma tafsilotlari', 'Детали заказа'],
  ['/orders/:orderId/payment', 'Buyurtma to‘lovi', 'Оплата заказа'],
  ['/admin/backups', 'Zaxira nusxalari', 'Резервные копии'],
  ['/admin/legal', 'Huquqiy hujjatlar', 'Правовые документы'],
  ['/admin/bank-cards', 'Bank kartalari', 'Банковские карты'],
  ['/admin/payment-methods', 'To‘lov usullari', 'Способы оплаты'],
  ['/admin/transactions', 'Tranzaksiyalar', 'Транзакции'],
  ['/admin/moderation', 'Shikoyatlar', 'Жалобы'],
  ['/admin/system-messages', 'Tizim xabarlari', 'Системные сообщения'],
  ['/admin/deleted-accounts', 'O‘chirilgan hisoblar', 'Удалённые аккаунты'],
  ['/admin/android-release', 'Android versiyalari', 'Версии Android'],
  ['/admin/chat', 'Xabarlar', 'Сообщения'],
  ['/admin/categories', 'Kategoriyalar', 'Категории'],
  ['/admin/brands', 'Brendlar', 'Бренды'],
  ['/admin/products', 'Mahsulotlar', 'Товары'],
  ['/admin/products/:productId', 'Mahsulot tafsilotlari', 'Детали товара'],
  ['/admin/orders', 'Buyurtmalar', 'Заказы'],
  ['/admin/orders/telegram-recipients', 'Telegram bildirishnomalari', 'Уведомления Telegram'],
  ['/admin/orders/:orderId', 'Buyurtma tafsilotlari', 'Детали заказа'],
  ['/admin/branches', 'Filiallar', 'Филиалы'],
  ['/admin/site-logo', 'Logotip va brend banneri', 'Логотип и баннер бренда'],
  ['/admin/about', 'Biz haqimizda', 'О нас'],
  ['/admin/users', 'Foydalanuvchilar', 'Пользователи'],
  ['/admin/statistics', 'Statistika', 'Статистика'],
  ['/admin/advertisements', 'Reklamalar', 'Реклама'],
];

type Details = { title?: string; description?: string; canonical?: string; image?: string | null; brand?: string; noindex?: boolean };
const origin = PUBLIC_SITE_ORIGIN;
const update = createContext<((value: (previous: DetailState) => DetailState) => void) | null>(null);
type DetailState = { key: string; details: Details } | null;
function routeKey(pathname: string, search: string, language: Language) {
  return pathname + search + '|' + language;
}

export function usePageDetails(language: Language, details: Details | null) {
  const set = useContext(update);
  const { pathname, search } = useLocation();
  const key = routeKey(pathname, search, language);
  const { title, description, canonical, image, brand, noindex } = details ?? {};
  useLayoutEffect(() => {
    if (!set || !(title || description || canonical || image || brand || noindex)) return;
    const entry = { key, details: { title, description, canonical, image, brand, noindex } };
    set(() => entry);
    return () => set(previous => previous === entry ? null : previous);
  }, [set, key, title, description, canonical, image, brand, noindex]);
}

export function pageMetadata(pathname: string, language: Language, details?: Details, drawerOpen = false) {
  const route = pageRoutes.find(([pattern]) => matchPath(pattern, pathname));
  const russian = language === 'ru';
  const admin = route?.[0].startsWith('/admin/');
  const name = (details?.title && plain(details.title)) || route?.[russian ? 2 : 1] ||
    (russian ? 'Страница не найдена' : 'Sahifa topilmadi');
  const routeTitle = route?.[0] === '/' && !details?.title ? 'Oson Market — ' + name
    : name + ' — Oson Market' + (admin ? ' Admin' : '');
  const description = (details?.description && plain(details.description)) || route?.[russian ? 4 : 3];
  const product = route?.[0].includes(':idOrSlug');
  const noindex = !route?.[russian ? 4 : 3] || !description || details?.noindex || (product && !details?.canonical);
  const canonical = !noindex ? new URL(details?.canonical || pathname.replace(/\/+$/, '') || '/', origin).href : undefined;
  const image = !noindex && details?.image ? publicImage(details.image) : undefined;
  const title = drawerOpen ? (russian ? 'Корзина' : 'Savat') + ' — Oson Market' : routeTitle;
  return { title, socialTitle: !noindex ? routeTitle : undefined,
    description: !noindex ? description : undefined, noindex: Boolean(noindex), canonical, image, brand: noindex ? undefined : details?.brand,
    socialType: noindex ? undefined : product ? 'product' : 'website' };
}

function plain(value: string) {
  return value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
function publicImage(value: string) {
  try {
    const url = new URL(value, origin);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch { /* Invalid image URL */ }
}

function meta(attribute: 'name' | 'property', key: string, value?: string) {
  const selector = 'meta[' + attribute + '="' + key + '"]';
  const [existing, ...duplicates] = document.head.querySelectorAll<HTMLMetaElement>(selector);
  duplicates.forEach(node => node.remove());
  if (!value) { existing?.remove(); return; }
  const node = existing ?? document.createElement('meta');
  node.setAttribute(attribute, key);
  node.content = value;
  if (!existing) document.head.append(node);
}

function writeMetadata(data: ReturnType<typeof pageMetadata>, language: Language) {
  document.title = data.title;
  meta('name', 'robots', data.noindex ? 'noindex, nofollow' : undefined);
  meta('name', 'description', data.description);
  meta('property', 'og:title', data.socialTitle);
  meta('property', 'og:description', data.description);
  meta('property', 'og:url', data.canonical);
  meta('property', 'og:image', data.image);
  meta('property', 'og:site_name', data.canonical ? 'Oson Market' : undefined);
  meta('property', 'og:type', data.socialType);
  meta('property', 'product:brand', data.brand);
  meta('property', 'og:locale', data.canonical ? (language === 'ru' ? 'ru_RU' : 'uz_UZ') : undefined);
  meta('name', 'twitter:card', data.canonical ? (data.image ? 'summary_large_image' : 'summary') : undefined);
  const [existing, ...duplicates] = document.head.querySelectorAll<HTMLLinkElement>('link[rel="canonical"]');
  duplicates.forEach(node => node.remove());
  if (!data.canonical) existing?.remove();
  else {
    const link = existing ?? document.createElement('link');
    link.rel = 'canonical';
    link.href = data.canonical;
    if (!existing) document.head.append(link);
  }
}

export function WebsiteMetadata({ language, children }: { language: Language; children: ReactNode }) {
  const { pathname, search } = useLocation();
  const { drawerOpen } = useCart();
  const [entry, setEntry] = useState<DetailState>(null);
  useLayoutEffect(() => {
    writeMetadata(pageMetadata(pathname, language, entry?.key === routeKey(pathname, search, language) ? entry.details : undefined, drawerOpen), language);
  }, [pathname, search, language, entry, drawerOpen]);
  return <update.Provider value={setEntry}>{children}</update.Provider>;
}

export function MaintenanceMetadata({ language }: { language: Language }) {
  useLayoutEffect(() => {
    writeMetadata({ ...pageMetadata('/maintenance', language), title: language === 'ru'
      ? 'Технические работы — Oson Market' : 'Texnik ishlar — Oson Market' }, language);
  }, [language]);
  return null;
}

export function NotFound({ language }: { language: Language }) {
  return <main className="mx-auto max-w-xl px-6 py-16 text-slate-800">
    <h1 className="text-2xl font-semibold">{language === 'ru' ? 'Страница не найдена' : 'Sahifa topilmadi'}</h1>
    <a href="/" className="mt-4 inline-block text-green-800 underline">{language === 'ru' ? 'На главную' : 'Bosh sahifaga qaytish'}</a>
  </main>;
}
