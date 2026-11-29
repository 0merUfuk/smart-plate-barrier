import { afterEach, expect, test } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { decodeState } from "../lib/api/decode";
import { makeEvent } from "../test/fake-backend";
import { Barrier3DModel } from "./barrier-3d-model";

const text = (id: string) => screen.getByTestId(id).textContent ?? "";

function snapshot(barrier: "closed" | "open_waiting_clear", events = [makeEvent()]) {
  return decodeState({ mode: "simulation", barrier, allowed_plates: ["34DMO01"], events });
}

afterEach(cleanup);

test("reflects the shared dashboard snapshot", () => {
  render(<Barrier3DModel snapshot={snapshot("open_waiting_clear")} connection="live" />);
  expect(text("hud-connection")).toContain("FastAPI bağlı");
  expect(text("hud-barrier")).toContain("AÇIK");
  expect(text("hud-plate")).toContain("34DMO01");
  expect(text("hud-decision")).toContain("İZİN VERİLDİ");
});

test("follows snapshot updates", () => {
  const { rerender } = render(<Barrier3DModel snapshot={snapshot("open_waiting_clear")} connection="live" />);
  rerender(<Barrier3DModel snapshot={snapshot("closed", [makeEvent({ request_id: "x", decision: "deny", reason: "not_in_allowlist", barrier_action: "none" })])} connection="live" />);
  expect(text("hud-barrier")).toContain("KAPALI");
  expect(text("hud-decision")).toContain("ERİŞİM REDDİ");
});

test("reports an unknown state before any successful read", () => {
  render(<Barrier3DModel snapshot={null} connection="offline" />);
  expect(text("hud-connection")).toContain("API'ye ulaşılamıyor");
  expect(text("hud-barrier")).toContain("Bilinmiyor");
  expect(text("hud-plate")).toContain("Kayıt yok");
});

test("a preview deny never closes an open barrier; only area clear does", async () => {
  const user = userEvent.setup();
  render(<Barrier3DModel snapshot={snapshot("closed", [])} connection="live" />);
  expect(text("hud-barrier")).toContain("KAPALI");

  await user.click(screen.getByRole("button", { name: /İzin Verildi/ }));
  expect(text("hud-barrier")).toContain("AÇIK");
  expect(text("hud-connection")).toContain("Yerel önizleme");

  await user.click(screen.getByRole("button", { name: /Erişim Reddi/ }));
  expect(text("hud-decision")).toContain("ERİŞİM REDDİ");
  expect(text("hud-barrier")).toContain("AÇIK");

  await user.click(screen.getByRole("button", { name: /Alan Boşaldı/ }));
  expect(text("hud-barrier")).toContain("KAPALI");

  await user.click(screen.getByRole("button", { name: /Canlı API/ }));
  expect(text("hud-connection")).not.toContain("Yerel önizleme");
});
