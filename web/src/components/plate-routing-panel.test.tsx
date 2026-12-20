import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PlateRoutingPanel } from "./plate-routing-panel";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

test("shows classifications and submits a typed foreign plate", async () => {
  const snapshot = {
    routing_mode: "shadow", tr_allowed_plates: ["34ABC123"], non_tr_allowed_plates: [],
    observations: [{ device_id: "d", session_id: "s", request_id: "r", plate: "AB123CD",
      decision: "deny", plate_classification: { plate_type: "NON_TR" } }],
  };
  const fetchMock = vi.fn(async (_url: string, options?: RequestInit) => ({
    ok: true, json: async () => snapshot, method: options?.method,
  }));
  vi.stubGlobal("fetch", fetchMock);
  render(<PlateRoutingPanel />);
  await screen.findByText("AB123CD · NON_TR · deny");
  fireEvent.change(screen.getByLabelText("Plaka", { exact: true }), { target: { value: "AB123CD" } });
  fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining("/api/plates/add"),
    expect.objectContaining({ method: "POST", body: JSON.stringify({ plate: "AB123CD", plate_type: "NON_TR" }) }),
  ));
});

test("reports unavailable API", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<PlateRoutingPanel />);
  await screen.findByText("Plaka sınıflandırma API’sine bağlanılamadı.");
});
