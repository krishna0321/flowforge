import { scrypt } from "node:crypto";
import type { IncomingMessage } from "node:http";
export function requireOk(
  ok: unknown,
  message = "Not found",
  code = 404,
): asserts ok {
  if (!ok) throw Object.assign(Error(message), { code });
}
const routes: Record<string, string[]> = {
  GET: [
    "health",
    "me",
    "templates",
    "integrations",
    "stats",
    "effects",
    "flows",
    "runs",
    "flows/:id",
    "runs/:id",
    "flows/:id/versions",
    "runs/:id/logs",
    "security",
  ],
  POST: [
    "register",
    "login",
    "logout",
    "reset",
    "validate",
    "test",
    "flows",
    "flows/:id/versions",
    "flows/:id/key",
    "flows/:id/run",
    "flows/:id/duplicate",
    "runs/:id/retry",
    "runs/:id/cancel",
    "hooks/:id",
    "logout-others",
    "import",
  ],
  PUT: ["flows/:id"],
  DELETE: ["history", "flows/:id", "flows/:id/versions", "flows/:id/key"],
};
export function enforceRoute(path: string, method: string) {
  const parts = path.slice(5).split("/");
  if (parts.length > 1) {
    requireOk(/^[a-zA-Z0-9_-]{1,80}$/.test(parts[1]));
    parts[1] = ":id";
  }
  const key = parts.join("/");
  const allowed = Object.keys(routes).filter((m) => routes[m].includes(key));
  requireOk(allowed.length);
  requireOk(allowed.includes(method), "Method not allowed", 405);
}
export async function parseRequest(req: IncomingMessage) {
  const write = req.method !== "GET";
  if (write) {
    requireOk(
      !req.headers.origin ||
        req.headers.origin === "http://" + req.headers.host,
      "Origin denied",
      403,
    );
    requireOk(
      !req.headers["sec-fetch-site"] ||
        ["same-origin", "none"].includes(req.headers["sec-fetch-site"]),
      "Cross-site write denied",
      403,
    );
    requireOk(
      /^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
        req.headers["content-type"] ?? "",
      ),
      "Use application/json",
      415,
    );
  }
  const cap = write ? (req.url === "/api/import" ? 1000000 : 100000) : 0;
  requireOk(
    Number(req.headers["content-length"] ?? 0) <= cap,
    "Body too large",
    413,
  );
  let total = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    total += chunk.length;
    requireOk(total <= cap, "Body too large", 413);
    chunks.push(chunk);
  }
  const b = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  requireOk(
    b && typeof b === "object" && !Array.isArray(b),
    "JSON object required",
    400,
  );
  return b;
}
// Limit simultaneous memory-intensive password checks on a desktop host.
let hashing = 0;
export async function derive(password: string, salt: string) {
  requireOk(hashing < 2, "Authentication busy. Try again shortly.", 429);
  hashing++;
  try {
    return await new Promise<string>((ok, fail) =>
      scrypt(
        password,
        salt,
        64,
        { N: 131072, maxmem: 192 * 1024 * 1024 },
        (err, key) => (err ? fail(err) : ok(key.toString("hex"))),
      ),
    );
  } finally {
    hashing--;
  }
}
