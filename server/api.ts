import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  createHash,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import {
  execute,
  interval,
  order,
  job,
  uid,
  schema,
  bounded,
  action,
  nodeSchema,
  services,
  type Flow,
  type Run,
} from "../src/engine.ts";
import { templates } from "../src/templates.ts";
const db = new DatabaseSync(process.env.DB || "forge.sqlite");
db.exec(readFileSync(new URL("001.sql", import.meta.url), "utf8"));
const sql = (q: string) => db.prepare(q);
const token = () => randomBytes(32).toString("hex");
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const derive = (password: string, salt: string) =>
  scryptSync(password, salt, 64, {
    N: 131072,
    maxmem: 192 * 1024 * 1024,
  }).toString("hex");
const controllers = new Map<string, AbortController>();
function save(r: Run) {
  sql("UPDATE runs SET body=?,status=? WHERE id=?").run(
    JSON.stringify(r),
    r.status,
    r.id,
  );
}
for (const row of sql("SELECT body FROM runs WHERE status='Running'").all())
  save({
    ...JSON.parse(String(row.body)),
    status: "Failed",
    error: "Server interrupted",
  });
function enqueue(
  owner: string,
  f: Flow,
  input: unknown,
  key: string | null = null,
) {
  order(f);
  const r = job(f, bounded(input, 12000));
  const inserted = sql("INSERT OR IGNORE INTO runs VALUES(?,?,?,?,?,?)").run(
    r.id,
    owner,
    r.start,
    r.status,
    JSON.stringify(r),
    key,
  );
  return inserted.changes
    ? r
    : (JSON.parse(
        String(
          sql("SELECT body FROM runs WHERE owner=? AND dedupe=?").get(
            owner,
            key,
          )?.body,
        ),
      ) as Run);
}
async function worker() {
  if (controllers.size >= 3) return;
  const row = sql(
    "SELECT body FROM runs WHERE status='Pending' ORDER BY started LIMIT 1",
  ).get();
  if (!row) return;
  const r: Run = JSON.parse(String(row.body)),
    a = new AbortController();
  controllers.set(r.id, a);
  try {
    r.status = "Running";
    save(r);
    await execute(r, a.signal, (x) => {
      if (x.status === "Running") save(x);
    });
    db.exec("BEGIN");
    try {
      save(r);
      if (r.status === "Successful")
        for (const s of r.steps) {
          const k = r.flow.nodes.find((n) => n.id === s.id)?.type;
          if (
            k &&
            ["Notify", "Record"].includes(k) &&
            s.status === "Successful"
          )
            sql("INSERT INTO effects VALUES(?,?,?,?)").run(
              uid(),
              r.id,
              k,
              JSON.stringify(s.output),
            );
        }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  } catch {
    r.status = "Failed";
    r.error = "Storage error";
    save(r);
  } finally {
    controllers.delete(r.id);
  }
}
setInterval(() => void worker(), 120);
setInterval(() => {
  const now = Date.now();
  for (const row of sql("SELECT * FROM flows WHERE due<=? LIMIT 10").all(now)) {
    const f: Flow = JSON.parse(String(row.body));
    const delay = interval(f.nodes.find((n) => n.type === "Schedule")!);
    enqueue(
      String(row.owner),
      f,
      JSON.parse(f.sample),
      "timer:" + f.id + ":" + row.due,
    );
    sql("UPDATE flows SET due=? WHERE id=?").run(now + delay, f.id);
  }
  sql("DELETE FROM sessions WHERE expiry<?").run(now);
}, 3000);
const port = Number(process.env.PORT || 4080);
const rates = new Map<string, number>();
setInterval(() => rates.clear(), 60000);
function requireOk(ok: unknown, message = "Not found", code = 404): asserts ok {
  if (!ok) throw Object.assign(Error(message), { code });
}
createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; connect-src 'self' https://api.github.com https://api.open-meteo.com https://jsonplaceholder.typicode.com",
  );
  const send = (data: unknown, code = 200) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };
  try {
    const url = new URL(req.url!, "http://localhost"),
      path = url.pathname,
      method = req.method,
      post = method === "POST";
    requireOk(
      ["localhost:" + port, "127.0.0.1:" + port].includes(
        req.headers.host || "",
      ),
      "Host denied",
      403,
    );
    if (!path.startsWith("/api/")) {
      requireOk(
        path === "/" ||
          path === "/logo.svg" ||
          /^\/assets\/[\w.-]+\.(js|css|woff2)$/.test(path),
      );
      const file = path === "/" ? "/index.html" : path;
      res.setHeader(
        "Content-Type",
        file.endsWith("js")
          ? "text/javascript"
          : file.endsWith("css")
            ? "text/css"
            : file.endsWith("svg")
              ? "image/svg+xml"
              : file.endsWith("woff2")
                ? "font/woff2"
                : "text/html",
      );
      return res.end(
        file === "/index.html" && process.env.DEMO !== "1"
          ? readFileSync("dist" + file, "utf8").replace(
              'data-mode="demo"',
              'data-mode="server"',
            )
          : readFileSync("dist" + file),
      );
    }
    const [, , group, id, op] = path.split("/");
    const auth = ["register", "login", "reset"].includes(group);
    const key = req.socket.remoteAddress + (auth ? "auth" : "api"),
      count = (rates.get(key) || 0) + 1;
    rates.set(key, count);
    requireOk(count <= (auth ? 12 : 500), "Slow down", 429);
    if (method !== "GET") {
      requireOk(
        !req.headers.origin ||
          req.headers.origin === "http://" + req.headers.host,
        "Origin denied",
        403,
      );
      requireOk(
        req.headers["content-type"] === "application/json",
        "Use application/json",
        415,
      );
    }
    let raw = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      raw += part;
      requireOk(raw.length < 100000, "Too large", 413);
    }
    const b = JSON.parse(raw || "{}");
    requireOk(b && typeof b === "object", "Object required", 400);
    if (group === "health") return send({ ok: true });
    if (group === "templates") return send(templates);
    if (group === "integrations") return send(services);
    if (post && auth) {
      const email = z.email().max(254).parse(b.email).toLowerCase(),
        password = z.string().min(12).max(128).parse(b.password);
      const u = sql("SELECT * FROM users WHERE email=?").get(email);
      const owner = String(u?.id || uid()),
        digest = derive(password, owner),
        recovery = token();
      if (group === "register") {
        requireOk(!u, "Already registered", 409);
        sql("INSERT INTO users VALUES(?,?,?,?)").run(
          owner,
          email,
          digest,
          hash(recovery),
        );
      } else if (group === "reset") {
        requireOk(
          u && hash(String(b.recovery)) === u.recovery,
          "Invalid recovery code",
          403,
        );
        sql("UPDATE users SET password=?, recovery=? WHERE id=?").run(
          digest,
          hash(recovery),
          owner,
        );
        sql("DELETE FROM sessions WHERE owner=?").run(owner);
      } else
        requireOk(
          u &&
            timingSafeEqual(
              Buffer.from(digest),
              Buffer.from(String(u.password)),
            ),
          "Invalid login",
          401,
        );
      const sid = token();
      sql("INSERT INTO sessions VALUES(?,?,?)").run(
        hash(sid),
        owner,
        Date.now() + 86400000,
      );
      res.setHeader(
        "Set-Cookie",
        "sid=" + sid + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400",
      );
      return send({
        email,
        recovery: group === "login" ? undefined : recovery,
      });
    }
    if (post && group === "hooks" && id) {
      const row = sql("SELECT * FROM flows WHERE id=? AND secret=?").get(
        id,
        hash(req.headers.authorization || ""),
      );
      requireOk(row);
      const f: Flow = JSON.parse(String(row.body));
      requireOk(
        f.active && f.nodes.some((n) => ["Webhook", "Form"].includes(n.type)),
      );
      const key = req.headers["idempotency-key"];
      const r = enqueue(
        String(row.owner),
        f,
        b,
        key ? "hook:" + id + ":" + hash(String(key)) : null,
      );
      if (!f.nodes.some((n) => n.type === "Respond"))
        return send({ id: r.id }, 202);
      for (let i = 0; i < 220; i++) {
        await new Promise((ok) => setTimeout(ok, 100));
        const done: Run = JSON.parse(
          String(sql("SELECT body FROM runs WHERE id=?").get(r.id)?.body),
        );
        if (done.status === "Successful")
          return send(
            done.steps.find(
              (s) =>
                s.status === "Successful" &&
                f.nodes.find((n) => n.id === s.id)?.type === "Respond",
            )?.output ?? { id: r.id },
          );
        if (["Cancelled", "Failed"].includes(done.status))
          return send({ error: "Run failed" }, 422);
      }
      return send({ id: r.id }, 202);
    }
    const session = hash(
      req.headers.cookie?.match(/(?:^|; )sid=([a-f0-9]+)/)?.[1] || "",
    );
    const user = sql(
      "SELECT owner,email FROM sessions JOIN users ON owner=users.id WHERE hash=? AND expiry>?",
    ).get(session, Date.now());
    requireOk(user, "Sign in", 401);
    const owner = String(user.owner);
    if (group === "me") return send({ email: user.email });
    if (post && group === "logout") {
      sql("DELETE FROM sessions WHERE hash=?").run(session);
      res.setHeader("Set-Cookie", "sid=; Path=/; Max-Age=0");
      return send({ ok: true });
    }
    if (post && group === "validate")
      return send({ order: order(b).map((n) => n.id) });
    if (post && group === "test")
      return send(
        await action(
          nodeSchema.parse(b.node),
          b.input,
          { trigger: b.input, previous: b.input, steps: {} },
          new AbortController().signal,
        ),
      );
    if (group === "stats")
      return send(
        sql(
          "SELECT status,count(*) AS total FROM runs WHERE owner=? GROUP BY status",
        ).all(owner),
      );
    if (group === "effects")
      return send(
        sql(
          "SELECT kind,effects.body FROM effects JOIN runs ON runs.id=effects.run WHERE owner=? ORDER BY started DESC LIMIT 100",
        ).all(owner),
      );
    requireOk(["flows", "runs"].includes(group));
    if (!id && method === "GET")
      return send(
        sql(
          "SELECT body FROM " +
            group +
            " WHERE owner=? ORDER BY rowid DESC LIMIT 100 OFFSET ?",
        )
          .all(
            owner,
            z.coerce
              .number()
              .int()
              .nonnegative()
              .parse(url.searchParams.get("offset") || 0),
          )
          .map((x) => JSON.parse(String(x.body))),
      );
    if (group === "flows" && post && !id) {
      const f = schema.parse({
        ...b,
        id: uid(),
        active: false,
        updated: Date.now(),
      });
      order(f, false);
      sql("INSERT INTO flows(id,owner,body) VALUES(?,?,?)").run(
        f.id,
        owner,
        JSON.stringify(f),
      );
      return send(f, 201);
    }
    requireOk(id);
    const row = sql(
      "SELECT body FROM " + group + " WHERE id=? AND owner=?",
    ).get(id, owner);
    requireOk(row);
    const data = JSON.parse(String(row.body));
    if (group === "flows" && op === "versions") {
      if (method === "GET")
        return send(
          sql(
            "SELECT id,name,created,body FROM versions WHERE flow=? ORDER BY created DESC",
          )
            .all(id)
            .map((v) => ({ ...v, body: JSON.parse(String(v.body)) })),
        );
      if (post) {
        const name = z.string().trim().min(1).max(60).parse(b.name);
        requireOk(
          Number(
            sql("SELECT count(*) AS n FROM versions WHERE flow=?").get(id)?.n,
          ) < 20,
          "Remove a version first",
          409,
        );
        const v = { id: uid(), name, created: Date.now(), body: data };
        sql("INSERT INTO versions VALUES(?,?,?,?,?)").run(
          v.id,
          id,
          name,
          v.created,
          JSON.stringify(data),
        );
        return send(v, 201);
      }
      if (method === "DELETE") {
        requireOk(
          sql("DELETE FROM versions WHERE flow=? AND id=?").run(
            id,
            z.string().parse(b.id),
          ).changes,
        );
        return send({ ok: true });
      }
      requireOk(false);
    }
    if (method === "GET") return send(op === "logs" ? data.steps : data);
    if (group === "flows") {
      if (method === "DELETE") {
        sql("DELETE FROM flows WHERE id=? AND owner=?").run(id, owner);
        return send({ ok: true });
      }
      if (post && op === "key") {
        const secret = token();
        sql("UPDATE flows SET secret=? WHERE id=?").run(
          hash("Bearer " + secret),
          id,
        );
        return send({ secret });
      }
      if (post && op === "run") return send(enqueue(owner, data, b.input), 202);
      if (post && op === "duplicate") {
        const f = { ...data, id: uid(), active: false };
        sql("INSERT INTO flows(id,owner,body) VALUES(?,?,?)").run(
          f.id,
          owner,
          JSON.stringify(f),
        );
        return send(f, 201);
      }
      if (method === "PUT") {
        const f = schema.parse({ ...b, id, updated: Date.now() });
        order(f, f.active);
        const timer = f.nodes.find((n) => n.type === "Schedule");
        const due = f.active && timer ? Date.now() + interval(timer) : null;
        if (due) bounded(JSON.parse(f.sample), 12000);
        sql("UPDATE flows SET body=?,due=? WHERE id=? AND owner=?").run(
          JSON.stringify(f),
          due,
          id,
          owner,
        );
        return send(f);
      }
    } else if (post) {
      if (op === "retry" && data.status === "Failed")
        return send(enqueue(owner, data.flow, data.input), 202);
      if (op === "cancel") {
        controllers.get(id)?.abort();
        if (data.status === "Pending") {
          data.status = "Cancelled";
          save(data);
        }
        return send({ ok: true });
      }
    }
    requireOk(false);
  } catch (e) {
    const err = e as Error & { code?: number };
    send(
      {
        error:
          e instanceof z.ZodError
            ? e.issues[0].message
            : typeof err.code === "string"
              ? "Storage unavailable"
              : err.message?.slice(0, 180),
      },
      typeof err.code === "number" ? err.code : 400,
    );
  }
}).listen(port, "127.0.0.1", () =>
  console.log("FlowForge http://127.0.0.1:" + port),
);
