/**
 * Static asset server replacing the Workers `ASSETS` binding.
 * Serves the built SPA from `dist/` with single-page-application fallback,
 * mirroring `not_found_handling = "single-page-application"` in wrangler.toml.
 */
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

async function isRegularFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

export function createStaticAssets(distDir: string): Fetcher {
  const root = resolve(distDir);

  const fetch = async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);
    const decoded = decodeURIComponent(pathname);
    const candidate = resolve(join(root, decoded));

    // Path traversal is impossible via a normalized URL, but never serve
    // anything that resolves outside the build directory.
    if (candidate !== root && !candidate.startsWith(root + sep)) {
      return new Response("Forbidden", { status: 403 });
    }

    // Exact file → serve it. Otherwise (no file extension) → SPA fallback.
    let file = candidate;
    let found = await isRegularFile(file);
    if (!found && !extname(decoded)) {
      file = join(root, "index.html");
      found = await isRegularFile(file);
    }
    if (!found) {
      return new Response("Not found", { status: 404 });
    }

    const ext = extname(file).toLowerCase();
    const hashed = ext === ".js" || ext === ".css" || ext === ".woff2" || ext === ".map";
    const headers: Record<string, string> = {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Cache-Control": ext === ".html"
        ? "no-cache"
        : hashed ? "public, max-age=31536000, immutable" : "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    };
    const body = await readFile(file);
    return new Response(new Uint8Array(body), { status: 200, headers });
  };

  return { fetch } as unknown as Fetcher;
}
