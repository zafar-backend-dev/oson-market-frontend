// export const BACKEND_API_URL = 'http://localhost:8080';
export const BACKEND_API_URL = 'https://api.osonmarket24.uz';

const configuredApiBase = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = configuredApiBase
  ? new URL(configuredApiBase, window.location.origin).href.replace(/\/+$/, '')
  : BACKEND_API_URL;

export const PUBLIC_SITE_ORIGIN = 'https://osonmarket24.uz';

declare const __BUNDLED_ANDROID_APK__: boolean;
export const ANDROID_APK_URL = import.meta.env.VITE_ANDROID_APK_URL?.trim() ||
  (__BUNDLED_ANDROID_APK__ ? '/downloads/oson-market.apk' : '');
