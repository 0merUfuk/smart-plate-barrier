"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "../icon";

interface DialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  /** İşlem sürerken ESC ve kapat düğmesi devre dışıdır; sunucu isteği iptal edilmiş gibi sunulmaz. */
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** Native <dialog> tabanlı modal: odak tuzağı ve ESC tarayıcıdan, odak dönüşü burada. */
export function Dialog({ open, title, description, busy = false, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      // Başlangıç odağı: içerikte işaretlenen öğe (ör. ilk alan veya "İptal").
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function handleClose() {
    onClose();
    const target = returnFocus.current;
    returnFocus.current = null;
    if (target?.isConnected) target.focus();
  }

  return (
    <dialog
      ref={ref}
      className="app-dialog"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      aria-busy={busy || undefined}
      onClose={handleClose}
      onCancel={(event) => { if (busy) event.preventDefault(); }}
    >
      <div className="dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-button" aria-label="Kapat" disabled={busy} onClick={() => ref.current?.close()}>
          <Icon name="close" />
        </button>
      </div>
      {description && <div id={descriptionId} className="dialog-description">{description}</div>}
      {open && children}
    </dialog>
  );
}
