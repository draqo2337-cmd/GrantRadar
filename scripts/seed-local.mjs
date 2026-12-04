/**
 * Seeds the local D1 database (wrangler d1 execute --local --file) with the
 * source registry. Idempotent: INSERT OR IGNORE on the unique source name.
 * Usage: npm run db:seed:local
 */
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const jsonPath = path.join(root, "src", "worker", "seedSources.json");
const sources = JSON.parse(readFileSync(jsonPath, "utf8"));

const esc = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

const stmts = sources.map((s) => {
  const values = [s.name, s.domain, s.organization, s.country, s.category, s.source_type,
    s.access_method, s.endpoint_url, s.robots_reviewed, s.rate_limit_per_minute,
    s.adapter_status, s.notes].map(esc);
  return `INSERT OR IGNORE INTO sources (name, domain, organization, country, category, source_type, access_method, endpoint_url, robots_reviewed, rate_limit_per_minute, adapter_status, notes) VALUES (${values.join(", ")});`;
});

// Write SQL to a temp file to avoid shell quoting issues on Windows.
const tmp = mkdtempSync(path.join(tmpdir(), "grantradar-seed-"));
const sqlPath = path.join(tmp, "seed.sql");
writeFileSync(sqlPath, stmts.join("\n"), "utf8");

execFileSync("npx", ["wrangler", "d1", "execute", "grantradar-db", "--local", `--file=${sqlPath}`], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
console.log(`Seeded ${sources.length} sources (idempotent).`);
