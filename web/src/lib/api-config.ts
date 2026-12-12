/**
 * Akıllı Plaka Bariyer Sistemi - Dashboard API yapılandırması
 *
 * Tarayıcı yalnızca göreli `/api/...` adreslerine istek atar. Next.js
 * (`next.config.ts` rewrites) bu istekleri FastAPI backend'ine aktarır.
 * Cihaz uçları (`/api/device/v1/...`) yönlendirilmez; frontend bu uçlara
 * istek atmaz ve cihaz belirteci (token) taşımaz.
 */

export const API_ENDPOINTS = {
  HEALTH: "/api/health",
  STATE: "/api/state",
  SCAN: "/api/demo/scan",
  CLEAR: "/api/demo/clear",
  PLATE_ADD: "/api/plates/add",
  PLATE_REMOVE: "/api/plates/remove",
  SYSTEM: "/api/system",
} as const;

export const API_CONFIG = {
  // Otomatik durum yoklama (polling) sıklığı (milisaniye); sekme gizliyken durur
  POLL_INTERVAL_MS: 1500,

  // Tek bir isteğin zaman aşımı (milisaniye)
  REQUEST_TIMEOUT_MS: 4000,
};
