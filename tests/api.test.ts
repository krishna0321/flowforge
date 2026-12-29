import { spawn } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { route } from "../src/templates.ts";
test("registration, isolation, CRUD, verified hooks, dedupe, history and recovery", async (t) => {
  const child = spawn(process.execPath, ["server/api.ts"], {
    env: { ...process.env, PORT: "4896", DB: ":memory:" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => {
    child.kill();
  });
  await once(child.stdout, "data");
  let cookie = "";
  async function call(
    path: string,
    body?: unknown,
    status = 200,
    method = body ? "POST" : "GET",
    headers = {},
  ) {
    const res = await fetch("http://127.0.0.1:4896/api/" + path, {
      method,
      body: JSON.stringify(body),
      headers: { cookie, "content-type": "application/json", ...headers },
    });
    const data = await res.json();
    assert.equal(res.status, status, JSON.stringify(data).slice(0, 90));
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return data;
  }
  await call("flows", undefined, 401);
  const a = { email: "one@example.test", password: crypto.randomUUID() },
    u = await call("register", a);
  const f = await call("flows", route(), 201),
    p = "flows/" + f.id;
  await call(p, { ...f, active: true }, 200, "PUT");
  const version = await call(p + "/versions", { name: "First draft" }, 201);
  assert.equal((await call(p + "/versions"))[0].body.name, f.name);
  const { secret } = await call(p + "/key", {});
  await call("hooks/" + f.id, {}, 404);
  const hook = () =>
    call("hooks/" + f.id, { amount: 900 }, 202, "POST", {
      authorization: "Bearer " + secret,
      "idempotency-key": "first",
    });
  const { id } = await hook();
  assert.equal((await hook()).id, id);
  await new Promise((r) => setTimeout(r, 500));
  assert.equal((await call("runs/" + id)).status, "Successful");
  assert.equal((await call("effects"))[0].kind, "Record");
  await call("logout", {});
  await call("register", { ...a, email: "two@example.test" });
  await call(p, undefined, 404);
  await call(p + "/versions", undefined, 404);
  await call(p + "/versions", { id: version.id }, 404, "DELETE");
  await call("runs/" + id, undefined, 404);
  assert.deepEqual(await call("effects"), []);
  await call("login", a);
  await call(p + "/versions", { id: version.id }, 200, "DELETE");
  assert.equal((await call(p + "/versions")).length, 0);
  await call(p, undefined, 200, "DELETE");
  assert.equal((await call("runs/" + id)).flow.name, f.name);
  await call("reset", { ...a, recovery: u.recovery });
  await call("reset", { ...a, recovery: u.recovery }, 403);
});
