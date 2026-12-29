import test from "node:test";
import assert from "node:assert/strict";
import { route, template } from "../src/templates.ts";
import { previewBoundaries, boundaryRule } from "../src/boundaries.ts";
test("cutoff previews preserve input and show the actual destination", async () => {
  const f = route(),
    before = structuredClone(f);
  const tests = await previewBoundaries(f);
  assert.deepEqual(
    tests.map((t) => [t.value, t.port, t.next]),
    [
      [9999, "no", "Save order"],
      [10000, "no", "Save order"],
      [10001, "yes", "Priority alert"],
    ],
  );
  assert.deepEqual(f, before);
});
test("decimal boundaries follow rule precision and operator", async () => {
  const f = route("Cold stock", "temp", "-1.25", { temp: 2, name: "Demo" });
  f.nodes[1].data.config.operator = "<";
  const tests = await previewBoundaries(f);
  assert.deepEqual(
    tests.map((t) => [t.value, t.port]),
    [
      [-1.26, "yes"],
      [-1.25, "no"],
      [-1.24, "no"],
    ],
  );
});
test("a preview cannot send an HTTP request or start a delay", async () => {
  for (const type of ["Delay", "HTTP"] as const) {
    const f = template("Offline only", { amount: 7 }, [
      ["Manual"],
      ["Condition"],
      [type],
    ]);
    assert.equal(boundaryRule(f), undefined);
    await assert.rejects(previewBoundaries(f));
  }
});
test("a downstream error is shown on the affected case", async () => {
  const f = route("No name", "amount", "300", { amount: 800 });
  const tests = await previewBoundaries(f);
  assert.equal(tests[1].error, undefined);
  assert.match(tests[2].error ?? "", /Missing field/);
});
