import type { AccessEvent, ApiBarrierState, BarrierAction, Decision, DeviceContact, EventSource, Fault } from "../../lib/api/types";

export const SOURCE_LABELS: Record<EventSource, string> = {
  demo: "Deneme",
  camera: "Kamera",
};

/** Kamera satırında kolu kart hareket ettirir; satırın kendi sanal hareketi yoktur. */
export function actionLabel(event: AccessEvent): string {
  return event.source === "camera" ? "—" : ACTION_LABELS[event.barrierAction];
}

export const DECISION_LABELS: Record<Decision, string> = {
  allow: "İzin verildi",
  deny: "Reddedildi",
  unreadable: "Okunamadı",
  error: "Hata",
};

export const BARRIER_LABELS: Record<ApiBarrierState, string> = {
  closed: "Kapalı",
  open_waiting_clear: "Açık — alan boşluğu bekleniyor",
};

export const ACTION_LABELS: Record<BarrierAction, string> = {
  open: "Sanal açma",
  close: "Sanal kapama",
  none: "Hareket yok",
};

export const FAULT_LABELS: Record<Fault, string> = {
  none: "Normal gözlem",
  ocr_error: "OCR hatası simülasyonu",
  network_timeout: "Ağ zaman aşımı simülasyonu",
};

const REASON_LABELS: Record<string, string> = {
  exact_match: "Listede birebir eşleşme",
  not_in_allowlist: "İzinli listede yok",
  low_confidence: "Düşük güven (öneri eşik 0,85; kalibre edilmedi)",
  invalid_plate_format: "Geçersiz plaka biçimi",
  ocr_error: "OCR hatası (simüle)",
  network_timeout: "Ağ zaman aşımı (simüle)",
};

export function reasonLabel(reason: string): string {
  return REASON_LABELS[reason] ?? reason;
}

const timeFormat = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dateTimeFormat = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "medium" });

export function formatTime(value: string | Date): string {
  return timeFormat.format(typeof value === "string" ? new Date(value) : value);
}

export function formatDateTime(value: string | Date): string {
  return dateTimeFormat.format(typeof value === "string" ? new Date(value) : value);
}

export function formatConfidence(value: number): string {
  return value.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "12 sn önce" gibi kısa göreli süre; saat farkıyla gelecekte görünen zaman "az önce" olur. */
export function formatAgo(at: string, now: Date): string {
  const seconds = Math.floor((now.getTime() - Date.parse(at)) / 1000);
  if (seconds < 5) return "az önce";
  if (seconds < 60) return `${seconds} sn önce`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} dk önce`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} sa önce`;
  return formatDateTime(at);
}

/** Kameradan son haber metni. Heartbeat olmadığı için "bağlı" iddiasında bulunmaz. */
export function cameraContactText(contact: DeviceContact | null, now: Date | null): string {
  if (!contact) return "Kameradan henüz haber yok";
  return now ? `Kameradan son haber: ${formatAgo(contact.at, now)}` : `Kameradan son haber: ${formatDateTime(contact.at)}`;
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "yerel saat";
  } catch {
    return "yerel saat";
  }
}
