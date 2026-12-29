import { execute, job, order, triggers, type Flow } from "./engine.ts";

// Previews never enqueue jobs or write effects. Only test a rule that
// receives an unmodified, top-level numeric value from the trigger.
export function boundaryRule(flow: Flow) {
  if (flow.nodes.some((n) => n.type === "HTTP" || n.type === "Delay")) return;
  const start = flow.nodes.find((n) => triggers.includes(n.type));
  if (!start) return;
  let input;
  try {
    input = JSON.parse(flow.sample);
  } catch {
    return;
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  for (const n of flow.nodes) {
    if (n.type !== "Condition") continue;
    const inbound = flow.edges.filter((e) => e.target === n.id);
    if (inbound.length !== 1 || inbound[0].source !== start.id) continue;
    const { field, value, operator } = n.data.config;
    if (
      !["<", ">"].includes(operator) ||
      field.includes(".") ||
      !Object.hasOwn(input, field) ||
      (typeof input[field] !== "number" &&
        !(
          typeof input[field] === "string" &&
          input[field].trim() &&
          Number.isFinite(Number(input[field]))
        ))
    )
      continue;
    const raw = value.trim();
    if (!/^-?\d+(?:\.\d{1,6})?$/.test(raw)) continue;
    const scale = 10 ** (raw.split(".")[1]?.length ?? 0);
    const threshold = Math.round(Number(raw) * scale);
    if (!Number.isSafeInteger(threshold) || Math.abs(threshold) > 1e13)
      continue;
    const cases = [-1, 0, 1].map((d) => (threshold + d) / scale);
    return { id: n.id, field, operator, cases, input };
  }
}
export async function previewBoundaries(flow: Flow) {
  order(flow);
  const rule = boundaryRule(flow);
  if (!rule)
    throw Error(
      "Use a numeric < or > rule directly after the trigger, without HTTP or Delay steps.",
    );
  const tests = [];
  for (const value of rule.cases) {
    const input = { ...rule.input, [rule.field]: value };
    const run = await execute(job(flow, input));
    const port = run.steps.find((s) => s.id === rule.id)?.port;
    const labels = flow.edges
      .filter((e) => e.source === rule.id && e.sourceHandle === port)
      .map((e) => flow.nodes.find((n) => n.id === e.target)?.data.label)
      .filter(Boolean);
    tests.push({
      value,
      port,
      next: labels.join(", ") || "No connected step",
      error: run.error,
    });
  }
  return tests;
}
