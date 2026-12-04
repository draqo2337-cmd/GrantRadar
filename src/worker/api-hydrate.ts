/** Hydration helpers: convert raw DB rows into client-safe JSON shapes. */
import type { FundingComponent } from "../shared/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function parseJsonArray(value: unknown): string[] {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function parseFunding(value: unknown): FundingComponent[] {
  if (typeof value !== "string" || !value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function hydrateOpportunity(row: Row): Row {
  return {
    ...row,
    disciplines: parseJsonArray(row.disciplines),
    required_documents: parseJsonArray(row.required_documents),
    funding_components: parseFunding(row.funding_components),
    verification: typeof row.verification === "string"
      ? safeParse(row.verification)
      : row.verification ?? {},
  };
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return {};
  }
}
