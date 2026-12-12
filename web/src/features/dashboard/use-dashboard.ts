"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_CONFIG } from "../../lib/api-config";
import {
  getHealth,
  getState,
  postAddPlate,
  postClear,
  postRemovePlate,
  postSystem,
  postScan,
  type ApiErrorKind,
  type ApiResult,
} from "../../lib/api/client";
import type {
  ClearResult,
  Fault,
  Health,
  PlateChangeResult,
  ScanRequest,
  ScanResult,
  StateSnapshot,
  SystemResult,
} from "../../lib/api/types";
import { newRequestId } from "./selectors";

export type ReadStatus = "loading" | "ok" | "error";
export type MutationKind = "scan" | "replay" | "clear" | "add" | "remove" | "system";

export type MutationOutcome<T> =
  | { ok: true; data: T; refreshed: boolean }
  | { ok: false; kind: ApiErrorKind | "busy"; message: string };

export interface ScanInput {
  plate: string;
  confidence: number;
  fault: Fault;
}

export interface DashboardData {
  snapshot: StateSnapshot | null;
  readStatus: ReadStatus;
  readError: string | null;
  /** Son başarılı durum okumasının istemci zamanı. */
  fetchedAt: Date | null;
  health: Health | null;
  healthError: boolean;
  refreshing: boolean;
  pending: MutationKind | null;
  /** Mutasyonlar yalnızca güncel durum okunduysa ve başka işlem yoksa açık. */
  canMutate: boolean;
  lastScan: ScanRequest | null;
}

export interface DashboardActions {
  refresh: () => Promise<void>;
  scan: (input: ScanInput) => Promise<MutationOutcome<ScanResult>>;
  replay: () => Promise<MutationOutcome<ScanResult>>;
  clear: () => Promise<MutationOutcome<ClearResult>>;
  addPlate: (plate: string) => Promise<MutationOutcome<PlateChangeResult>>;
  removePlate: (plate: string) => Promise<MutationOutcome<PlateChangeResult>>;
  setSystemEnabled: (enabled: boolean) => Promise<MutationOutcome<SystemResult>>;
}

/**
 * Dashboard'un tek veri sahibi. Durumu açılışta, otomatik yoklamada (sekme
 * görünürken), elle yenilemede ve her işlemden sonra okur. Kararları ve
 * bariyer geçişlerini yalnızca backend verir; burada iyimser güncelleme yoktur.
 */
export function useDashboard(): DashboardData & DashboardActions {
  const [snapshot, setSnapshot] = useState<StateSnapshot | null>(null);
  const [readStatus, setReadStatus] = useState<ReadStatus>("loading");
  const [readError, setReadError] = useState<string | null>(null);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<MutationKind | null>(null);
  const [lastScan, setLastScan] = useState<ScanRequest | null>(null);

  const mounted = useRef(true);
  const inFlight = useRef<Promise<boolean> | null>(null);
  const pendingRef = useRef(false);

  const readOnce = useCallback(async (): Promise<boolean> => {
    const result = await getState();
    if (!mounted.current) return false;
    if (result.ok) {
      setSnapshot(result.data);
      setFetchedAt(new Date());
      setReadStatus("ok");
      setReadError(null);
      return true;
    }
    setReadStatus("error");
    setReadError(result.message);
    return false;
  }, []);

  /**
   * Durumu okur. Bir okuma sürüyorsa ona katılır; `fresh` ise (işlem sonrası)
   * süren okumanın bitmesini bekleyip işlemden sonra başlayan yeni bir okuma yapar.
   */
  const readState = useCallback(async (fresh: boolean): Promise<boolean> => {
    if (inFlight.current) {
      const ongoing = inFlight.current;
      if (!fresh) return ongoing;
      await ongoing.catch(() => false);
    }
    const run = readOnce();
    inFlight.current = run;
    try {
      return await run;
    } finally {
      if (inFlight.current === run) inFlight.current = null;
    }
  }, [readOnce]);

  const readHealth = useCallback(async () => {
    const result = await getHealth();
    if (!mounted.current) return;
    if (result.ok) {
      setHealth(result.data);
      setHealthError(false);
    } else {
      setHealthError(true);
    }
  }, []);

  // Otomatik yoklama: sekme gizliyken durur, görünür olunca hemen okur.
  useEffect(() => {
    mounted.current = true;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const schedule = () => {
      clearTimeout(timer);
      if (!stopped && !document.hidden) timer = setTimeout(tick, API_CONFIG.POLL_INTERVAL_MS);
    };
    async function tick() {
      await readState(false);
      schedule();
    }
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timer);
      else void tick();
    };

    // İlk okuma efekt gövdesinden değil, zamanlayıcı geri çağrısından başlar.
    const start = setTimeout(() => {
      void readHealth();
      void tick();
    }, 0);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      mounted.current = false;
      clearTimeout(start);
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [readState, readHealth]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([readState(true), readHealth()]);
    if (mounted.current) setRefreshing(false);
  }, [readState, readHealth]);

  const mutate = useCallback(async <T,>(kind: MutationKind, call: () => Promise<ApiResult<T>>): Promise<MutationOutcome<T>> => {
    if (pendingRef.current) return { ok: false, kind: "busy", message: "Önceki işlem sürüyor." };
    pendingRef.current = true;
    setPending(kind);
    try {
      const result = await call();
      if (!result.ok) {
        // Ağ/zaman aşımında sonuç belirsizdir: otomatik tekrar yok, yalnızca durum yeniden okunur.
        if (result.kind === "network" || result.kind === "timeout") await readState(true);
        return { ok: false, kind: result.kind, message: result.message };
      }
      const refreshed = await readState(true);
      return { ok: true, data: result.data, refreshed };
    } finally {
      pendingRef.current = false;
      if (mounted.current) setPending(null);
    }
  }, [readState]);

  const scan = useCallback((input: ScanInput) => {
    const body: ScanRequest = { request_id: newRequestId(), plate: input.plate, confidence: input.confidence, fault: input.fault };
    // Sonuç belirsiz kalırsa aynı kimlik ve yükle tekrar edilebilsin diye önce saklanır.
    setLastScan(body);
    return mutate("scan", () => postScan(body));
  }, [mutate]);

  const replay = useCallback(async (): Promise<MutationOutcome<ScanResult>> => {
    if (!lastScan) return { ok: false, kind: "busy", message: "Tekrarlanacak gözlem yok." };
    return mutate("replay", () => postScan(lastScan));
  }, [lastScan, mutate]);

  const clear = useCallback(() => mutate("clear", postClear), [mutate]);
  const addPlate = useCallback((plate: string) => mutate("add", () => postAddPlate(plate)), [mutate]);
  const removePlate = useCallback((plate: string) => mutate("remove", () => postRemovePlate(plate)), [mutate]);
  const setSystemEnabled = useCallback((enabled: boolean) => mutate("system", () => postSystem(enabled)), [mutate]);

  return {
    snapshot,
    readStatus,
    readError,
    fetchedAt,
    health,
    healthError,
    refreshing,
    pending,
    canMutate: readStatus === "ok" && pending === null,
    lastScan,
    refresh,
    scan,
    replay,
    clear,
    addPlate,
    removePlate,
    setSystemEnabled,
  };
}
