import { useState } from "react";
import type { MutationOutcome } from "./use-dashboard";
import type { StateSnapshot, SystemResult } from "../../lib/api/types";

interface Props {
  snapshot: StateSnapshot | null;
  canMutate: boolean;
  pending: string | null;
  setSystemEnabled: (enabled: boolean) => Promise<MutationOutcome<SystemResult>>;
}

/**
 * Otomatik algılamayı aç/kapat. Kapalıyken ESP32 ultrasonik sensörle tetiklenmez
 * (sunum sırasında önünden geçen biri sistemi çalıştırmasın diye). Durum backend'de tutulur.
 */
export function SystemToggle({ snapshot, canMutate, pending, setSystemEnabled }: Props) {
  const [error, setError] = useState<string | null>(null);
  if (!snapshot) return null;
  const enabled = snapshot.systemEnabled;
  const busy = pending === "system";

  async function toggle() {
    setError(null);
    const result = await setSystemEnabled(!enabled);
    if (!result.ok) setError(result.message);
  }

  return (
    <div className="system-toggle" data-testid="system-toggle">
      <p className="text-secondary">
        Otomatik algılama: <strong data-testid="system-enabled">{enabled ? "Açık" : "Kapalı"}</strong>
        {enabled ? " — araç yaklaşınca kamera çeker." : " — sensör yok sayılır, bariyer hareket etmez."}
      </p>
      <button type="button" className={enabled ? "secondary-button" : "primary-button"} onClick={() => void toggle()}
        disabled={busy || (!canMutate && pending === null)} aria-busy={busy || undefined} aria-pressed={enabled}>
        {busy ? "Kaydediliyor…" : enabled ? "Sistemi kapat" : "Sistemi aç"}
      </button>
      {error && <p role="alert" className="text-secondary">{error}</p>}
    </div>
  );
}
