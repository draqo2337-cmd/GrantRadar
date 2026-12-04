/** Adapter registry — single place to enumerate implemented adapters. */
import type { Adapter } from "./types";
import { ErasmusMundusAdapter } from "./erasmusMundus";
import { AustraliaAwardsAdapter } from "./australiaAwards";
import { DaadAdapter } from "./daad";
import { CheveningAdapter } from "./chevening";
import { MextAdapter } from "./mext";
import { GksAdapter } from "./gks";
import { NufficAdapter } from "./nuffic";

export const ADAPTERS: Record<string, Adapter> = {
  "Erasmus Mundus Joint Masters": new ErasmusMundusAdapter(),
  "Australia Awards Scholarships": new AustraliaAwardsAdapter(),
  "DAAD Scholarship Database": new DaadAdapter(),
  "Chevening Scholarships": new CheveningAdapter(),
  "MEXT Scholarship (Study in Japan)": new MextAdapter(),
  "Global Korea Scholarship (GKS)": new GksAdapter(),
  "Nuffic Scholarships (Study in Holland)": new NufficAdapter(),
};

export function adapterForSource(name: string): Adapter | null {
  return ADAPTERS[name] ?? null;
}
