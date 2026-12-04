import type { OpportunityPage } from "../types";
import { StatusBadge, DeadlineInfo } from "./StatusBadge";

export function OpportunityList({
  page, onPage, onSelect,
}: {
  page: OpportunityPage | null;
  onPage: (p: number) => void;
  onSelect: (id: number) => void;
}) {
  if (!page) return null;
  if (page.items.length === 0) {
    return (
      <div className="card" style={{ padding: "2rem", textAlign: "center" }}>
        <p style={{ color: "var(--gr-muted)" }}>No opportunities match your filters yet.</p>
        <p style={{ color: "var(--gr-muted)", fontSize: "0.875rem" }}>
          GrantRadar publishes records only after its discovery pipeline has run against
          registered sources. Try clearing filters or check back after the next scheduled run.
        </p>
      </div>
    );
  }
  const totalPages = Math.max(1, Math.ceil(page.total / page.per_page));
  return (
    <div>
      <p style={{ color: "var(--gr-muted)", fontSize: "0.875rem" }}>
        {page.total} record{page.total === 1 ? "" : "s"} · page {page.page} of {totalPages}
      </p>
      <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem" }}>
        {page.items.map((o) => (
          <li key={o.id} className="card" style={{ padding: "1rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
              <button
                onClick={() => onSelect(o.id)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left", color: "var(--gr-text)" }}
              >
                <strong>{o.title}</strong>
              </button>
              <StatusBadge status={o.lifecycle_status} />
            </div>
            <p style={{ color: "var(--gr-muted)", margin: "0.25rem 0", fontSize: "0.875rem" }}>
              {[o.provider, o.study_destination, o.study_level].filter(Boolean).join(" · ")}
            </p>
            <div style={{ fontSize: "0.875rem", display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
              <DeadlineInfo
                deadlineType={o.deadline_type}
                normalizedUtc={o.deadline_normalized_utc}
                originalText={o.deadline_original_text}
              />
              {o.official_info_url && (
                <a href={o.official_info_url} target="_blank" rel="noopener noreferrer">
                  Official source ↗
                </a>
              )}
              <span style={{ color: "var(--gr-muted)" }}>v{o.version}</span>
            </div>
          </li>
        ))}
      </ul>
      {totalPages > 1 && (
        <nav aria-label="Pagination" style={{ display: "flex", gap: "0.5rem", marginTop: "1rem", justifyContent: "center" }}>
          <button className="card" disabled={page.page <= 1} onClick={() => onPage(page.page - 1)} style={{ padding: "0.4rem 0.8rem", cursor: page.page <= 1 ? "default" : "pointer" }}>
            ← Prev
          </button>
          <button className="card" disabled={page.page >= totalPages} onClick={() => onPage(page.page + 1)} style={{ padding: "0.4rem 0.8rem", cursor: page.page >= totalPages ? "default" : "pointer" }}>
            Next →
          </button>
        </nav>
      )}
    </div>
  );
}
