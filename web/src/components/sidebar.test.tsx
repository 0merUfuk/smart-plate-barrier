import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import HomePage from "../app/page";
import { createFakeBackend } from "../test/fake-backend";

// JSDOM does not implement native modal lifecycle/focus containment.
// Only supply the missing dialog methods; native Escape and focus trapping
// are also verified in the real browser.
beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    };
  }
});

beforeEach(() => {
  vi.stubGlobal("fetch", createFakeBackend().fetch);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

test("every navigation and skip link has a unique, focusable real target", () => {
  const { container } = render(<HomePage />);
  for (const anchor of container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
    const targets = container.querySelectorAll(anchor.hash);
    expect(targets.length).toBe(1);
    expect(targets[0].getAttribute("tabindex")).toBe("-1");
  }
});

test("deep links and history changes update the active section", () => {
  window.history.replaceState(null, "", "/#izinli-plakalar");
  render(<HomePage />);
  const navigation = within(screen.getByRole("navigation", { name: "Ana gezinme" }));
  expect(navigation.getByRole("link", { name: "İzinli Plakalar" }).getAttribute("aria-current")).toBe("location");
  act(() => {
    window.history.replaceState(null, "", "/#erisim-denemeleri");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(navigation.getByRole("link", { name: "Erişim Denemeleri" }).getAttribute("aria-current")).toBe("location");
  expect(navigation.getByRole("link", { name: "İzinli Plakalar" }).hasAttribute("aria-current")).toBe(false);
});

test("sidebar links use native hash navigation", async () => {
  const user = userEvent.setup();
  render(<HomePage />);
  const nav = within(screen.getByRole("navigation", { name: "Ana gezinme" }));
  await user.click(nav.getByRole("link", { name: "Erişim Denemeleri" }));
  await waitFor(() => expect(window.location.hash).toBe("#erisim-denemeleri"));
  await waitFor(() => expect(nav.getByRole("link", { name: "Erişim Denemeleri" }).getAttribute("aria-current")).toBe("location"));
});

test("mobile menu opens, closes, and returns focus to its trigger", async () => {
  const user = userEvent.setup();
  render(<HomePage />);
  const trigger = screen.getByRole("button", { name: "Gezinme menüsünü aç" });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  await user.click(trigger);
  expect(screen.getByRole("dialog", { name: "Bölümler" }).hasAttribute("open")).toBe(true);
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  await user.click(screen.getByRole("button", { name: "Gezinme menüsünü kapat" }));
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
});

test("native dialog cancellation restores closed state and trigger focus", async () => {
  const user = userEvent.setup();
  render(<HomePage />);
  const trigger = screen.getByRole("button", { name: "Gezinme menüsünü aç" });
  await user.click(trigger);
  const dialog = screen.getByRole("dialog", { name: "Bölümler" }) as HTMLDialogElement;
  // Browser Escape emits cancel, then closes the dialog. Reproduce that
  // lifecycle here; keyboard Escape itself is a separate browser check.
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  act(() => dialog.close());
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(trigger);
});

test("selecting a mobile destination closes the menu and focuses its section", async () => {
  const user = userEvent.setup();
  render(<HomePage />);
  await user.click(screen.getByRole("button", { name: "Gezinme menüsünü aç" }));
  const dialog = screen.getByRole("dialog", { name: "Bölümler" });
  await user.click(within(dialog).getByRole("link", { name: "İzinli Plakalar" }));
  expect(dialog.hasAttribute("open")).toBe(false);
  expect(document.activeElement?.id).toBe("izinli-plakalar");
  await waitFor(() => expect(window.location.hash).toBe("#izinli-plakalar"));
});

test("Tab and Shift+Tab stay within the open mobile menu", async () => {
  const user = userEvent.setup();
  render(<HomePage />);
  await user.click(screen.getByRole("button", { name: "Gezinme menüsünü aç" }));
  const dialog = screen.getByRole("dialog", { name: "Bölümler" });
  const close = within(dialog).getByRole("button", { name: "Gezinme menüsünü kapat" });
  const last = within(dialog).getByRole("link", { name: "3D Simülasyon" });
  close.focus();
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(last);
  await user.tab();
  expect(document.activeElement).toBe(close);
});
