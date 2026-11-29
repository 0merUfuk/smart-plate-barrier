import { describe, expect, test } from "vitest";
import { ledState, nextBarrierPosition, toBarrierPosition, triggersRedLed } from "./barrier-state";

describe("hardware parity", () => {
  test("maps backend barrier states to model positions", () => {
    expect(toBarrierPosition("closed")).toBe("closed");
    expect(toBarrierPosition("open_waiting_clear")).toBe("open");
  });

  test("green LED follows the open barrier, red only flashes while closed", () => {
    expect(ledState("open", false)).toEqual({ green: true, red: false });
    expect(ledState("open", true)).toEqual({ green: true, red: false });
    expect(ledState("closed", true)).toEqual({ green: false, red: true });
    expect(ledState("closed", false)).toEqual({ green: false, red: false });
    expect(ledState(null, false)).toEqual({ green: false, red: false });
  });

  test("deny, unreadable and error light the red LED; allow does not", () => {
    expect(triggersRedLed("allow")).toBe(false);
    expect(triggersRedLed("deny")).toBe(true);
    expect(triggersRedLed("unreadable")).toBe(true);
    expect(triggersRedLed("error")).toBe(true);
  });

  test("barrier transitions mirror backend/domain.py", () => {
    expect(nextBarrierPosition("closed", "grant")).toBe("open");
    expect(nextBarrierPosition("open", "grant")).toBe("open");
    expect(nextBarrierPosition("open", "no_grant")).toBe("open");
    expect(nextBarrierPosition("closed", "clear")).toBe("closed");
    expect(nextBarrierPosition("open", "clear")).toBe("closed");
  });
});
