"use client";

import { useRef, useState, type FormEvent } from "react";
import { FAULTS, type Fault } from "../../lib/api/types";
import { FAULT_LABELS } from "./labels";
import type { ScanInput } from "./use-dashboard";

interface Props {
  busy: boolean;
  disabled: boolean;
  error: string | null;
  onSubmit: (input: ScanInput) => void;
  onCancel: () => void;
}

/** Sentetik gözlem girişi. Güven değeri gerçek OCR ölçümü değildir. */
export function ObservationForm({ busy, disabled, error, onSubmit, onCancel }: Props) {
  const [plate, setPlate] = useState("");
  const [confidence, setConfidence] = useState(0.96);
  const [fault, setFault] = useState<Fault>("none");
  const [plateError, setPlateError] = useState<string | null>(null);
  const plateRef = useRef<HTMLInputElement>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (plate.trim() === "") {
      setPlateError("Plaka metni gerekli.");
      plateRef.current?.focus();
      return;
    }
    setPlateError(null);
    onSubmit({ plate, confidence, fault });
  }

  function updateConfidence(value: string) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) setConfidence(Math.min(1, Math.max(0, parsed)));
  }

  return (
    <form className="dialog-form" onSubmit={submit} noValidate>
      <div className="form-field">
        <label htmlFor="scan-plate">Sentetik plaka metni</label>
        <input
          id="scan-plate"
          ref={plateRef}
          data-autofocus
          value={plate}
          maxLength={32}
          placeholder="34 DMO 01"
          autoComplete="off"
          aria-invalid={plateError ? true : undefined}
          aria-describedby={plateError ? "scan-plate-error" : undefined}
          onChange={(e) => setPlate(e.target.value)}
        />
        {plateError && <p id="scan-plate-error" className="field-error">{plateError}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="scan-confidence">Sentetik güven skoru</label>
        <div className="range-row">
          <input id="scan-confidence-range" type="range" min="0" max="1" step="0.01" value={confidence}
            aria-label="Sentetik güven skoru kaydırıcısı" onChange={(e) => updateConfidence(e.target.value)} />
          <input id="scan-confidence" type="number" min="0" max="1" step="0.01" value={confidence}
            className="number-input" onChange={(e) => updateConfidence(e.target.value)} />
        </div>
        <p className="text-caption text-secondary">Öneri eşik 0,85; gerçek veriyle kalibre edilmedi.</p>
      </div>
      <div className="form-field">
        <label htmlFor="scan-fault">Senaryo</label>
        <select id="scan-fault" value={fault} onChange={(e) => setFault(e.target.value as Fault)}>
          {FAULTS.map((f) => <option key={f} value={f}>{FAULT_LABELS[f]}</option>)}
        </select>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>İptal</button>
        <button type="submit" className="primary-button inline" disabled={busy || disabled} aria-busy={busy || undefined}>
          {busy ? "Gönderiliyor…" : "Gözlemi gönder"}
        </button>
      </div>
    </form>
  );
}
