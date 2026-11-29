import { Icon } from "../../components/icon";
import { Card } from "../../components/ui/card";
import { LoadingBlock, StaleBadge, UnavailableBlock } from "../../components/ui/feedback";
import type { Health, StateSnapshot } from "../../lib/api/types";
import { BARRIER_LABELS, cameraContactText } from "./labels";
import type { ReadStatus } from "./use-dashboard";

interface Props {
  snapshot: StateSnapshot | null;
  readStatus: ReadStatus;
  health: Health | null;
  healthError: boolean;
  /** Son başarılı okuma zamanı; göreli süre buna göre hesaplanır. */
  fetchedAt: Date | null;
}

export function BarrierStatusCard({ snapshot, readStatus, health, healthError, fetchedAt }: Props) {
  const stale = readStatus === "error" && snapshot !== null;
  return (
    <Card id="genel-bakis" titleId="status-title" className="status-card">
      <div className="card-heading">
        <h2 id="status-title">Sanal bariyer</h2>
        <span className="availability-label">
          <Icon name="link" />
          {readStatus === "ok" ? "API bağlı" : readStatus === "loading" ? "Bağlanılıyor" : "API'ye ulaşılamıyor"}
        </span>
      </div>
      {snapshot ? (
        <div className="status-intro">
          <p className={`status-value barrier-${snapshot.barrier}`} data-testid="barrier-status">
            {BARRIER_LABELS[snapshot.barrier]}
          </p>
          <p className="text-secondary">
            {stale ? <><StaleBadge /> Son bilinen durum; güncel olmayabilir.</> : "Sunucudaki bariyer durumu."}
          </p>
        </div>
      ) : readStatus === "loading" ? <LoadingBlock /> : <UnavailableBlock>Sanal durum bilinmiyor.</UnavailableBlock>}
      <dl className="info-grid">
        <div><dt>Çalışma alanı</dt><dd>Yerel demo</dd></div>
        <div><dt>Backend sürümü</dt><dd>{health ? health.version : healthError ? "Alınamadı" : "Bilinmiyor"}</dd></div>
        <div><dt>Kamera</dt><dd data-testid="camera-contact">{snapshot ? cameraContactText(snapshot.deviceLastSeen, fetchedAt) : "Bilinmiyor"}</dd></div>
      </dl>
      <p className="safety-note"><Icon name="shield" />Durum, kartın bildirdiği hareketlerle ve sanal denemelerle güncellenir; anlık sensör ölçümü değildir.</p>
    </Card>
  );
}
