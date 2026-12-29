import test from "node:test";
import assert from "node:assert/strict";
import {
  action,
  block,
  execute,
  job,
  order,
  request,
  mapValue,
  types,
} from "../src/engine.ts";
import { route, templates, example, template } from "../src/templates.ts";
const signal = new AbortController().signal;
for (const type of types.filter((t) => !["HTTP", "Note"].includes(t)))
  test("contract " + type, async () => {
    const input = ["Sort", "Unique", "Aggregate", "Limit"].includes(type)
      ? [example]
      : type === "CSV"
        ? { raw: "name,amount\na,2" }
        : example;
    const result = await action(
      block(type, 0, 0, type, type === "Delay" ? { milliseconds: "1" } : {}),
      input,
      { trigger: input },
      signal,
    );
    assert.ok(result.output);
    assert.equal(
      result.port,
      type === "Condition" ? "yes" : type === "Switch" ? "high" : "out",
    );
  });
for (const [f] of templates)
  test("template " + f.name, async () => {
    order(f);
    if (!f.nodes.some((n) => n.type === "HTTP"))
      assert.equal(
        (await execute(job(f, JSON.parse(f.sample)))).status,
        "Successful",
      );
  });
test("two branches", async () => {
  for (const amount of [10000, 10001]) {
    const r = await execute(job(route(), { name: "Kim", amount }));
    assert.equal(r.steps[2].status, amount > 10000 ? "Successful" : "Skipped");
    assert.equal(r.steps[3].status, amount > 10000 ? "Skipped" : "Successful");
  }
});
test("cycle", () => {
  const f = route();
  f.edges.push({ source: "step5", target: "step2", id: "cycle" });
  assert.throws(() => order(f), /Cycles/);
});
test("safe paths", () => {
  assert.equal(
    mapValue("{{steps.x.output.total}}", {
      steps: { x: { output: { total: 7 } } },
    }),
    7,
  );
  assert.throws(() => mapValue("{{trigger.constructor}}", { trigger: {} }));
});
test("HTTP retries once and denies custom destinations", async () => {
  let attempts = 0;
  const result = await request("Todo", signal, async () =>
    ++attempts === 1
      ? new Response(null, { status: 503 })
      : Response.json({ id: 1 }),
  );
  assert.equal(result.response.body.id, 1);
  assert.equal(attempts, 2);
  await assert.rejects(request("Unknown", signal));
});
test("error and cancellation", async () => {
  assert.equal((await execute(job(route(), {}))).status, "Failed");
  assert.equal(
    (await execute(job(route(), example), AbortSignal.abort())).status,
    "Cancelled",
  );
});
test("bounded loop", async () => {
  const f = template("loop", {}, [
    ["Manual"],
    ["Loop", undefined, { count: "21" }],
  ]);
  assert.equal((await execute(job(f, {}))).status, "Failed");
});

test("row operations preserve inputs and handle decimal numbers", async () => {
  const rows = [
    { name: "A", amount: "12.50" },
    { name: "B", amount: "12.6" },
    { name: "A", amount: 2 },
  ];
  const call = (
    type: "Sort" | "Unique" | "Aggregate" | "Limit",
    c: Record<string, string> = {},
  ) => action(block(type, 0, 0, type, c), rows, {}, signal);
  assert.deepEqual((await call("Sort")).output, [rows[1], rows[0], rows[2]]);
  assert.deepEqual((await call("Unique")).output, rows.slice(0, 2));
  assert.deepEqual((await call("Aggregate")).output, { sum: 27.1 });
  assert.deepEqual((await call("Limit", { count: "1" })).output, [rows[0]]);
  await assert.rejects(call("Limit", { count: "999" }));
  await assert.rejects(call("Sort", { field: "missing" }));
});
