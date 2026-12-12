"use client";

import { Barrier3DModel, type ConnectionStatus } from "../../components/barrier-3d-model";
import { Icon } from "../../components/icon";
import { PageHeader } from "../../components/page-header";
import { Card } from "../../components/ui/card";
import { AccessAttempts } from "./access-attempts";
import { AllowedPlates } from "./allowed-plates";
import { BarrierStatusCard } from "./barrier-status-card";
import { DecisionDistribution } from "./decision-distribution";
import { cameraContactText, formatTime } from "./labels";
import { RecentObservation } from "./recent-observation";
import { SimulationCard } from "./simulation-card";
import { SummaryCards } from "./summary-cards";
import { useDashboard } from "./use-dashboard";

export function Dashboard() {
  const d = useDashboard();
  const stale = d.readStatus === "error";
  const connection: ConnectionStatus = d.readStatus === "ok" ? "live" : d.readStatus === "loading" ? "connecting" : "offline";

  return (
    <>
      <PageHeader fetchedAt={d.fetchedAt} stale={stale} refreshing={d.refreshing} onRefresh={() => void d.refresh()} formatTime={formatTime}
        cameraSeen={Boolean(d.snapshot?.deviceLastSeen)}
        cameraStatus={d.snapshot ? `${cameraContactText(d.snapshot.deviceLastSeen, d.fetchedAt)}.` : null} />
      {stale && (
        <div className="read-error" role="alert">
          <Icon name="shield" />
          <p>
            {d.snapshot
              ? "Eski veri: durum yenilenemedi. Gösterilen bilgiler son başarılı okumaya aittir; işlemler kapalı."
              : "Durum alınamadı. Backend (FastAPI, port 8000) çalışıyor mu?"}
            {d.readError ? ` (${d.readError})` : ""}
          </p>
          <button type="button" className="secondary-button" onClick={() => void d.refresh()} disabled={d.refreshing}>Yeniden dene</button>
        </div>
      )}
      <main id="ana-icerik" tabIndex={-1} className="dashboard-grid">
        <BarrierStatusCard snapshot={d.snapshot} readStatus={d.readStatus} health={d.health} healthError={d.healthError} fetchedAt={d.fetchedAt}
          canMutate={d.canMutate} pending={d.pending} setSystemEnabled={d.setSystemEnabled} />
        <SimulationCard snapshot={d.snapshot} readStatus={d.readStatus} canMutate={d.canMutate} pending={d.pending}
          lastScan={d.lastScan} scan={d.scan} replay={d.replay} clear={d.clear} />
        <SummaryCards snapshot={d.snapshot} readStatus={d.readStatus} />
        <DecisionDistribution snapshot={d.snapshot} readStatus={d.readStatus} />
        <RecentObservation snapshot={d.snapshot} readStatus={d.readStatus} />
        <AccessAttempts snapshot={d.snapshot} readStatus={d.readStatus} />
        <AllowedPlates snapshot={d.snapshot} readStatus={d.readStatus} canMutate={d.canMutate} pending={d.pending}
          addPlate={d.addPlate} removePlate={d.removePlate} />

        {/* 3D Dijital İkiz: dashboard ile aynı veri kaynağını kullanır */}
        <Card id="dijital-ikiz" titleId="model3d-title" className="model3d-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Fiziksel Maket &amp; Dijital İkiz</span>
              <h2 id="model3d-title">3D Bariyer Simülasyonu</h2>
            </div>
            <span className="availability-label"><Icon name="cube" />Üç Boyutlu Maket Simülasyonu</span>
          </div>
          <Barrier3DModel snapshot={d.snapshot} connection={connection} />
        </Card>
      </main>
      <footer className="page-footer">
        <span>Geliştirme aşaması</span>
        <span>Sentetik denemeler ve yerel kamera gözlemleri · Erişim kararı, gerçekleşmiş geçiş kanıtı değildir.</span>
      </footer>
    </>
  );
}
