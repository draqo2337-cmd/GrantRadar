import { useState } from "react";
import type { Opportunity, OpportunityPage, Stats } from "../types";
import { useApi } from "../hooks";
import { OpportunityList } from "../components/OpportunityList";
import { DetailDrawer } from "../components/DetailDrawer";

const LEVELS = ["undergraduate", "masters", "phd", "postdoctoral", "research", "exchange"];

export function DiscoveryPage() {
  const [q, setQ] = useState("");
  const [level, setLevel] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (level) params.set("level", level);
  if (status) params.set("status", status);
  params.set("page", String(page));
  const { data, error, loading } = useApi<OpportunityPage>(`/api/opportunities?${params.toString()}`);
  const { data: stats } = useApi<Stats>("/api/stats");
  const { data: detail } = useApi<Opportunity>(selectedId ? `/api/opportunities/${selectedId}` : null);

  const hasFilters = q || level || status;

  return (
    <div>
      <section style={{ textAlign: "center", padding: "2.5rem 1rem 1.5rem" }}>
        <h1 style={{ fontSize: "2rem", margin: "0 0 0.5rem" }}>Never Miss an Opportunity.</h1>
        <p style={{ color: "var(--gr-muted)", maxWidth: "42rem", margin: "0 auto" }}>
          GrantRadar discovers scholarship and funding opportunities from authoritative sources,
          preserves evidence, and tracks changes — so you can evaluate opportunities with confidence.
        </p>
        {stats && (
          <p style={{ color: "var(--gr-muted)", fontSize: "0.875rem", marginTop: "0.75rem" }}>
            {stats.total} opportunit{stats.total === 1 ? "y" : "ies"} indexed ·{" "}
            {stats.opportunities.verified ?? 0} verified · {stats.enabled_sources} sources monitored
          </p>
        )}
      </section>

      <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center", marginBottom: "1rem" }}>
        <label htmlFor="search" style={{ position: "absolute", left: -9999 }}>Search opportunities</label>
        <input
          id="search"
          type="search"
          placeholder="Search title, provider, destination…"
          value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1); }}
          className="card"
          style={{ padding: "0.5rem 0.75rem", minWidth: "240px", flex: 1, maxWidth: "400px" }}
        />
        <label htmlFor="f-level" className="sr-only">Study level</label>
        <select id="f-level" value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} className="card" style={{ padding: "0.5rem" }}>
          <option value="">All levels</option>
          {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
        <label htmlFor="f-status" style={{ position: "absolute", left: -9999 }}>Status</label>
        <select id="f-status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="card" style={{ padding: "0.5rem" }}>
          <option value="">Open records</option>
          <option value="verified">Verified only</option>
          <option value="unverified">Unverified</option>
          <option value="discovered">Discovered</option>
          <option value="expired">Expired</option>
        </select>
        {hasFilters && (
          <button
            className="card"
            onClick={() => { setQ(""); setLevel(""); setStatus(""); setPage(1); }}
            style={{ padding: "0.5rem 0.9rem", cursor: "pointer" }}
          >
            Clear all
          </button>
        )}
      </div>

      {loading && <p style={{ color: "var(--gr-muted)" }}>Loading…</p>}
      {error && <p role="alert" style={{ color: "var(--gr-error)" }}>Failed to load opportunities: {error}</p>}
      <OpportunityList page={data ?? null} onPage={setPage} onSelect={setSelectedId} />
      <DetailDrawer opportunity={detail ?? null} onClose={() => setSelectedId(null)} />

      <p style={{ color: "var(--gr-muted)", fontSize: "0.8rem", marginTop: "2rem", textAlign: "center" }}>
        GrantRadar does not guarantee eligibility, admission, or funding. Always confirm details on
        the official source. Unknown or ambiguous deadlines are displayed as unconfirmed.
      </p>
    </div>
  );
}
