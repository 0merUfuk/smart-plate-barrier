import { afterEach, describe, expect, test, vi } from "vitest";
import { createFakeBackend } from "../../test/fake-backend";
import { getState, postAddPlate, postScan } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  test("uses same-origin relative paths and never sends device credentials", async () => {
    const backend = createFakeBackend();
    vi.stubGlobal("fetch", backend.fetch);
    await getState();
    await postScan({ request_id: "web-1", plate: "34 DMO 01", confidence: 0.96, fault: "none" });
    for (const { url, init } of backend.requests) {
      expect(url.startsWith("/api/")).toBe(true);
      expect(url).not.toContain("/api/device");
      const headers = new Headers(init?.headers);
      expect(headers.has("Authorization")).toBe(false);
      expect(headers.has("X-Device-Token")).toBe(false);
    }
  });

  test("translates FastAPI error details into readable messages", async () => {
    const backend = createFakeBackend();
    vi.stubGlobal("fetch", backend.fetch);
    const result = await postAddPlate("XYZ");
    expect(result).toMatchObject({ ok: false, kind: "http", status: 400 });
    if (!result.ok) expect(result.message).toContain("Desteklenmeyen plaka biçimi");
  });

  test("reports a 409 conflict for the same request_id with different data", async () => {
    const backend = createFakeBackend();
    vi.stubGlobal("fetch", backend.fetch);
    await postScan({ request_id: "web-1", plate: "34DMO01", confidence: 0.96, fault: "none" });
    const conflict = await postScan({ request_id: "web-1", plate: "06TST02", confidence: 0.96, fault: "none" });
    expect(conflict).toMatchObject({ ok: false, kind: "http", status: 409 });
  });

  test("separates network failures from protocol mismatches", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("offline"); }));
    expect(await getState()).toMatchObject({ ok: false, kind: "network" });

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ barrier: "?" }), { status: 200 })));
    expect(await getState()).toMatchObject({ ok: false, kind: "protocol" });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 502 })));
    expect(await getState()).toMatchObject({ ok: false, kind: "http", status: 502 });
  });
});
