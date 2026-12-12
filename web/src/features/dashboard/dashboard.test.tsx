import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createFakeBackend, makeEvent, type FakeBackend } from "../../test/fake-backend";
import { Dashboard } from "./dashboard";

let backend: FakeBackend;

beforeEach(() => {
  backend = createFakeBackend();
  vi.stubGlobal("fetch", backend.fetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const region = (name: string) => within(screen.getByRole("region", { name }));
const barrierText = () => screen.getByTestId("barrier-status").textContent;

async function renderLoaded() {
  const user = userEvent.setup();
  render(<Dashboard />);
  await waitFor(() => expect(screen.queryByTestId("barrier-status")).not.toBeNull());
  return user;
}

test("shows loading first, then backend data without inventing values", async () => {
  render(<Dashboard />);
  expect(region("Sanal bariyer").getByText(/Durum alınıyor/)).toBeTruthy();
  expect(screen.queryByTestId("metric-attempts")).toBeNull();

  await waitFor(() => expect(barrierText()).toBe("Kapalı"));
  expect(screen.getByTestId("metric-attempts").textContent).toBe("0");
  expect(screen.getByTestId("metric-plates").textContent).toBe("2");
  expect(region("Erişim Denemeleri").getByText("Henüz erişim denemesi yok.")).toBeTruthy();
  expect(region("İzinli Plakalar").getByText("34DMO01")).toBeTruthy();
});

test("a synthetic allow opens the virtual barrier and every card agrees", async () => {
  const user = await renderLoaded();
  await user.click(screen.getByRole("button", { name: /Sentetik gözlem oluştur/ }));
  const dialog = within(screen.getByRole("dialog", { name: "Sentetik gözlem" }));
  await user.type(dialog.getByLabelText("Sentetik plaka metni"), "34 DMO 01");
  await user.click(dialog.getByRole("button", { name: "Gözlemi gönder" }));

  await waitFor(() => expect(barrierText()).toBe("Açık — alan boşluğu bekleniyor"));
  expect(region("Simülasyon").getByRole("status").textContent).toContain("İzin verildi");
  expect(screen.getByTestId("metric-allow").textContent).toBe("1 / 1");
  expect(screen.getByTestId("count-allow").textContent).toBe("1 / 1");
  expect(screen.getByTestId("hud-barrier").textContent).toContain("AÇIK");
});

test("replaying the same observation reuses its request_id and creates no new record", async () => {
  const user = await renderLoaded();
  await user.click(screen.getByRole("button", { name: /Sentetik gözlem oluştur/ }));
  const dialog = within(screen.getByRole("dialog", { name: "Sentetik gözlem" }));
  await user.type(dialog.getByLabelText("Sentetik plaka metni"), "35 ABC 999");
  await user.click(dialog.getByRole("button", { name: "Gözlemi gönder" }));
  await waitFor(() => expect(screen.getByTestId("metric-attempts").textContent).toBe("1"));

  await user.click(screen.getByRole("button", { name: "Aynı gözlemi tekrarla" }));
  await waitFor(() => expect(region("Simülasyon").getByRole("status").textContent).toContain("Tekrar istek"));
  expect(screen.getByTestId("metric-attempts").textContent).toBe("1");

  const scans = backend.requests.filter((r) => r.url === "/api/demo/scan").map((r) => JSON.parse(String(r.init?.body)));
  expect(scans).toHaveLength(2);
  expect(scans[1]).toEqual(scans[0]);
});

test("area clear is only available while open and requires confirmation", async () => {
  backend.barrier = "open_waiting_clear";
  const user = await renderLoaded();
  const clearButton = region("Simülasyon").getByRole("button", { name: "Alanı boş doğrula" }) as HTMLButtonElement;
  expect(clearButton.disabled).toBe(false);

  await user.click(clearButton);
  const dialog = within(screen.getByRole("dialog", { name: "Alan boşluğunu doğrula" }));
  await user.click(dialog.getByRole("button", { name: "İptal" }));
  expect(backend.requests.some((r) => r.url === "/api/demo/clear")).toBe(false);

  await user.click(clearButton);
  await user.click(within(screen.getByRole("dialog", { name: "Alan boşluğunu doğrula" })).getByRole("button", { name: "Alanı boş doğrula" }));
  await waitFor(() => expect(barrierText()).toBe("Kapalı"));
  expect(clearButton.disabled).toBe(true);
});

test("adding and removing allowed plates refreshes the list; invalid input is kept", async () => {
  const user = await renderLoaded();
  const plates = region("İzinli Plakalar");

  await user.type(plates.getByLabelText("Sentetik plaka ekle"), "XYZ");
  await user.click(plates.getByRole("button", { name: "Ekle" }));
  await waitFor(() => expect(plates.getByText(/Desteklenmeyen plaka biçimi/)).toBeTruthy());
  expect((plates.getByLabelText("Sentetik plaka ekle") as HTMLInputElement).value).toBe("XYZ");

  await user.clear(plates.getByLabelText("Sentetik plaka ekle"));
  await user.type(plates.getByLabelText("Sentetik plaka ekle"), "35 ABC 123");
  await user.click(plates.getByRole("button", { name: "Ekle" }));
  await waitFor(() => expect(plates.getByText("35ABC123")).toBeTruthy());

  await user.click(plates.getByRole("button", { name: "35ABC123 plakasını sil" }));
  const dialog = within(screen.getByRole("dialog", { name: "Plakayı sil" }));
  await user.click(dialog.getByRole("button", { name: "Sil" }));
  await waitFor(() => expect(plates.queryByText("35ABC123")).toBeNull());
});

test("a failed refresh keeps the last data marked as stale and locks mutations", async () => {
  backend.events = [makeEvent()];
  const user = await renderLoaded();
  backend.stateDown = true;
  await user.click(screen.getByRole("button", { name: "Yenile" }));

  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Eski veri"));
  expect(barrierText()).toBe("Kapalı");
  expect((screen.getByRole("button", { name: /Sentetik gözlem oluştur/ }) as HTMLButtonElement).disabled).toBe(true);
  expect((region("İzinli Plakalar").getByRole("button", { name: "Ekle" }) as HTMLButtonElement).disabled).toBe(true);

  backend.stateDown = false;
  await user.click(screen.getByRole("button", { name: "Yeniden dene" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

test("records table filters only the loaded events", async () => {
  backend.events = [
    makeEvent({ request_id: "a", plate: "34DMO01" }),
    makeEvent({ request_id: "b", plate: "35ABC999", decision: "deny", reason: "not_in_allowlist", barrier_action: "none" }),
  ];
  const user = await renderLoaded();
  const records = region("Erişim Denemeleri");
  await user.type(records.getByLabelText("Yüklü kayıtlarda plaka ara"), "35");
  expect(records.getByText(/1 \/ 2 yüklü kayıt eşleşiyor/)).toBeTruthy();
  await user.type(records.getByLabelText("Yüklü kayıtlarda plaka ara"), "XX");
  expect(records.getByText("Filtreye uygun kayıt yok.")).toBeTruthy();
  await user.click(records.getByRole("button", { name: "Filtreyi temizle" }));
  expect(records.getByText(/2 \/ 2 yüklü kayıt eşleşiyor/)).toBeTruthy();
  expect(screen.getByTestId("metric-attempts").textContent).toBe("2");
});

test("shows camera readings next to synthetic attempts with their source", async () => {
  backend = createFakeBackend({
    events: [makeEvent({ request_id: "demo-1", created_at: "2026-11-24T10:00:00.000+00:00" })],
    deviceObservations: [{
      device_id: "esp32-barrier-01", session_id: "boot-1", request_id: "req-1", plate: "06TST02",
      confidence: 0.93, decision: "deny", reason: "not_in_allowlist", created_at: "2026-11-24T10:05:00.000+00:00",
    }],
  });
  vi.stubGlobal("fetch", backend.fetch);
  await renderLoaded();

  const table = region("Erişim Denemeleri");
  const rows = table.getAllByRole("row").slice(1);
  expect(rows).toHaveLength(2);
  expect(within(rows[0]).getByText("Kamera")).toBeTruthy();
  expect(within(rows[0]).getByText("06TST02")).toBeTruthy();
  expect(within(rows[1]).getByText("Deneme")).toBeTruthy();
  expect(screen.getByTestId("metric-attempts").textContent).toBe("2");

  const recent = region("Son gözlem");
  expect(recent.getByText("Kamera")).toBeTruthy();
  expect(recent.getByText("06TST02")).toBeTruthy();
});

test("reports camera contact instead of a fixed 'not connected' text", async () => {
  await renderLoaded();
  expect(screen.getByTestId("camera-contact").textContent).toBe("Kameradan henüz haber yok");
  expect(screen.getByRole("banner").textContent).toContain("Kameradan henüz haber yok.");
  expect(screen.queryByText(/Fiziksel bariyer bağlı değil/)).toBeNull();
  cleanup();

  backend = createFakeBackend({ deviceLastSeen: { device_id: "esp32-barrier-01", at: new Date(Date.now() - 20_000).toISOString() } });
  vi.stubGlobal("fetch", backend.fetch);
  await renderLoaded();
  expect(screen.getByTestId("camera-contact").textContent).toMatch(/^Kameradan son haber: \d+ sn önce$/);
  expect(screen.getByRole("banner").textContent).toContain("Simülasyon + kamera");
});

test("system toggle turns automatic detection off and on through the backend", async () => {
  const user = await renderLoaded();
  expect(screen.getByTestId("system-enabled").textContent).toBe("Açık");
  await user.click(screen.getByRole("button", { name: "Sistemi kapat" }));
  await waitFor(() => expect(screen.getByTestId("system-enabled").textContent).toBe("Kapalı"));
  expect(backend.systemEnabled).toBe(false);
  await user.click(screen.getByRole("button", { name: "Sistemi aç" }));
  await waitFor(() => expect(screen.getByTestId("system-enabled").textContent).toBe("Açık"));
  const calls = backend.requests.filter((r) => r.url === "/api/system").map((r) => JSON.parse(String(r.init?.body)));
  expect(calls).toEqual([{ enabled: false }, { enabled: true }]);
});
