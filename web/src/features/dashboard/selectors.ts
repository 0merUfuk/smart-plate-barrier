import { DECISIONS, type AccessEvent, type Decision } from "../../lib/api/types";

/** Yüklenen olay penceresindeki dört kararın adedi; toplam events.length'e eşittir. */
export function decisionCounts(events: readonly AccessEvent[]): Record<Decision, number> {
  const counts = Object.fromEntries(DECISIONS.map((d) => [d, 0])) as Record<Decision, number>;
  for (const event of events) counts[event.decision] += 1;
  return counts;
}

export type DecisionFilter = Decision | "all";

/** Yalnızca eldeki olaylarda yerel plaka araması ve karar filtresi. */
export function filterEvents(events: readonly AccessEvent[], query: string, decision: DecisionFilter): AccessEvent[] {
  const needle = query.toUpperCase().replace(/\s+/g, "");
  return events.filter((event) =>
    (decision === "all" || event.decision === decision) &&
    (needle === "" || event.plate.toUpperCase().replace(/\s+/g, "").includes(needle)));
}

/** Tarayıcıda yeni, sunucu sözleşmesine uygun bir request_id üretir. */
export function newRequestId(): string {
  const random = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `web-${random}`.slice(0, 64);
}
