"use client";

import { useCallback, useEffect, useState } from "react";
import { decodeRouting, type PlateType, type RoutingSnapshot } from "../lib/plate-routing";

export function PlateRoutingPanel() {
  const [snapshot, setSnapshot] = useState<RoutingSnapshot | null>(null);
  const [error, setError] = useState("");
  const [plate, setPlate] = useState("");
  const [type, setType] = useState<PlateType>("NON_TR");
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState<File | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch("/api/plate-routing", { cache: "no-store", signal });
    if (!response.ok) throw new Error("API yanıt vermedi");
    const body: unknown = await response.json();
    setSnapshot(decodeRouting(body));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const poll = () => {
      refresh(controller.signal).then(() => setError((current) =>
        current === "Plaka sınıflandırma API’sine bağlanılamadı." ? "" : current)).catch(() => {
        if (!controller.signal.aborted) {
          setSnapshot(null);
          setError("Plaka sınıflandırma API’sine bağlanılamadı.");
        }
      });
    };
    poll();
    const timer = window.setInterval(poll, 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [refresh]);

  async function change(value: string, plateType: PlateType, add: boolean) {
    setBusy(true);
    try {
      const response = await fetch("/api/plates/" + (add ? "add" : "remove"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plate: value, plate_type: plateType }),
      });
      if (!response.ok) throw new Error("Plaka işlemi reddedildi. Biçimi kontrol edin.");
      await refresh();
      setError("");
      if (add) setPlate("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem başarısız.");
    } finally {
      setBusy(false);
    }
  }

  async function scanImage() {
    if (!image) return;
    setBusy(true);
    try {
      const response = await fetch("/api/demo/plate-image", {
        method: "POST", headers: { "Content-Type": "image/jpeg" }, body: image,
      });
      if (!response.ok) throw new Error("Görüntü işlenemedi. 500 KB altında bir JPEG seçin.");
      await refresh();
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Görüntü işlenemedi.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <p className="text-secondary" role="status">
      {error || (snapshot ? `Sınıflandırma: plaka biçimi` : "API bağlantısı bekleniyor.")}
    </p>
    {snapshot && <>
      <form onSubmit={(event) => { event.preventDefault(); void scanImage(); }}>
        <label>Plaka görüntüsü (JPEG) <input type="file" accept="image/jpeg" required
          onChange={(event) => setImage(event.target.files?.[0] ?? null)} /></label>{" "}
        <button type="submit" disabled={busy || !image}>Görüntüyü oku</button>
      </form>
      <form onSubmit={(event) => { event.preventDefault(); void change(plate, type, true); }}>
        <label>Plaka türü <select value={type} onChange={(event) => setType(event.target.value as PlateType)}>
          <option value="TR">TR</option><option value="NON_TR">NON_TR</option>
        </select></label>{" "}
        <label>Plaka <input required maxLength={32} value={plate} onChange={(event) => setPlate(event.target.value)} /></label>{" "}
        <button type="submit" disabled={busy}>Ekle</button>
      </form>
      {([["TR", snapshot.tr_allowed_plates], ["NON_TR", snapshot.non_tr_allowed_plates]] as const).map(([kind, plates]) =>
        <div key={kind}><h3>{kind}</h3>{plates.length === 0 ? <p>Liste boş.</p> :
          <ul>{plates.map((item) => <li key={item}>{item}{" "}
            <button type="button" disabled={busy} onClick={() => void change(item, kind, false)}
              aria-label={`${item} sil`}>Sil</button></li>)}</ul>}</div>)}
      <h3>Son cihaz gözlemleri</h3>
      {snapshot.observations.length === 0 ? <p>Gözlem yok.</p> :
        <ul>{snapshot.observations.map((item) => <li key={item.key}>
          {item.plate || "—"} · {item.classification} · {item.decision}
        </li>)}</ul>}

    </>}
  </>;
}
