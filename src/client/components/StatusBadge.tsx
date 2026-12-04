import type { LifecycleStatus } from "../types";

const STATUS_META: Record<LifecycleStatus, { label: string; style: React.CSSProperties }> = {
  verified: { label: "Verified", style: { color: "var(--gr-success)", borderColor: "var(--gr-success)" } },
  updated: { label: "Updated", style: { color: "var(--gr-accent)", borderColor: "var(--gr-accent)" } },
  discovered: { label: "Discovered", style: { color: "var(--gr-muted)", borderColor: "var(--gr-muted)" } },
  unverified: { label: "Unverified", style: { color: "var(--gr-urgency)", borderColor: "var(--gr-urgency)" } },
  expired: { label: "Expired", style: { color: "var(--gr-error)", borderColor: "var(--gr-error)" } },
  archived: { label: "Archived", style: { color: "var(--gr-muted)", borderColor: "var(--gr-muted)" } },
};

export function StatusBadge({ status }: { status: LifecycleStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.discovered;
  return (
    <span className="badge" style={meta.style} data-status={status}>
      {meta.label}
    </span>
  );
}

/** Deadline display per publication policy: unknown/ambiguous shown as unconfirmed. */
export function DeadlineInfo({
  deadlineType, normalizedUtc, originalText,
}: { deadlineType: string | null; normalizedUtc: string | null; originalText: string | null }) {
  if (deadlineType === "exact" && normalizedUtc) {
    const d = new Date(normalizedUtc);
    const now = new Date();
    const days = Math.ceil((d.getTime() - now.getTime()) / 86_400_000);
    if (days < 0) {
      return <span style={{ color: "var(--gr-error)" }}>Deadline passed ({normalizedUtc.slice(0, 10)})</span>;
    }
    if (days === 0) return <span style={{ color: "var(--gr-urgency)" }}>Deadline today</span>;
    return (
      <span className="mono" style={{ color: days <= 14 ? "var(--gr-urgency)" : undefined }}>
        {days} day{days === 1 ? "" : "s"} left · {normalizedUtc.slice(0, 10)}
      </span>
    );
  }
  const label =
    deadlineType === "rolling" ? "Rolling admissions"
    : deadlineType === "multiple_rounds" ? "Multiple rounds"
    : deadlineType === "not_announced" ? "Not yet announced"
    : deadlineType === "ambiguous" ? "Ambiguous — check official source"
    : "Unknown deadline";
  return (
    <span style={{ color: "var(--gr-urgency)" }} title={originalText ?? undefined}>
      ⚠ Unconfirmed deadline: {label}
      {originalText ? ` (“${originalText.slice(0, 80)}”)` : ""}
    </span>
  );
}
