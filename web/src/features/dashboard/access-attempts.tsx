"use client";

import { useMemo, useState } from "react";
import { Icon } from "../../components/icon";
import { Card } from "../../components/ui/card";
import { LoadingBlock, UnavailableBlock } from "../../components/ui/feedback";
import { DECISIONS, type Decision, type StateSnapshot } from "../../lib/api/types";
import { DecisionBadge } from "./decision-badge";
import { actionLabel, browserTimeZone, DECISION_LABELS, formatConfidence, formatDateTime, formatTime, reasonLabel, SOURCE_LABELS } from "./labels";
import { filterEvents, type DecisionFilter } from "./selectors";
import type { ReadStatus } from "./use-dashboard";

const INITIAL_ROWS = 10;

interface Props {
  snapshot: StateSnapshot | null;
  readStatus: ReadStatus;
}

export function AccessAttempts({ snapshot, readStatus }: Props) {
  const [query, setQuery] = useState("");
  const [decision, setDecision] = useState<DecisionFilter>("all");
  const [showAll, setShowAll] = useState(false);

  const events = useMemo(() => snapshot?.events ?? [], [snapshot]);
  const filtered = useMemo(() => filterEvents(events, query, decision), [events, query, decision]);
  const visible = showAll ? filtered : filtered.slice(0, INITIAL_ROWS);
  const filtering = query !== "" || decision !== "all";

  function resetFilters() {
    setQuery("");
    setDecision("all");
  }

  return (
    <Card id="erisim-denemeleri" titleId="records-title" className="records-card">
      <div className="card-heading">
        <div><span className="eyebrow">Kayıtlar</span><h2 id="records-title">Erişim Denemeleri</h2></div>
        <span className="section-symbol"><Icon name="records" /></span>
      </div>
      {!snapshot ? (
        readStatus === "loading" ? <LoadingBlock /> : <UnavailableBlock>Kayıt verileri alınamadı.</UnavailableBlock>
      ) : events.length === 0 ? (
        <div className="wide-placeholder">
          <p className="placeholder-title">Henüz erişim denemesi yok.</p>
          <p className="text-secondary">Araç kameraya yaklaşınca ya da seri monitörde c komutuyla kayıt oluşur.</p>
        </div>
      ) : (
        <>
          <div className="filter-bar">
            <div className="form-field">
              <label htmlFor="records-search">Yüklü kayıtlarda plaka ara</label>
              <input id="records-search" type="search" value={query} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="records-decision">Karar</label>
              <select id="records-decision" value={decision} onChange={(e) => setDecision(e.target.value as DecisionFilter)}>
                <option value="all">Tümü</option>
                {DECISIONS.map((d: Decision) => <option key={d} value={d}>{DECISION_LABELS[d]}</option>)}
              </select>
            </div>
            {filtering && <button type="button" className="secondary-button" onClick={resetFilters}>Temizle</button>}
          </div>
          <p className="text-caption text-secondary" role="status" aria-live="polite">
            {filtered.length} / {events.length} yüklü kayıt eşleşiyor. Özetler ve dağılım filtresiz pencereyi gösterir.
          </p>
          {filtered.length === 0 ? (
            <div className="wide-placeholder">
              <p className="placeholder-title">Filtreye uygun kayıt yok.</p>
              <button type="button" className="secondary-button" onClick={resetFilters}>Filtreyi temizle</button>
            </div>
          ) : (
            <div className="table-scroll" role="region" aria-labelledby="records-caption" tabIndex={0}>
              <table className="records-table">
                <caption id="records-caption">
                  Yüklenen son {events.length} erişim denemesi. Saatler {browserTimeZone()} saat diliminde.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Zaman</th>
                    <th scope="col">Kaynak</th>
                    <th scope="col">Plaka</th>
                    <th scope="col">Güven</th>
                    <th scope="col">Karar</th>
                    <th scope="col">Neden</th>
                    <th scope="col">Sanal hareket</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((event) => (
                    <tr key={event.id}>
                      <td><time dateTime={event.createdAt} title={formatDateTime(event.createdAt)}>{formatTime(event.createdAt)}</time></td>
                      <td>{SOURCE_LABELS[event.source]}</td>
                      <td className="plate-text">{event.plate || "—"}</td>
                      <td>{formatConfidence(event.confidence)}</td>
                      <td><DecisionBadge decision={event.decision} /></td>
                      <td>{reasonLabel(event.reason)}</td>
                      <td>{actionLabel(event)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filtered.length > INITIAL_ROWS && (
            <button type="button" className="secondary-button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
              {showAll ? `İlk ${INITIAL_ROWS} kaydı göster` : `Yüklenenlerin tümünü göster (${filtered.length})`}
            </button>
          )}
        </>
      )}
    </Card>
  );
}
