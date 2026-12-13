import { vi } from "vitest";

/**
 * Testler için bellek içi sahte demo API'si. Yalnızca arayüzün sunucu
 * yanıtlarını nasıl işlediğini sınar; backend iş kurallarının kanıtı değildir.
 */
export interface FakeEvent {
  request_id: string;
  plate: string;
  confidence: number;
  decision: string;
  reason: string;
  duplicate: boolean;
  barrier: string;
  barrier_action: string;
  mode: string;
  created_at: string;
}

export interface FakeBackend {
  barrier: "closed" | "open_waiting_clear";
  allowed: string[];
  events: FakeEvent[];
  /** /api/state içindeki ESP32 kamera gözlemleri (backend biçiminde). */
  deviceObservations: Record<string, unknown>[];
  /** /api/state device_last_seen değeri. */
  deviceLastSeen: { device_id: string; at: string } | null;
  /** /api/state system_enabled değeri (otomatik algılama). */
  systemEnabled: boolean;
  requests: { url: string; init?: RequestInit }[];
  /** true iken /api/state ağ hatası verir. */
  stateDown: boolean;
  fetch: ReturnType<typeof vi.fn>;
}

const PLATE = /^(?:0[1-9]|[1-7][0-9]|8[01])[A-Z]{1,3}[0-9]{2,5}$/;
const normalize = (text: string) => text.toUpperCase().replace(/\s+/g, "");

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export function createFakeBackend(initial?: Partial<Pick<FakeBackend, "barrier" | "allowed" | "events" | "deviceObservations" | "deviceLastSeen">>): FakeBackend {
  const backend = {
    barrier: initial?.barrier ?? "closed",
    allowed: initial?.allowed ?? ["06TST02", "34DMO01"],
    events: initial?.events ?? [],
    deviceObservations: initial?.deviceObservations ?? [],
    deviceLastSeen: initial?.deviceLastSeen ?? null,
    systemEnabled: true,
    requests: [],
    stateDown: false,
  } as unknown as FakeBackend;
  const payloads = new Map<string, string>();

  backend.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    backend.requests.push({ url, init });
    const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};

    if (url === "/api/health") return json(200, { status: "ok", version: "0.2.0", mode: "device_and_simulation" });
    if (url === "/api/state") {
      if (backend.stateDown) throw new TypeError("network");
      return json(200, {
        mode: "simulation", real_ocr: false, physical_hardware: false,
        barrier: backend.barrier, allowed_plates: [...backend.allowed].sort(), events: [...backend.events], actions: [],
        device_observations: [...backend.deviceObservations],
        device_last_seen: backend.deviceLastSeen,
        system_enabled: backend.systemEnabled,
      });
    }
    if (url === "/api/demo/scan") {
      const id = String(body.request_id);
      const plate = normalize(String(body.plate));
      const payload = JSON.stringify([plate, body.confidence, body.fault]);
      const previous = backend.events.find((e) => e.request_id === id);
      if (previous) {
        if (payloads.get(id) !== payload) return json(409, { detail: "request_id already used for a different observation" });
        return json(200, { ...previous, duplicate: true, barrier_action: "none", barrier: backend.barrier });
      }
      let decision = "deny";
      let reason = "not_in_allowlist";
      if (body.fault !== "none") { decision = "error"; reason = String(body.fault); }
      else if (!PLATE.test(plate)) { decision = "unreadable"; reason = "invalid_plate_format"; }
      else if (Number(body.confidence) < 0.85) { decision = "unreadable"; reason = "low_confidence"; }
      else if (backend.allowed.includes(plate)) { decision = "allow"; reason = "exact_match"; }
      let action = "none";
      if (decision === "allow" && backend.barrier === "closed") { backend.barrier = "open_waiting_clear"; action = "open"; }
      const event: FakeEvent = {
        request_id: id, plate, confidence: Number(body.confidence), decision, reason, duplicate: false,
        barrier: backend.barrier, barrier_action: action, mode: "simulation", created_at: new Date().toISOString(),
      };
      payloads.set(id, payload);
      backend.events.unshift(event);
      return json(200, event);
    }
    if (url === "/api/system") {
      if (typeof body.enabled !== "boolean") return json(400, { detail: "enabled must be a boolean" });
      backend.systemEnabled = body.enabled;
      return json(200, { system_enabled: backend.systemEnabled });
    }
    if (url === "/api/demo/clear") {
      const action = backend.barrier === "open_waiting_clear" ? "close" : "none";
      backend.barrier = "closed";
      return json(200, { barrier: "closed", barrier_action: action, mode: "simulation" });
    }
    if (url === "/api/plates/add" || url === "/api/plates/remove") {
      const plate = normalize(String(body.plate));
      if (!PLATE.test(plate)) return json(400, { detail: "unsupported plate format" });
      const add = url.endsWith("add");
      if (add && !backend.allowed.includes(plate)) backend.allowed.push(plate);
      if (!add) backend.allowed = backend.allowed.filter((p) => p !== plate);
      return json(200, { plate, added: add });
    }
    return json(404, { detail: "Not Found" });
  });
  return backend;
}

export function makeEvent(overrides: Partial<FakeEvent> = {}): FakeEvent {
  return {
    request_id: "demo-001", plate: "34DMO01", confidence: 0.96, decision: "allow", reason: "exact_match",
    duplicate: false, barrier: "open_waiting_clear", barrier_action: "open", mode: "simulation",
    created_at: "2026-11-24T10:00:00.000+00:00", ...overrides,
  };
}
