/**
 * 3D dijital ikizin donanımla eşleşen davranış kuralları.
 *
 * Donanım referansı: firmware/esp32_cam/esp32_cam.ino
 * - Servo: 25 darbe x 20 ms ile hedef açıya gider (~500 ms), 0° kapalı, 90° açık.
 * - Yeşil LED: yalnızca bariyer açıkken yanar.
 * - Kırmızı LED: ret / okunamadı / hata kararında 3 sn yanar, sonra söner.
 * - Boşta (kapalı, yeni karar yok) her iki LED de sönüktür.
 * - Bariyer kuralları backend/domain.py ile aynıdır: yalnızca yeni izin açar,
 *   yalnızca alan boşluğu doğrulaması kapatır; ret veya hata hareket üretmez.
 */

import type { ApiBarrierState, Decision } from "./api/types";

export type BarrierPosition = "closed" | "open";

export interface LedState {
  green: boolean;
  red: boolean;
}

/** Firmware `setServoAngle`: 25 darbe x 20 ms. */
export const SERVO_TRAVEL_MS = 500;
/** Firmware ret/okunamadı dalındaki `delay(3000)`. */
export const RED_LED_FLASH_MS = 3000;

export function toBarrierPosition(state: ApiBarrierState): BarrierPosition {
  return state === "open_waiting_clear" ? "open" : "closed";
}

/** Fiziksel LED'lerin durumu (firmware ile aynı). */
export function ledState(barrier: BarrierPosition | null, redFlashActive: boolean): LedState {
  const green = barrier === "open";
  return { green, red: !green && redFlashActive };
}

/** Kırmızı LED'i yakan kararlar. */
export function triggersRedLed(decision: Decision): boolean {
  return decision !== "allow";
}

/** Yerel önizleme için backend/domain.py `barrier_transition` ile aynı kural. */
export function nextBarrierPosition(
  barrier: BarrierPosition,
  event: "grant" | "no_grant" | "clear",
): BarrierPosition {
  if (event === "grant" && barrier === "closed") return "open";
  if (event === "clear" && barrier === "open") return "closed";
  return barrier;
}
