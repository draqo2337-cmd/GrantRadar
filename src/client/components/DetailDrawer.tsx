import { useEffect, useRef } from "react";
import type { Opportunity } from "../types";
import { StatusBadge, DeadlineInfo } from "./StatusBadge";

/** Accessible detail drawer: semantic dialog, focus trap, Escape to close. */
export function DetailDrawer({
  opportunity, onClose,
}: { opportunity: Opportunity | null; onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!opportunity) return;
    previouslyFocused.current = document.activeElement as HTMLElement;
    const first = dialogRef.current?.querySelector<HTMLElement>(
      "button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
    );
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          "button, a[href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
        );
        if (focusables.length === 0) return;
        const firstEl = focusables[0];
        const lastEl = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previouslyFocused.current?.focus();
    };
  }, [opportunity, onClose]);

  if (!opportunity) return null;

  const field = (label: string, value: React.ReactNode) =>
    value ? (
      <div>
        <dt style={{ color: "var(--gr-muted)", fontSize: "0.75rem", textTransform: "uppercase" }}>{label}</dt>
        <dd style={{ margin: "0.125rem 0 0.75rem" }}>{value}</dd>
      </div>
    ) : null;

  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 50,
        display: "flex", justifyContent: "flex-end",
      }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="drawer-title"
        className="card"
        style={{
          width: "min(560px, 100%)", height: "100%", overflowY: "auto",
          borderRadius: 0, padding: "1.5rem",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: "1rem" }}>
          <h2 id="drawer-title" style={{ margin: 0, fontSize: "1.25rem" }}>{opportunity.title}</h2>
          <button onClick={onClose} aria-label="Close details" className="card" style={{ padding: "0.25rem 0.6rem", cursor: "pointer" }}>✕</button>
        </div>
        <div style={{ margin: "0.5rem 0 1rem" }}>
          <StatusBadge status={opportunity.lifecycle_status} />
        </div>

        <dl>
          {field("Provider", opportunity.provider)}
          {field("Study destination", opportunity.study_destination)}
          {field("Provider country", opportunity.provider_country)}
          {field("Study level", opportunity.study_level)}
          {field("Opportunity type", opportunity.opportunity_type?.replaceAll("_", " "))}
          {field(
            "Disciplines",
            opportunity.disciplines.length ? opportunity.disciplines.join(", ") : null
          )}
          {field(
            "Funding components",
            opportunity.funding_components.length
              ? opportunity.funding_components.map((f) => f.component.replaceAll("_", " ")).join(", ")
              : null
          )}
          {field(
            "Deadline",
            <DeadlineInfo
              deadlineType={opportunity.deadline_type}
              normalizedUtc={opportunity.deadline_normalized_utc}
              originalText={opportunity.deadline_original_text}
            />
          )}
          {field("Last verified", opportunity.last_verified_at)}
          {field("Last checked", opportunity.last_checked_at)}
        </dl>

        {opportunity.official_info_url && (
          <p>
            <a href={opportunity.official_info_url} target="_blank" rel="noopener noreferrer">
              Official program link ↗
            </a>
          </p>
        )}
        {opportunity.official_apply_url && (
          <p>
            <a href={opportunity.official_apply_url} target="_blank" rel="noopener noreferrer">
              Official application link ↗
            </a>
          </p>
        )}

        {opportunity.evidence && opportunity.evidence.length > 0 && (
          <>
            <h3 style={{ fontSize: "1rem" }}>Evidence</h3>
            <ul style={{ fontSize: "0.875rem", paddingLeft: "1.25rem" }}>
              {opportunity.evidence.map((e, i) => (
                <li key={i}>
                  <a href={e.evidence_url} target="_blank" rel="noopener noreferrer">{e.evidence_url}</a>
                  <span style={{ color: "var(--gr-muted)" }}> — observed {e.observed_at}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        {opportunity.versions && opportunity.versions.length > 0 && (
          <>
            <h3 style={{ fontSize: "1rem" }}>Change history</h3>
            <ul style={{ fontSize: "0.875rem", paddingLeft: "1.25rem" }}>
              {opportunity.versions.map((v) => (
                <li key={v.version}>
                  <span className="mono">v{v.version}</span> — {v.change_reason}
                  {v.changed_fields.length > 0 && ` (${v.changed_fields.join(", ")})`} — {v.created_at}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
