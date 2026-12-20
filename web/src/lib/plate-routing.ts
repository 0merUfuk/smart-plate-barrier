export type PlateType = "TR" | "NON_TR";
export type Classification = PlateType | "UNKNOWN";

export interface RoutingObservation {
  request_id: string;
  key: string;
  plate: string;
  decision: string;
  classification: Classification;
}

export interface RoutingSnapshot {
  routing_mode: string;
  tr_allowed_plates: string[];
  non_tr_allowed_plates: string[];
  observations: RoutingObservation[];
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item: unknown) => typeof item === "string");
}

export function decodeRouting(value: unknown): RoutingSnapshot {
  if (!record(value) || typeof value.routing_mode !== "string" ||
      !strings(value.tr_allowed_plates) || !strings(value.non_tr_allowed_plates) ||
      !Array.isArray(value.observations)) throw new Error("Geçersiz API yanıtı");
  const observations = value.observations.map((item: unknown): RoutingObservation => {
    if (!record(item) || typeof item.request_id !== "string" ||
        typeof item.plate !== "string" || typeof item.decision !== "string") {
      throw new Error("Geçersiz gözlem");
    }
    const kind = record(item.plate_classification) ? item.plate_classification.plate_type : "UNKNOWN";
    const classification = kind === "TR" || kind === "NON_TR" ? kind : "UNKNOWN";
    return { request_id: item.request_id,
      key: JSON.stringify([item.device_id, item.session_id, item.request_id]),
      plate: item.plate, decision: item.decision, classification };
  });
  return { routing_mode: value.routing_mode, tr_allowed_plates: value.tr_allowed_plates,
    non_tr_allowed_plates: value.non_tr_allowed_plates, observations };
}
