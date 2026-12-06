import type { Decision } from "../../lib/api/types";
import { DECISION_LABELS } from "./labels";

/** Karar etiketi: renk tek bilgi taşıyıcısı değildir, metin her zaman görünür. */
export function DecisionBadge({ decision }: { decision: Decision }) {
  return <span className={`decision-badge decision-${decision}`}>{DECISION_LABELS[decision]}</span>;
}
