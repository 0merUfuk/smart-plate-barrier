"use client";

import { useState } from "react";
import { Icon } from "../../components/icon";
import { Card } from "../../components/ui/card";
import { Dialog } from "../../components/ui/dialog";
import type { ScanResult, StateSnapshot } from "../../lib/api/types";
import { ACTION_LABELS, DECISION_LABELS, reasonLabel } from "./labels";
import { ObservationForm } from "./observation-form";
import type { DashboardActions, DashboardData, MutationOutcome, ScanInput } from "./use-dashboard";

type Props = Pick<DashboardData, "snapshot" | "canMutate" | "pending" | "lastScan" | "readStatus">
  & Pick<DashboardActions, "scan" | "replay" | "clear">;

function describeScan(result: ScanResult, refreshed: boolean): string {
  const parts = [DECISION_LABELS[result.decision], reasonLabel(result.reason)];
  parts.push(result.duplicate ? "Tekrar istek: yeni kayıt veya hareket üretilmedi" : "Yeni kayıt");
  if (result.barrierAction !== "none") parts.push(ACTION_LABELS[result.barrierAction]);
  if (!refreshed) parts.push("İşlem yanıtı alındı; güncel durum yenilenemedi");
  return parts.join(" · ");
}

function mutationBlockedReason(snapshot: StateSnapshot | null, readStatus: Props["readStatus"]): string | null {
  if (readStatus === "loading") return "Durum alınıyor; işlemler güncel durum okununca açılır.";
  if (readStatus === "error") return "Güncel durum alınamadı; işlemler kapalı.";
  if (!snapshot) return "Durum bilinmiyor.";
  return null;
}

export function SimulationCard({ snapshot, canMutate, pending, lastScan, readStatus, scan, replay, clear }: Props) {
  const [formOpen, setFormOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const blocked = mutationBlockedReason(snapshot, readStatus);
  const barrierOpen = snapshot?.barrier === "open_waiting_clear";

  function handleScanOutcome(outcome: MutationOutcome<ScanResult>): boolean {
    if (outcome.ok) {
      setMessage(describeScan(outcome.data, outcome.refreshed));
      return true;
    }
    const uncertain = outcome.kind === "network" || outcome.kind === "timeout";
    setMessage(uncertain
      ? `${outcome.message} Sonuç belirsiz; aynı gözlemi tekrarlayarak kontrol edebilirsiniz.`
      : `İstek başarısız: ${outcome.message}`);
    return false;
  }

  async function submitScan(input: ScanInput) {
    setFormError(null);
    const outcome = await scan(input);
    if (handleScanOutcome(outcome)) setFormOpen(false);
    else if (!outcome.ok) setFormError(outcome.message);
  }

  async function confirmClear() {
    setConfirmError(null);
    const outcome = await clear();
    if (outcome.ok) {
      setConfirmOpen(false);
      setMessage(outcome.data.barrierAction === "close"
        ? "Sanal alan boşluğu doğrulandı; sanal bariyer kapandı."
        : "Bariyer zaten kapalıydı; hareket üretilmedi.");
    } else {
      setConfirmError(outcome.message);
    }
  }

  return (
    <Card id="simulasyon" titleId="simulation-title" className="simulation-card">
      <span className="eyebrow">Deneme alanı</span>
      <h2 id="simulation-title">Simülasyon</h2>
      <p className="text-secondary text-label">
        Sentetik gözlem gönderin; kararı ve sanal bariyer geçişini backend verir.
      </p>
      <div className="simulation-actions">
        <button className="primary-button" type="button" disabled={!canMutate}
          aria-describedby={blocked ? "simulation-blocked" : undefined}
          onClick={() => { setFormError(null); setFormOpen(true); }}>
          <Icon name="simulation" /><span>Sentetik gözlem oluştur</span>
        </button>
        <button className="secondary-button full" type="button" disabled={!canMutate || !lastScan}
          aria-busy={pending === "replay" || undefined}
          onClick={async () => handleScanOutcome(await replay())}>
          {pending === "replay" ? "Tekrarlanıyor…" : "Aynı gözlemi tekrarla"}
        </button>
        <button className="secondary-button full" type="button" disabled={!canMutate || !barrierOpen}
          aria-describedby="clear-hint"
          onClick={() => { setConfirmError(null); setConfirmOpen(true); }}>
          Alanı boş doğrula
        </button>
      </div>
      <p id="clear-hint" className="text-caption text-secondary">
        {barrierOpen ? "Bariyer açık; araç alanı boşaldıysa doğrulayın." : "Alan doğrulaması yalnızca sanal bariyer açıkken etkin."}
      </p>
      {blocked && <p id="simulation-blocked" className="text-caption text-secondary">{blocked}</p>}
      <p className="action-result" role="status" aria-live="polite">{message}</p>

      <Dialog open={formOpen} title="Sentetik gözlem" busy={pending === "scan"} onClose={() => setFormOpen(false)}
        description="Plaka metni ve güven değeri sentetiktir; kamera veya gerçek OCR kullanılmaz.">
        <ObservationForm busy={pending === "scan"} disabled={!canMutate && pending !== "scan"} error={formError}
          onSubmit={submitScan} onCancel={() => setFormOpen(false)} />
      </Dialog>

      <Dialog open={confirmOpen} title="Alan boşluğunu doğrula" busy={pending === "clear"} onClose={() => setConfirmOpen(false)}
        description="Bu yalnızca sanal demodur ve gerçek bir sensörün yerine geçmez. Araç alanının boş olduğunu onaylıyor musunuz?">
        {confirmError && <p className="form-error" role="alert">{confirmError}</p>}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" data-autofocus disabled={pending === "clear"} onClick={() => setConfirmOpen(false)}>İptal</button>
          <button type="button" className="primary-button inline" disabled={pending === "clear" || (!canMutate && pending === null)}
            aria-busy={pending === "clear" || undefined} onClick={confirmClear}>
            {pending === "clear" ? "Doğrulanıyor…" : "Alanı boş doğrula"}
          </button>
        </div>
      </Dialog>
    </Card>
  );
}
