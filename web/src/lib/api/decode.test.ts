import { describe, expect, test } from "vitest";
import { makeEvent } from "../../test/fake-backend";
import { decodeClearResult, decodeHealth, decodePlateChange, decodeScanResult, decodeState, decodeSystemResult, ProtocolError } from "./decode";

const state = {
  mode: "simulation", real_ocr: false, physical_hardware: false, barrier: "closed",
  allowed_plates: ["06TST02", "34DMO01"], events: [makeEvent()], actions: [],
};

describe("decodeState", () => {
  test("maps the backend snapshot to client types", () => {
    const snapshot = decodeState(state);
    expect(snapshot.barrier).toBe("closed");
    expect(snapshot.allowedPlates).toEqual(["06TST02", "34DMO01"]);
    expect(snapshot.physicalHardware).toBe(false);
    expect(snapshot.events[0]).toEqual({
      id: "demo:demo-001", source: "demo", requestId: "demo-001", plate: "34DMO01", confidence: 0.96, decision: "allow",
      reason: "exact_match", barrierAction: "open", createdAt: "2026-11-24T10:00:00.000+00:00",
    });
  });

  test("rejects unknown or malformed values instead of guessing", () => {
    expect(() => decodeState(null)).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, barrier: "open" })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, events: undefined })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, allowed_plates: [1] })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, events: [makeEvent({ decision: "maybe" })] })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, events: [makeEvent({ confidence: 1.5 })] })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, events: [makeEvent({ created_at: "x" })] })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, events: [makeEvent({ barrier_action: "jump" })] })).toThrow(ProtocolError);
  });

  test("tolerates missing optional flags and extra fields", () => {
    const { real_ocr: _r, physical_hardware: _p, ...rest } = state;
    void _r; void _p;
    const snapshot = decodeState({ ...rest, extra: 1 });
    expect(snapshot.realOcr).toBeNull();
    expect(snapshot.physicalHardware).toBeNull();
  });
});

function cameraRow(overrides: Record<string, unknown> = {}) {
  return {
    device_id: "esp32-barrier-01", session_id: "boot-1", request_id: "req-1", plate: "06TST02",
    confidence: 0.91, decision: "deny", reason: "not_in_allowlist", created_at: "2026-11-24T10:05:00.000+00:00",
    ...overrides,
  };
}

describe("camera observations", () => {
  test("merge with demo events newest first and carry their source", () => {
    const snapshot = decodeState({
      ...state,
      events: [makeEvent({ request_id: "demo-002", created_at: "2026-11-24T10:10:00.000+00:00" }), makeEvent()],
      device_observations: [cameraRow()],
    });
    expect(snapshot.events.map((e) => e.id)).toEqual(["demo:demo-002", "camera:esp32-barrier-01:boot-1:req-1", "demo:demo-001"]);
    expect(snapshot.events[1]).toMatchObject({ source: "camera", plate: "06TST02", decision: "deny", barrierAction: "none" });
  });

  test("keep the same request id from different sources apart", () => {
    const snapshot = decodeState({ ...state, device_observations: [cameraRow({ request_id: "demo-001" })] });
    expect(new Set(snapshot.events.map((e) => e.id)).size).toBe(2);
  });

  test("keep only the latest 50 records in total", () => {
    const demo = Array.from({ length: 50 }, (_, i) =>
      makeEvent({ request_id: `d-${i}`, created_at: new Date(Date.UTC(2026, 10, 24, 9, 0, 50 - i)).toISOString() }));
    const camera = Array.from({ length: 50 }, (_, i) =>
      cameraRow({ request_id: `c-${i}`, created_at: new Date(Date.UTC(2026, 10, 24, 10, 0, 50 - i)).toISOString() }));
    const snapshot = decodeState({ ...state, events: demo, device_observations: camera });
    expect(snapshot.events).toHaveLength(50);
    expect(snapshot.events.every((e) => e.source === "camera")).toBe(true);
  });

  test("accept an older backend without the field and reject malformed rows", () => {
    expect(decodeState(state).events).toHaveLength(1);
    expect(() => decodeState({ ...state, device_observations: {} })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, device_observations: [cameraRow({ decision: "maybe" })] })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, device_observations: [cameraRow({ device_id: undefined })] })).toThrow(ProtocolError);
  });
});

describe("device contact", () => {
  test("is null when the field is missing or null", () => {
    expect(decodeState(state).deviceLastSeen).toBeNull();
    expect(decodeState({ ...state, device_last_seen: null }).deviceLastSeen).toBeNull();
  });

  test("maps a valid contact and rejects malformed ones", () => {
    expect(decodeState({ ...state, device_last_seen: { device_id: "esp32-barrier-01", at: "2026-11-24T10:05:00.000+00:00" } })
      .deviceLastSeen).toEqual({ deviceId: "esp32-barrier-01", at: "2026-11-24T10:05:00.000+00:00" });
    expect(() => decodeState({ ...state, device_last_seen: "yes" })).toThrow(ProtocolError);
    expect(() => decodeState({ ...state, device_last_seen: { device_id: "x", at: "dün" } })).toThrow(ProtocolError);
  });
});

describe("mutation results", () => {
  test("decodes scan, clear, plate and health responses", () => {
    expect(decodeScanResult(makeEvent({ duplicate: true })).duplicate).toBe(true);
    expect(() => decodeScanResult({ ...makeEvent(), duplicate: "no" })).toThrow(ProtocolError);
    expect(decodeClearResult({ barrier: "closed", barrier_action: "close", mode: "simulation" }))
      .toEqual({ barrier: "closed", barrierAction: "close" });
    expect(decodePlateChange({ plate: "34ABC123", added: true })).toEqual({ plate: "34ABC123", added: true });
    expect(decodeHealth({ status: "ok", version: "0.2.0", mode: "device_and_simulation" }).version).toBe("0.2.0");
  });
});

describe("system_enabled", () => {
  test("defaults to true for older backends and rejects malformed toggle results", () => {
    expect(decodeState(state).systemEnabled).toBe(true);
    expect(decodeState({ ...state, system_enabled: false }).systemEnabled).toBe(false);
    expect(decodeSystemResult({ system_enabled: false })).toEqual({ systemEnabled: false });
    expect(() => decodeSystemResult({ system_enabled: "no" })).toThrow(ProtocolError);
  });
});
