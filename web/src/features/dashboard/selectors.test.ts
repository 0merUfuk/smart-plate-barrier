import { expect, test } from "vitest";
import { decodeEvent } from "../../lib/api/decode";
import { makeEvent } from "../../test/fake-backend";
import { decisionCounts, filterEvents, newRequestId } from "./selectors";

const events = [
  makeEvent({ request_id: "a", plate: "34DMO01", decision: "allow" }),
  makeEvent({ request_id: "b", plate: "35ABC999", decision: "deny", reason: "not_in_allowlist" }),
  makeEvent({ request_id: "c", plate: "34DMO01", decision: "unreadable", reason: "low_confidence" }),
].map(decodeEvent);

test("decision counts cover the loaded window exactly", () => {
  const counts = decisionCounts(events);
  expect(counts).toEqual({ allow: 1, deny: 1, unreadable: 1, error: 0 });
  expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(events.length);
});

test("local filter matches plate text ignoring case and spaces", () => {
  expect(filterEvents(events, "34 dmo", "all").map((e) => e.requestId)).toEqual(["a", "c"]);
  expect(filterEvents(events, "", "deny").map((e) => e.requestId)).toEqual(["b"]);
  expect(filterEvents(events, "999", "allow")).toEqual([]);
});

test("request ids satisfy the backend format", () => {
  const id = newRequestId();
  expect(id).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  expect(newRequestId()).not.toBe(id);
});
