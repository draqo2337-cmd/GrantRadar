/**
 * End-to-end live pipeline proof (acceptance criteria 1–8):
 * live fetch (permitted source) → adapter parse → deadline classification →
 * dedupe fingerprint → persist to the real local D1 SQLite with evidence +
 * version history. Uses the actual project modules via esbuild bundling.
 * Usage: node scripts/e2e-nuffic-live.mjs
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url)) + "/..";

// Bundle the pipeline with esbuild (available through vite) to plain JS.
const tmp = mkdtempSync(path_join(tmpdir(), "gr-e2e-"));
function path_join(a, b) { return a + "/" + b; }

const entry = resolve(root, "scripts/e2e-entry.ts");
const outfile = resolve(tmp, "e2e-bundle.mjs");
execFileSync(
  "npx",
  ["esbuild", entry, "--bundle", "--format=esm", "--platform=node", `--outfile=${outfile}`, "--external:node:sqlite"],
  { cwd: root, stdio: "pipe", shell: process.platform === "win32" }
);

const { runE2E } = await import("file://" + outfile.replaceAll("\\", "/"));
await runE2E();
