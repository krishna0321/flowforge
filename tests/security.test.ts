import { spawn } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { route } from "../src/templates.ts";
import { importBatch } from "../src/engine.ts";
import { inspectData, safeError } from "../src/privacy.ts";
import { enforceRoute } from "../server/policy.ts";
test("only defined HTTP operations reach handlers", () => {
  enforceRoute("/api/flows/abc/key", "DELETE");
  assert.throws(() => enforceRoute("/api/flows/abc/run", "DELETE"), /Method/);
  assert.throws(
    () => enforceRoute("/api/flows/abc/key/extra", "POST"),
    /Not found/,
  );
  assert.throws(
    () => enforceRoute("/api/flows/abc/unknown", "DELETE"),
    /Not found/,
  );
});
test("credential checks include nested samples and reserved keys", () => {
  for (const value of [
    { client_secret: "example" },
    { field: "API Key" },
    { sample: JSON.stringify({ nested: [{ accessToken: "example" }] }) },
    { name: "Bearer fictional-example" },
  ])
    assert.throws(() => inspectData(value), /credential/);
  assert.throws(() => inspectData(JSON.parse('{"prototype":1}')), /Reserved/);
  assert.equal(
    safeError(new SyntaxError("fictional private text")),
    "Invalid JSON. Check the input and mappings.",
  );
  inspectData({ amount: 400, category: "invoice" });
});
test("restoring templates creates fresh, inactive copies and checks every graph", () => {
  const f = { ...route(), active: true };
  const copies = importBatch([f, f]);
  assert.equal(new Set([f.id, ...copies.map((c) => c.id)]).size, 3);
  assert.ok(copies.every((c) => !c.active));
  assert.throws(() => importBatch([f, { ...f, sample: "{" }]));
  assert.throws(() =>
    importBatch([f, { ...f, edges: [...f.edges, ...f.edges] }]),
  );
  assert.throws(() => importBatch(Array(101).fill(f)));
});
test(
  "account privacy, session invalidation, webhook rotation and transactional restore",
  { timeout: 20000 },
  async (t) => {
    const child = spawn(process.execPath, ["server/api.ts"], {
      env: { ...process.env, PORT: "4899", DB: ":memory:" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(() => {
      child.kill();
    });
    await once(child.stdout, "data");
    async function send(
      path: string,
      status: number,
      cookie = "",
      body?: unknown,
      method = body === undefined ? "GET" : "POST",
      headers = {},
    ) {
      const res = await fetch("http://127.0.0.1:4899/api/" + path, {
        method,
        headers: { cookie, "content-type": "application/json", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });
      const data = await res.json();
      assert.equal(res.status, status, path + " " + (data.error ?? ""));
      return {
        data,
        headers: res.headers,
        cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "",
      };
    }
    const a = { email: "privacy@example.test", password: crypto.randomUUID() };
    const first = await send("register", 200, "", a);
    const c = first.cookie;
    for (const flag of ["HttpOnly", "SameSite=Strict", "Path=/api"])
      assert.ok(first.headers.get("set-cookie")?.includes(flag));
    assert.equal(first.headers.get("cache-control"), "no-store");
    assert.equal(first.headers.get("x-frame-options"), "DENY");
    assert.match(
      first.headers.get("content-security-policy") ?? "",
      /frame-ancestors 'none'/,
    );
    const second = await send("login", 200, "", a);
    const other = await send("register", 200, "", {
      ...a,
      email: "different@example.test",
    });
    assert.equal((await send("security", 200, c)).data.sessions, 2);
    assert.equal((await send("logout-others", 200, c, {})).data.revoked, 1);
    await send("me", 401, second.cookie);
    await send("me", 200, other.cookie);
    await send("flows", 403, c, {}, "POST", { origin: "https://example.test" });
    await send("flows", 415, c, {}, "POST", { "content-type": "text/plain" });
    await send("flows", 413, c, { name: "₹".repeat(34000) });
    assert.doesNotMatch(
      (await send("flows", 400, c, "invalid-example")).data.error,
      /invalid-example/,
    );
    await send("flows", 400, c, {
      ...route(),
      sample: '{"password":"fictional"}',
    });
    await send("import", 400, c, {
      flows: [route(), { ...route(), sample: "{" }],
    });
    assert.equal((await send("flows", 200, c)).data.length, 0);
    const [f] = (
      await send("import", 201, c, { flows: [{ ...route(), active: true }] })
    ).data;
    assert.equal(f.active, false);
    const p = "flows/" + f.id,
      k = p + "/key";
    await send(p, 200, c, { ...f, active: true }, "PUT");
    const key = async () => (await send(k, 200, c, {})).data.secret;
    const hook = (secret: string, status: number) =>
      send("hooks/" + f.id, status, "", { amount: 123 }, "POST", {
        authorization: "Bearer " + secret,
      });
    const old = await key(),
      current = await key();
    assert.deepEqual((await send("security", 200, c)).data.keys, [
      { id: f.id, name: f.name },
    ]);
    assert.deepEqual((await send("security", 200, other.cookie)).data.keys, []);
    await send(k, 404, other.cookie, {}, "DELETE");
    await hook(old, 404);
    await hook(current, 202);
    for (let i = 0; i < 30; i++) {
      if ((await send("effects", 200, c)).data.length) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    const confirmation = { confirm: "clear-completed" };
    await send("history", 400, c, {}, "DELETE");
    assert.equal(
      (await send("history", 200, other.cookie, confirmation, "DELETE")).data
        .removed,
      0,
    );
    assert.equal((await send("effects", 200, c)).data.length, 1);
    assert.equal(
      (await send("history", 200, c, confirmation, "DELETE")).data.removed,
      1,
    );
    assert.deepEqual((await send("effects", 200, c)).data, []);
    assert.deepEqual((await send("runs", 200, c)).data, []);
    await send(k, 200, c, {}, "DELETE");
    await hook(current, 404);
    await send(p, 200, c);
    assert.deepEqual((await send("security", 200, c)).data.keys, []);
  },
);
