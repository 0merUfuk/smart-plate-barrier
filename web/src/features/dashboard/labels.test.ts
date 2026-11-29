import { expect, test } from "vitest";
import { cameraContactText, formatAgo } from "./labels";

const now = new Date("2026-11-29T12:00:00.000Z");
const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000).toISOString();

test("relative time uses short Turkish units", () => {
  expect(formatAgo(ago(2), now)).toBe("az önce");
  expect(formatAgo(ago(-30), now)).toBe("az önce");
  expect(formatAgo(ago(42), now)).toBe("42 sn önce");
  expect(formatAgo(ago(5 * 60 + 10), now)).toBe("5 dk önce");
  expect(formatAgo(ago(3 * 3600), now)).toBe("3 sa önce");
});

test("camera text never claims a live connection", () => {
  expect(cameraContactText(null, now)).toBe("Kameradan henüz haber yok");
  expect(cameraContactText({ deviceId: "esp32-barrier-01", at: ago(90) }, now)).toBe("Kameradan son haber: 1 dk önce");
  expect(cameraContactText({ deviceId: "esp32-barrier-01", at: ago(90) }, now)).not.toMatch(/bağlı/);
});
