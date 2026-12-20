import { expect, test } from "vitest";
import { decodeRouting } from "./plate-routing";

test("validates routing snapshots and defaults absent classifications to UNKNOWN", () => {
  const result = decodeRouting({ routing_mode: "shadow", tr_allowed_plates: ["34ABC123"],
    non_tr_allowed_plates: [], observations: [{ device_id: "d", session_id: "s",
      request_id: "r", plate: "34ABC123", decision: "allow" }] });
  expect(result.observations[0].classification).toBe("UNKNOWN");
});

test("rejects invalid responses", () => {
  expect(() => decodeRouting({ routing_mode: "shadow" })).toThrow();
  expect(() => decodeRouting({ routing_mode: "shadow", tr_allowed_plates: [],
    non_tr_allowed_plates: [], observations: [null] })).toThrow();
});
