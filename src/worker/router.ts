/**
 * Minimal zero-dependency HTTP router for Cloudflare Workers.
 * Supports path params like /api/opportunities/:id.
 */
export type Handler = (ctx: RouteContext) => Promise<Response> | Response;

export interface RouteContext {
  req: Request;
  params: Record<string, string>;
  url: URL;
  env: Env;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  execCtx: any; // ExecutionContext
}

export interface Route {
  method: string;
  pattern: RegExp;
  paramNames: string[];
  handler: Handler;
}

export class Router {
  private routes: Route[] = [];

  add(method: string, path: string, handler: Handler): this {
    const paramNames: string[] = [];
    const regexStr = path
      .split("/")
      .map((seg) => {
        if (seg.startsWith(":")) {
          paramNames.push(seg.slice(1));
          return "([^/]+)";
        }
        return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("/");
    this.routes.push({
      method,
      pattern: new RegExp(`^${regexStr}/?$`),
      paramNames,
      handler,
    });
    return this;
  }

  get(path: string, handler: Handler) { return this.add("GET", path, handler); }
  post(path: string, handler: Handler) { return this.add("POST", path, handler); }
  put(path: string, handler: Handler) { return this.add("PUT", path, handler); }
  delete(path: string, handler: Handler) { return this.add("DELETE", path, handler); }

  match(method: string, pathname: string): { handler: Handler; params: Record<string, string> } | null {
    for (const r of this.routes) {
      if (r.method !== method) continue;
      const m = r.pattern.exec(pathname);
      if (m) {
        const params: Record<string, string> = {};
        r.paramNames.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); });
        return { handler: r.handler, params };
      }
    }
    return null;
  }
}
