"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon } from "../../components/icon";
import { Card } from "../../components/ui/card";
import { Dialog } from "../../components/ui/dialog";
import { LoadingBlock, UnavailableBlock } from "../../components/ui/feedback";
import type { DashboardActions, DashboardData } from "./use-dashboard";

type Props = Pick<DashboardData, "snapshot" | "readStatus" | "canMutate" | "pending">
  & Pick<DashboardActions, "addPlate" | "removePlate">;

export function AllowedPlates({ snapshot, readStatus, canMutate, pending, addPlate, removePlate }: Props) {
  const [plate, setPlate] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (plate.trim() === "") {
      setFieldError("Plaka metni gerekli.");
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    const before = snapshot?.allowedPlates ?? [];
    const outcome = await addPlate(plate);
    if (outcome.ok) {
      const existed = before.includes(outcome.data.plate);
      setMessage(existed ? `${outcome.data.plate} zaten listedeydi.` : `${outcome.data.plate} izinli listeye eklendi.`);
      setPlate("");
      if (!outcome.refreshed) setMessage((m) => `${m} Güncel liste yenilenemedi.`);
    } else {
      // Kullanıcı girdisi korunur.
      setFieldError(outcome.message);
      inputRef.current?.focus();
    }
  }

  async function confirmRemove() {
    if (!target) return;
    setRemoveError(null);
    const outcome = await removePlate(target);
    if (outcome.ok) {
      setMessage(`${outcome.data.plate} izinli listeden silindi.${outcome.refreshed ? "" : " Güncel liste yenilenemedi."}`);
      setTarget(null);
    } else {
      setRemoveError(outcome.message);
    }
  }

  return (
    <Card id="izinli-plakalar" titleId="plates-title" className="plates-card">
      <div className="card-heading">
        <div><span className="eyebrow">İzinli liste</span><h2 id="plates-title">İzinli Plakalar</h2></div>
        <span className="section-symbol"><Icon name="plates" /></span>
      </div>
      {!snapshot ? (
        readStatus === "loading" ? <LoadingBlock /> : <UnavailableBlock>İzinli liste alınamadı.</UnavailableBlock>
      ) : snapshot.allowedPlates.length === 0 ? (
        <p className="placeholder-title plates-empty">İzinli plaka yok.</p>
      ) : (
        <ul className="plate-list" aria-label="İzinli plakalar">
          {snapshot.allowedPlates.map((p) => (
            <li key={p}>
              <span className="plate-text">{p}</span>
              <button type="button" className="destructive-button" disabled={!canMutate}
                aria-label={`${p} plakasını sil`} onClick={() => { setRemoveError(null); setTarget(p); }}>
                Sil
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="plate-form" onSubmit={submit} noValidate>
        <div className="form-field">
          <label htmlFor="new-plate">Sentetik plaka ekle</label>
          <input id="new-plate" ref={inputRef} value={plate} maxLength={32} placeholder="35 ABC 123" autoComplete="off"
            aria-invalid={fieldError ? true : undefined} aria-describedby={fieldError ? "new-plate-error" : undefined}
            onChange={(e) => setPlate(e.target.value)} />
          {fieldError && <p id="new-plate-error" className="field-error">{fieldError}</p>}
        </div>
        <button type="submit" className="secondary-button" disabled={!canMutate} aria-busy={pending === "add" || undefined}>
          {pending === "add" ? "Ekleniyor…" : "Ekle"}
        </button>
      </form>
      <p className="action-result" role="status" aria-live="polite">{message}</p>

      <Dialog open={target !== null} title="Plakayı sil" busy={pending === "remove"} onClose={() => setTarget(null)}
        description={target ? <><strong className="plate-text">{target}</strong> izinli listeden silinecek. Bu plaka artık izin almaz.</> : null}>
        {removeError && <p className="form-error" role="alert">{removeError}</p>}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" data-autofocus disabled={pending === "remove"} onClick={() => setTarget(null)}>İptal</button>
          <button type="button" className="destructive-button" disabled={pending === "remove" || (!canMutate && pending === null)}
            aria-busy={pending === "remove" || undefined} onClick={confirmRemove}>
            {pending === "remove" ? "Siliniyor…" : "Sil"}
          </button>
        </div>
      </Dialog>
    </Card>
  );
}
