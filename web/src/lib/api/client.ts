import { API_CONFIG, API_ENDPOINTS } from "../api-config";
import {
  decodeClearResult,
  decodeHealth,
  decodePlateChange,
  decodeScanResult,
  decodeState,
  decodeSystemResult,
  ProtocolError,
} from "./decode";
import type { ClearResult, Health, PlateChangeResult, ScanRequest, ScanResult, StateSnapshot, SystemResult } from "./types";

export type ApiErrorKind = "network" | "timeout" | "http" | "protocol";

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; kind: ApiErrorKind; status?: number; message: string };

/** Bilinen sunucu hata metinlerinin Türkçe karşılıkları. */
const SERVER_MESSAGES: Record<string, string> = {
  "unsupported plate format": "Desteklenmeyen plaka biçimi (ör. 34 ABC 123).",
  "request_id already used for a different observation": "Bu istek kimliği farklı bir gözlemle kullanılmış (çakışma).",
  "plate must be a string of at most 32 characters": "Plaka en fazla 32 karakter olmalı.",
  "confidence must be a finite number between 0 and 1": "Güven değeri 0 ile 1 arasında olmalı.",
};

function serverDetail(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const data = body as Record<string, unknown>;
  // FastAPI: {"detail": "..."}; stdlib demo sunucusu: {"error": "..."}
  const detail = typeof data.detail === "string" ? data.detail : typeof data.error === "string" ? data.error : null;
  return detail;
}

function httpMessage(status: number, detail: string | null): string {
  const translated = detail ? SERVER_MESSAGES[detail] ?? detail : null;
  if (status === 409) return translated ?? "Çakışma: bu istek kimliği farklı veriyle kullanılmış.";
  if (status === 400 || status === 422) return translated ? `İstek kabul edilmedi: ${translated}` : "İstek kabul edilmedi.";
  if (status === 413) return "İstek çok büyük.";
  if (status === 404) return "API ucu bulunamadı.";
  if (status >= 500) return "Sunucu hatası. Backend çalışıyor mu?";
  return translated ?? `Beklenmeyen yanıt (HTTP ${status}).`;
}

async function request<T>(path: string, decode: (body: unknown) => T, body?: unknown): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_CONFIG.REQUEST_TIMEOUT_MS);
  try {
    const init: RequestInit = body === undefined
      ? { cache: "no-store", signal: controller.signal }
      : {
          method: "POST",
          cache: "no-store",
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        };
    const response = await fetch(path, init);
    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      if (response.ok) return { ok: false, kind: "protocol", status: response.status, message: "Sunucu yanıtı okunamadı." };
    }
    if (!response.ok) {
      return { ok: false, kind: "http", status: response.status, message: httpMessage(response.status, serverDetail(payload)) };
    }
    return { ok: true, data: decode(payload) };
  } catch (error) {
    if (error instanceof ProtocolError) {
      return { ok: false, kind: "protocol", message: "Sunucu yanıtı beklenen biçimde değil." };
    }
    if (controller.signal.aborted) {
      return { ok: false, kind: "timeout", message: "Sunucu zamanında yanıt vermedi." };
    }
    return { ok: false, kind: "network", message: "Backend'e ulaşılamıyor." };
  } finally {
    clearTimeout(timeout);
  }
}

export function getState(): Promise<ApiResult<StateSnapshot>> {
  return request(API_ENDPOINTS.STATE, decodeState);
}

export function getHealth(): Promise<ApiResult<Health>> {
  return request(API_ENDPOINTS.HEALTH, decodeHealth);
}

export function postScan(body: ScanRequest): Promise<ApiResult<ScanResult>> {
  return request(API_ENDPOINTS.SCAN, decodeScanResult, body);
}

export function postClear(): Promise<ApiResult<ClearResult>> {
  return request(API_ENDPOINTS.CLEAR, decodeClearResult, {});
}

export function postAddPlate(plate: string): Promise<ApiResult<PlateChangeResult>> {
  return request(API_ENDPOINTS.PLATE_ADD, decodePlateChange, { plate });
}

export function postRemovePlate(plate: string): Promise<ApiResult<PlateChangeResult>> {
  return request(API_ENDPOINTS.PLATE_REMOVE, decodePlateChange, { plate });
}

export function postSystem(enabled: boolean): Promise<ApiResult<SystemResult>> {
  return request(API_ENDPOINTS.SYSTEM, decodeSystemResult, { enabled });
}
