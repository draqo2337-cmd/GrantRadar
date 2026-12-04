import { useState } from "react";
import { useTheme } from "./hooks";
import { DiscoveryPage } from "./pages/Discovery";
import { SourcesPage } from "./pages/Sources";

type View = "discovery" | "sources";

const VIEWS: { id: View; label: string }[] = [
  { id: "discovery", label: "Discover" },
  { id: "sources", label: "Sources" },
];

export function App() {
  const [view, setView] = useState<View>("discovery");
  const { theme, toggle } = useTheme();

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <a href="#main" style={{ position: "absolute", left: -9999, top: 0 }}
         onFocus={(e) => { e.currentTarget.style.left = "0.5rem"; e.currentTarget.style.top = "0.5rem"; e.currentTarget.style.zIndex = "100"; e.currentTarget.style.background = "var(--gr-surface)"; e.currentTarget.style.padding = "0.5rem"; }}>
        Skip to content
      </a>
      <header style={{
        borderBottom: "1px solid var(--gr-border)", background: "var(--gr-surface)",
        position: "sticky", top: 0, zIndex: 10,
      }}>
        <div style={{ maxWidth: "72rem", margin: "0 auto", padding: "0.75rem 1rem", display: "flex", alignItems: "center", gap: "1.5rem", flexWrap: "wrap" }}>
          <span style={{ fontWeight: 700, fontSize: "1.05rem", color: "var(--gr-accent)" }}>
            ◉ GrantRadar
          </span>
          <nav aria-label="Primary">
            <ul style={{ display: "flex", gap: "0.25rem", listStyle: "none", margin: 0, padding: 0 }}>
              {VIEWS.map((v) => (
                <li key={v.id}>
                  <button
                    onClick={() => setView(v.id)}
                    aria-current={view === v.id ? "page" : undefined}
                    style={{
                      background: view === v.id ? "var(--gr-surface-2)" : "none",
                      border: "none", padding: "0.4rem 0.8rem", borderRadius: "0.5rem",
                      cursor: "pointer", color: "var(--gr-text)", fontWeight: view === v.id ? 600 : 400,
                    }}
                  >
                    {v.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div style={{ marginLeft: "auto", display: "flex", gap: "0.5rem", alignItems: "center" }}>
            <span className="badge" title="GrantRadar is in initial development. Discovery runs on a schedule against registered official sources." style={{ color: "var(--gr-muted)" }}>
              MVP
            </span>
            <button onClick={toggle} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} className="card" style={{ padding: "0.35rem 0.6rem", cursor: "pointer" }}>
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
          </div>
        </div>
      </header>

      <main id="main" style={{ maxWidth: "72rem", margin: "0 auto", padding: "1rem", width: "100%", boxSizing: "border-box", flex: 1 }}>
        {view === "discovery" ? <DiscoveryPage /> : <SourcesPage />}
      </main>

      <footer style={{ borderTop: "1px solid var(--gr-border)", padding: "1rem", textAlign: "center", color: "var(--gr-muted)", fontSize: "0.8rem" }}>
        GrantRadar — evidence-backed scholarship intelligence. Information may be incomplete or
        outdated; always verify on official sources.
      </footer>
    </div>
  );
}
