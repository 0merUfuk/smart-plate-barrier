import { Icon } from "../../components/icon";
import { Card } from "../../components/ui/card";
import { LoadingBlock, UnavailableBlock } from "../../components/ui/feedback";
import type { StateSnapshot } from "../../lib/api/types";
import { DecisionBadge } from "./decision-badge";
import { formatConfidence, formatDateTime, reasonLabel, SOURCE_LABELS } from "./labels";
import type { ReadStatus } from "./use-dashboard";

interface Props {
  snapshot: StateSnapshot | null;
  readStatus: ReadStatus;
}

export function RecentObservation({ snapshot, readStatus }: Props) {
  const latest = snapshot?.events[0] ?? null;
  return (
    <Card titleId="recent-title" className="recent-card">
      <div className="card-heading"><h2 id="recent-title">Son gözlem</h2><Icon name="records" /></div>
      {!snapshot ? (
        readStatus === "loading" ? <LoadingBlock /> : <UnavailableBlock>Kayıt verileri alınamadı.</UnavailableBlock>
      ) : !latest ? (
        <div className="recent-placeholder">
          <p className="placeholder-title">Henüz erişim denemesi yok.</p>
        </div>
      ) : (
        <>
        {latest.source === "camera" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={latest.id} src={`/api/son-goruntu?v=${encodeURIComponent(latest.id)}`} alt="Kameradan gelen son görüntü"
            style={{ width: "100%", borderRadius: 8, marginBottom: 12, background: "#000", aspectRatio: "4 / 3", objectFit: "contain" }} />
        )}
        <dl className="recent-details">
          <div><dt>Karar</dt><dd><DecisionBadge decision={latest.decision} /></dd></div>
          <div><dt>Kaynak</dt><dd>{SOURCE_LABELS[latest.source]}</dd></div>
          <div><dt>Plaka</dt><dd className="plate-text">{latest.plate || "—"}</dd></div>
          <div><dt>Neden</dt><dd>{reasonLabel(latest.reason)}</dd></div>
          <div><dt>Güven</dt><dd>{formatConfidence(latest.confidence)}</dd></div>
          <div><dt>Zaman</dt><dd>{formatDateTime(latest.createdAt)}</dd></div>
        </dl>
        </>
      )}
      <p className="card-footer-note">Erişim kararıdır; gerçekleşmiş araç girişi veya çıkışı göstermez.</p>
    </Card>
  );
}
