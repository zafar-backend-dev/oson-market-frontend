import type { Language } from '../types/auth';
import { sessionManager, fetchWithSessionRefresh } from './sessionManager';

export const moderationChanged = 'oson-moderation-changed';
export const moderationPath = '/api/admin/moderation/reports';

export async function moderationRequest<T>(language: Language, path: string, options?: {
  body?: object;
  method?: 'POST';
  signal?: AbortSignal;
}): Promise<T> {
  const token = sessionManager.getCurrentAccessToken();
  if (!token) throw new Error('Authentication required');
  const response = await fetchWithSessionRefresh(moderationPath + path, {
    accessToken: token,
    language,
    method: options?.method ?? (options?.body ? 'PATCH' : 'GET'),
    body: options?.body ? JSON.stringify(options.body) : undefined,
    headers: options?.body ? { 'Content-Type': 'application/json' } : undefined,
    signal: options?.signal,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}
