import type { SourceRow } from "../types";
import { useApi } from "../hooks";

/** Basic admin/source health view (public MVP scope, PROJECT.md §3). */
export function SourcesPage() {
  const { data, error, loading } = useApi<{ items: SourceRow[] }>("/api/sources");

  return (
    <div>
      <h1 style={{ fontSize: "1.5rem" }}>Sources &amp; health</h1>
      <p style={{ color: "var(--gr-muted)" }}>
        Registry of official sources with adapter implementation status. Adapter statuses follow
        the project policy: implemented → fixture-tested → live-tested → operational.
      </p>
      {loading && <p style={{ color: "var(--gr-muted)" }}>Loading…</p>}
      {error && <p role="alert" style={{ color: "var(--gr-error)" }}>Failed to load sources: {error}</p>}
      {data && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.875rem" }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid var(--gr-border)" }}>
                <th style={{ padding: "0.5rem" }}>Source</th>
                <th style={{ padding: "0.5rem" }}>Country</th>
                <th style={{ padding: "0.5rem" }}>Type</th>
                <th style={{ padding: "0.5rem" }}>robots.txt</th>
                <th style={{ padding: "0.5rem" }}>Adapter status</th>
                <th style={{ padding: "0.5rem" }}>Last check</th>
                <th style={{ padding: "0.5rem" }}>Last HTTP</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} style={{ borderBottom: "1px solid var(--gr-border)" }}>
                  <td style={{ padding: "0.5rem" }}>
                    <strong>{s.name}</strong>
                    <br />
                    <span style={{ color: "var(--gr-muted)" }}>{s.domain}</span>
                  </td>
                  <td style={{ padding: "0.5rem" }}>{s.country}</td>
                  <td style={{ padding: "0.5rem" }}>{s.source_type}</td>
                  <td style={{ padding: "0.5rem" }}>{s.robots_reviewed ? "reviewed" : "not reviewed"}</td>
                  <td style={{ padding: "0.5rem" }}>
                    <span className="badge" style={{
                      color: s.adapter_status === "operational" ? "var(--gr-success)"
                        : s.adapter_status === "live_tested" ? "var(--gr-accent)"
                        : "var(--gr-urgency)",
                    }}>{s.adapter_status.replace("_", " ")}</span>
                  </td>
                  <td style={{ padding: "0.5rem" }} className="mono">{s.last_check_at ?? "never"}</td>
                  <td style={{ padding: "0.5rem" }} className="mono">{s.last_status_code ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <p style={{ color: "var(--gr-muted)", fontSize: "0.8rem", marginTop: "1rem" }}>
          Full job history, failed checks, and system events are available to authenticated
          administrators via the protected <code>/api/admin/*</code> endpoints.
        </p>
      )}
    </div>
  );
}
