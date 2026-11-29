import { Icon } from "../../components/icon";
import { Card } from "../../components/ui/card";
import type { StateSnapshot } from "../../lib/api/types";
import type { ReadStatus } from "./use-dashboard";

interface Props {
  snapshot: StateSnapshot | null;
  readStatus: ReadStatus;
}

function Placeholder({ readStatus }: { readStatus: ReadStatus }) {
  return readStatus === "loading"
    ? <p className="unknown-value" aria-busy="true">Durum alınıyor</p>
    : <p className="unknown-value">Yüklenemedi</p>;
}

export function SummaryCards({ snapshot, readStatus }: Props) {
  const total = snapshot?.events.length ?? 0;
  const allowed = snapshot?.events.filter((e) => e.decision === "allow").length ?? 0;
  return (
    <>
      <Card titleId="attempts-summary" className="summary-card">
        <h2 id="attempts-summary">Yüklenen denemeler</h2>
        {snapshot ? <p className="metric-value" data-testid="metric-attempts">{total}</p> : <Placeholder readStatus={readStatus} />}
        <p className="text-secondary text-label">Yüklenen son {total} deneme (en fazla 50); toplam kayıt sayısı değildir.</p>
      </Card>
      <Card titleId="allow-summary" className="summary-card">
        <h2 id="allow-summary">Bu kayıtlarda izin</h2>
        {snapshot ? <p className="metric-value" data-testid="metric-allow">{allowed}<span className="metric-denominator"> / {total}</span></p> : <Placeholder readStatus={readStatus} />}
        <p className="text-secondary text-label">İzin kararı, fiziksel geçiş kanıtı değildir.</p>
      </Card>
      <Card titleId="plates-summary" className="summary-card summary-wide">
        <h2 id="plates-summary">İzinli plakalar</h2>
        {snapshot ? <p className="metric-value" data-testid="metric-plates">{snapshot.allowedPlates.length}</p> : <Placeholder readStatus={readStatus} />}
        <a href="#izinli-plakalar" className="text-link">İzinli plaka alanına git<Icon name="arrow" /></a>
      </Card>
    </>
  );
}
