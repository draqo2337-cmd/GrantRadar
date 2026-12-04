/**
 * D1-compatible database backed by a SQLite file (node:sqlite).
 *
 * Lets the unchanged Cloudflare Worker code run on Railway, where D1 bindings
 * do not exist. Implements exactly the D1 surface the project uses:
 * prepare().bind().first/all/run, plus batch().
 */
import { DatabaseSync } from "node:sqlite";

type Row = Record<string, unknown>;

function isSelect(sql: string): boolean {
  return /^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql);
}

/** node:sqlite accepts null / number / bigint / string / Buffer only. */
function coerce(value: unknown): unknown {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof ArrayBuffer) return Buffer.from(value);
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  return value;
}

class SqliteD1 {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA busy_timeout = 5000");
  }

  exec(sql: string): void {
    this.db.exec(sql);
  }

  prepare(sql: string): D1PreparedStatement {
    const db = this.db;
    const make = (params: unknown[]): D1PreparedStatement => {
      const meta = (changes: number, lastRowId: number) => ({
        changes,
        last_row_id: lastRowId,
        duration: 0,
        rows_read: 0,
        rows_written: changes,
        size_after: 0,
      });
      return {
        bind: (...more: unknown[]) => make([...params, ...more.map(coerce)]),
        first: async (column?: string) => {
          const row = db.prepare(sql).get(...(params as never[])) as Row | undefined;
          if (!row) return null;
          return column ? row[column] : row;
        },
        all: async () => {
          const results = db.prepare(sql).all(...(params as never[])) as Row[];
          return { success: true, results, meta: meta(0, 0) };
        },
        run: async () => {
          if (isSelect(sql)) {
            const results = db.prepare(sql).all(...(params as never[])) as Row[];
            return { success: true, results, meta: meta(0, 0) };
          }
          const info = db.prepare(sql).run(...(params as never[]));
          return {
            success: true,
            results: [] as Row[],
            meta: meta(Number(info.changes), Number(info.lastInsertRowid)),
          };
        },
        // Unused by the project, but part of the D1 statement shape.
        raw: async (options?: { columnNames?: boolean }) => {
          const stmt = db.prepare(sql);
          const rows = stmt.all(...(params as never[])) as Row[];
          return { columns: options?.columnNames ? Object.keys(rows[0] ?? {}) : [], rows };
        },
      } as unknown as D1PreparedStatement;
    };
    return make([]);
  }

  async batch(statements: D1PreparedStatement[]): Promise<D1Result[]> {
    this.db.exec("BEGIN");
    try {
      const out: D1Result[] = [];
      for (const s of statements) out.push(await s.run());
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
}

/** Create a D1-shaped binding over a SQLite file at `path`. */
export function createSqliteD1(path: string): { db: D1Database; raw: SqliteD1 } {
  const raw = new SqliteD1(path);
  return { db: raw as unknown as D1Database, raw };
}
