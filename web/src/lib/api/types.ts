/**
 * Dashboard'un kullandığı demo API'sinin istemci tipleri.
 * Kaynak: docs/api.md ve backend/store.py yanıtları. Bu tipler yeni bir API
 * garantisi değildir; sunucu yanıtı `decode.ts` ile doğrulanır.
 */

export type Decision = "allow" | "deny" | "unreadable" | "error";
export type ApiBarrierState = "closed" | "open_waiting_clear";
export type BarrierAction = "open" | "close" | "none";
export type Fault = "none" | "ocr_error" | "network_timeout";

export const DECISIONS: readonly Decision[] = ["allow", "deny", "unreadable", "error"];
export const FAULTS: readonly Fault[] = ["none", "ocr_error", "network_timeout"];

/** Kaydın kaynağı: dashboard'dan sentetik deneme veya ESP32 kamera gözlemi. */
export type EventSource = "demo" | "camera";

/** Birleşik listede kayıt sayısı sınırı; backend her iki listeyi de son 50 ile sınırlar. */
export const MAX_EVENTS = 50;

export interface AccessEvent {
  /** Birleşik listede tekil anahtar (request_id kaynaklar arasında tekrarlanabilir). */
  id: string;
  source: EventSource;
  requestId: string;
  plate: string;
  confidence: number;
  decision: Decision;
  reason: string;
  barrierAction: BarrierAction;
  createdAt: string;
}

export interface StateSnapshot {
  mode: string;
  realOcr: boolean | null;
  physicalHardware: boolean | null;
  barrier: ApiBarrierState;
  allowedPlates: string[];
  /** Sentetik denemeler ve kamera gözlemleri birleşik; en yeniden eskiye, en fazla 50 kayıt. */
  events: AccessEvent[];
  /** Cihazdan gelen son kayıt; heartbeat değildir, bağlantı kanıtı sayılmaz. */
  deviceLastSeen: DeviceContact | null;
  /** Otomatik algılama açık mı? Kapalıyken cihaz ultrasonik tetiklemeyi yok sayar. Eski backend: true. */
  systemEnabled: boolean;
}

export interface DeviceContact {
  deviceId: string;
  at: string;
}

export interface Health {
  status: string;
  version: string;
  mode: string;
}

/** POST /api/demo/scan gövdesi (sunucunun beklediği biçim). */
export interface ScanRequest {
  request_id: string;
  plate: string;
  confidence: number;
  fault: Fault;
}

export interface ScanResult extends AccessEvent {
  duplicate: boolean;
  barrier: ApiBarrierState;
}

export interface ClearResult {
  barrier: ApiBarrierState;
  barrierAction: BarrierAction;
}

export interface SystemResult {
  systemEnabled: boolean;
}

export interface PlateChangeResult {
  plate: string;
  added: boolean;
}
