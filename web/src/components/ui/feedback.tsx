import type { ReactNode } from "react";

/** İlk okuma sürerken veri bölgesinin yerini tutar; sayı veya durum uydurmaz. */
export function LoadingBlock({ label = "Durum alınıyor" }: { label?: string }) {
  return (
    <div className="feedback-block" aria-busy="true">
      <span className="skeleton-line" aria-hidden="true" />
      <span className="skeleton-line short" aria-hidden="true" />
      <p className="text-secondary text-label">{label}…</p>
    </div>
  );
}

/** Hiç başarılı okuma yokken gösterilir; hata duyurusu sayfada tek yerde yapılır. */
export function UnavailableBlock({ children = "Durum alınamadı." }: { children?: ReactNode }) {
  return (
    <div className="feedback-block">
      <p className="placeholder-title">{children}</p>
      <p className="text-secondary text-label">Backend bağlantısı kurulunca bu alan dolacak.</p>
    </div>
  );
}

export function StaleBadge() {
  return <span className="stale-badge">Eski veri</span>;
}
