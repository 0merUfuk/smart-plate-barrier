import {
  DECISIONS,
  MAX_EVENTS,
  type AccessEvent,
  type ApiBarrierState,
  type BarrierAction,
  type ClearResult,
  type Decision,
  type DeviceContact,
  type Health,
  type PlateChangeResult,
  type ScanResult,
  type StateSnapshot,
  type SystemResult,
} from "./types";

/** Sunucu yanıtı beklenen sözleşmeye uymadığında fırlatılır. */
export class ProtocolError extends Error {}

type Json = Record<string, unknown>;

function record(value: unknown, what: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ProtocolError(`${what} must be an object`);
  }
  return value as Json;
}

function string(value: unknown, what: string): string {
  if (typeof value !== "string") throw new ProtocolError(`${what} must be a string`);
  return value;
}

function optionalBoolean(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function barrierState(value: unknown): ApiBarrierState {
  if (value === "closed" || value === "open_waiting_clear") return value;
  throw new ProtocolError("unknown barrier state");
}

function barrierAction(value: unknown): BarrierAction {
  if (value === "open" || value === "close" || value === "none") return value;
  throw new ProtocolError("unknown barrier action");
}

function decision(value: unknown): Decision {
  if (typeof value === "string" && (DECISIONS as readonly string[]).includes(value)) return value as Decision;
  throw new ProtocolError("unknown decision");
}

function confidence(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new ProtocolError("confidence must be a finite number between 0 and 1");
  }
  return value;
}

function timestamp(value: unknown): string {
  const text = string(value, "created_at");
  if (Number.isNaN(Date.parse(text))) throw new ProtocolError("created_at must be a date");
  return text;
}

function requestIdOf(data: Json): string {
  const requestId = string(data.request_id, "request_id");
  if (requestId.length === 0) throw new ProtocolError("request_id must not be empty");
  return requestId;
}

export function decodeEvent(value: unknown): AccessEvent {
  const data = record(value, "event");
  const requestId = requestIdOf(data);
  return {
    id: `demo:${requestId}`,
    source: "demo",
    requestId,
    plate: string(data.plate, "plate"),
    confidence: confidence(data.confidence),
    decision: decision(data.decision),
    reason: string(data.reason, "reason"),
    barrierAction: barrierAction(data.barrier_action),
    createdAt: timestamp(data.created_at),
  };
}

/**
 * ESP32 kamera gözlemi. Sunucu motor hareketi dayatmaz; kolu kart hareket
 * ettirir ve ayrı olayla bildirir. Bu yüzden satırın kendi hareketi yoktur.
 */
export function decodeDeviceObservation(value: unknown): AccessEvent {
  const data = record(value, "device observation");
  const requestId = requestIdOf(data);
  const deviceId = string(data.device_id, "device_id");
  const sessionId = string(data.session_id, "session_id");
  return {
    id: `camera:${deviceId}:${sessionId}:${requestId}`,
    source: "camera",
    requestId,
    plate: string(data.plate, "plate"),
    confidence: confidence(data.confidence),
    decision: decision(data.decision),
    reason: string(data.reason, "reason"),
    barrierAction: "none",
    createdAt: timestamp(data.created_at),
  };
}

/** İki listeyi zamana göre (en yeni önce) birleştirir ve son MAX_EVENTS kaydı tutar. */
function mergeEvents(demo: AccessEvent[], camera: AccessEvent[]): AccessEvent[] {
  if (camera.length === 0) return demo.slice(0, MAX_EVENTS);
  return [...demo, ...camera]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_EVENTS);
}

/** Alan yoksa veya null ise cihazdan hiç haber yok sayılır. */
function decodeDeviceContact(value: unknown): DeviceContact | null {
  if (value === undefined || value === null) return null;
  const data = record(value, "device_last_seen");
  return { deviceId: string(data.device_id, "device_id"), at: timestamp(data.at) };
}

export function decodeState(value: unknown): StateSnapshot {
  const data = record(value, "state");
  if (!Array.isArray(data.allowed_plates)) throw new ProtocolError("allowed_plates must be an array");
  if (!Array.isArray(data.events)) throw new ProtocolError("events must be an array");
  // Eski backend sürümlerinde alan yoktur; yalnızca varsa dizi olmalıdır.
  const observations = data.device_observations ?? [];
  if (!Array.isArray(observations)) throw new ProtocolError("device_observations must be an array");
  return {
    mode: string(data.mode, "mode"),
    realOcr: optionalBoolean(data.real_ocr),
    physicalHardware: optionalBoolean(data.physical_hardware),
    barrier: barrierState(data.barrier),
    allowedPlates: data.allowed_plates.map((plate, i) => string(plate, `allowed_plates[${i}]`)),
    events: mergeEvents(data.events.map(decodeEvent), observations.map(decodeDeviceObservation)),
    deviceLastSeen: decodeDeviceContact(data.device_last_seen),
    systemEnabled: optionalBoolean(data.system_enabled) ?? true,
  };
}

export function decodeHealth(value: unknown): Health {
  const data = record(value, "health");
  return {
    status: string(data.status, "status"),
    version: string(data.version, "version"),
    mode: string(data.mode, "mode"),
  };
}

export function decodeScanResult(value: unknown): ScanResult {
  const data = record(value, "scan result");
  if (typeof data.duplicate !== "boolean") throw new ProtocolError("duplicate must be a boolean");
  return { ...decodeEvent(data), duplicate: data.duplicate, barrier: barrierState(data.barrier) };
}

export function decodeClearResult(value: unknown): ClearResult {
  const data = record(value, "clear result");
  return { barrier: barrierState(data.barrier), barrierAction: barrierAction(data.barrier_action) };
}

export function decodePlateChange(value: unknown): PlateChangeResult {
  const data = record(value, "plate result");
  if (typeof data.added !== "boolean") throw new ProtocolError("added must be a boolean");
  return { plate: string(data.plate, "plate"), added: data.added };
}

export function decodeSystemResult(value: unknown): SystemResult {
  const data = record(value, "system result");
  if (typeof data.system_enabled !== "boolean") throw new ProtocolError("system_enabled must be a boolean");
  return { systemEnabled: data.system_enabled };
}
