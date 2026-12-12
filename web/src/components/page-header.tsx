import { Icon } from "./icon";

interface PageHeaderProps {
  /** İstemcinin son başarılı durum okuma zamanı (cihaz heartbeat'i değildir). */
  fetchedAt?: Date | null;
  stale?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  formatTime?: (value: Date) => string;
  /** Kameradan son haber metni; verilmezse kamera bilgisi yok sayılır. */
  cameraStatus?: string | null;
  /** Kameradan hiç haber geldi mi? Rozet metnini belirler. */
  cameraSeen?: boolean;
}

export function PageHeader({ fetchedAt = null, stale = false, refreshing = false, onRefresh, formatTime, cameraStatus = null, cameraSeen = false }: PageHeaderProps) {
  return <header className="page-header">
    <div className="page-identity"><p className="project-name">Akıllı Plaka Tanıma ve Bariyer Sistemi</p><h1>Genel Bakış</h1></div>
    <div className="header-context">
      <span className="mode-badge"><Icon name="simulation" />{cameraSeen ? "Canlı sistem · kamera" : "Canlı sistem"}</span>
      <p>{cameraStatus ?? "Kamera bilgisi yok."}</p>
      {onRefresh && <div className="header-refresh">
        <p className="text-caption text-secondary" role="status" aria-live="polite">
          {fetchedAt && formatTime
            ? <>Son yenileme: {formatTime(fetchedAt)}{stale ? " · yenileme başarısız" : ""}</>
            : stale ? "Durum alınamadı" : "Durum alınıyor"}
          <span className="visually-hidden"> Otomatik yenileme açık.</span>
        </p>
        <button type="button" className="secondary-button" onClick={onRefresh} disabled={refreshing} aria-busy={refreshing || undefined}>
          {refreshing ? "Yenileniyor…" : "Yenile"}
        </button>
      </div>}
    </div>
  </header>;
}
