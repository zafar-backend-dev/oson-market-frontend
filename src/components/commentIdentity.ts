import type { Language } from '../types/auth';

export function commentName(value: string | null | undefined, language: Language) {
  return publicIdentity(value) ?? (language === 'ru' ? 'Пользователь' : 'Foydalanuvchi');
}

export function publicIdentity(value: string | null | undefined) {
  const name = value?.trim();
  return name && !/google_|@|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/i.test(name) ? name : null;
}

export function commentInitials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase();
}
