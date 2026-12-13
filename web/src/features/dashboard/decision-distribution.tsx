import { Icon } from "../../components/icon";
import { Card } from "../../components/ui/card";
import { LoadingBlock, UnavailableBlock } from "../../components/ui/feedback";
import { DECISIONS, type StateSnapshot } from "../../lib/api/types";
import { DECISION_LABELS } from "./labels";
import { decisionCounts } from "./selectors";
import type { ReadStatus } from "./use-dashboard";

interface Props {
  snapshot: StateSnapshot | null;
  readStatus: ReadStatus;
}

export function DecisionDistribution({ snapshot, readStatus }: Props) {
  const total = snapshot?.events.length ?? 0;
  const counts = snapshot ? decisionCounts(snapshot.events) : null;
  return (
    <Card titleId="distribution-title" className="distribution-card">
      <div className="card-heading">
        <h2 id="distribution-title">Karar dağılımı</h2>
        <span className="text-caption text-secondary">Yüklenen {total} kayıt</span>
      </div>
      {!snapshot || !counts ? (
        readStatus === "loading" ? <LoadingBlock /> : <UnavailableBlock>Karar verileri alınamadı.</UnavailableBlock>
      ) : total === 0 ? (
        <div className="distribution-placeholder">
          <span className="placeholder-icon"><Icon name="distribution" /></span>
          <p className="placeholder-title">Henüz erişim denemesi yok.</p>
          <p className="text-secondary">Araç kameraya yaklaşınca ya da seri monitörde c komutuyla kayıt oluşur.</p>
        </div>
      ) : (
        <ul className="distribution-list" aria-label="Karar adetleri">
          {DECISIONS.map((decision) => {
            const count = counts[decision];
            const percent = Math.round((count / total) * 100);
            return (
              <li key={decision} className="distribution-row">
                <span className="distribution-label">{DECISION_LABELS[decision]}</span>
                <span className="distribution-track" aria-hidden="true">
                  <span className={`distribution-bar decision-${decision}`} style={{ width: `${percent}%` }} />
                </span>
                <span className="distribution-count" data-testid={`count-${decision}`}>{count} / {total}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="card-footer-note">Yalnızca yüklenen kayıtların dağılımıdır; trend veya OCR doğruluğu değildir.</p>
    </Card>
  );
}
