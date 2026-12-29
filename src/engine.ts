import { inspectData, safeError } from "./privacy.ts";
import { z } from "zod";
import Papa from "papaparse";
z.config({ jitless: true });
export const services = {
  Weather:
    "https://api.open-meteo.com/v1/forecast?latitude=21.17&longitude=72.83&current=temperature_2m",
  GitHub: "https://api.github.com/repositories/10270250",
  Todo: "https://jsonplaceholder.typicode.com/todos/1",
};
const rule = { field: "amount", operator: ">", value: "10000" };
export const library = {
  Manual: {},
  Webhook: {},
  Schedule: { minutes: "60" },
  Form: {},
  Condition: rule,
  Switch: { field: "priority", cases: "high,normal" },
  Filter: rule,
  Merge: {},
  Loop: { count: "3" },
  Delay: { milliseconds: "500" },
  Set: { field: "priority", value: "high" },
  JSON: { field: "raw" },
  Transform: { mapping: '{"customer":"{{trigger.name}}"}' },
  Text: { field: "name", format: "uppercase" },
  Date: { field: "date" },
  Math: { field: "amount", operation: "multiply", value: "2" },
  CSV: { field: "raw" },
  Sort: { field: "amount", direction: "descending" },
  Unique: { field: "name" },
  Aggregate: { field: "amount", metric: "sum" },
  Limit: { count: "5" },
  HTTP: { service: "Weather" },
  Record: { table: "orders" },
  Notify: { message: "New order for {{trigger.name}}" },
  Respond: { body: '{"received":true}' },
  Note: { text: "Add a note" },
};
export type Kind = keyof typeof library;
export const types = Object.keys(library) as Kind[];
export const triggers = types.slice(0, 4);
export const options: Record<string, string[]> = {
  direction: ["ascending", "descending"],
  metric: ["sum", "average", "minimum", "maximum", "count"],
  operator: [">", "<", "=", "!=", "contains"],
  format: ["uppercase", "lowercase", "trim"],
  operation: ["multiply", "add", "subtract", "divide"],
  service: Object.keys(services),
};
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const nodeSchema = z
  .object({
    id,
    type: z.enum(types),
    position: z.object({ x: z.number(), y: z.number() }),
    data: z.object({
      label: z.string().trim().min(1).max(80),
      config: z.record(z.string(), z.string().max(4000)),
    }),
  })
  .superRefine((n, ctx) => {
    if (
      Object.keys(n.data.config).some((k) => !Object.hasOwn(library[n.type], k))
    )
      ctx.addIssue({ code: "custom", message: "Unknown node setting" });
    for (const k of Object.keys(library[n.type])) {
      const v = n.data.config[k];
      if (!v?.trim() || (options[k] && !options[k].includes(v)))
        ctx.addIssue({
          code: "custom",
          message: "Check " + n.data.label + " · " + k,
        });
    }
  });
export const schema = z.object({
  id,
  name: z.string().trim().min(1).max(90),
  nodes: z.array(nodeSchema).max(40),
  edges: z
    .array(
      z.object({
        id,
        source: id,
        target: id,
        sourceHandle: z.string().max(50).nullable().optional(),
      }),
    )
    .max(80),
  sample: z.string().max(12000),
  favorite: z.boolean(),
  active: z.boolean(),
  updated: z.number(),
});
export type Flow = z.infer<typeof schema>;
export type Block = Flow["nodes"][number];
export type Link = Flow["edges"][number];
export type Data = Record<string, unknown>;
export const uid = () => crypto.randomUUID() as string;
export function block(
  type: Kind,
  x = 0,
  y = 0,
  label: string = type,
  config: Record<string, string> = {},
  key = uid(),
): Block {
  return {
    id: key,
    type,
    position: { x, y },
    data: { label, config: { ...library[type], ...config } },
  };
}
function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
export function ports(n: Block) {
  return n.type === "Condition"
    ? ["yes", "no"]
    : n.type === "Switch"
      ? [...n.data.config.cases.split(",").map((s) => s.trim()), "default"]
      : n.type === "Note"
        ? []
        : ["out"];
}
export function order(flow: Flow, strict = true) {
  inspectData(flow);
  const { nodes, edges } = schema.parse(flow),
    list = nodes.filter((n) => n.type !== "Note"),
    byId = new Map(list.map((n) => [n.id, n]));
  if (flow.sample.trim()) JSON.parse(flow.sample);
  check(
    new Set(nodes.map((n) => n.id)).size === nodes.length,
    "Duplicate node",
  );
  check(
    new Set(edges.map((e) => e.id)).size === edges.length,
    "Duplicate link",
  );
  if (strict)
    check(
      list.filter((n) => triggers.includes(n.type)).length === 1,
      "Use exactly one trigger",
    );
  for (const n of list) {
    const p = ports(n);
    check(
      p.length <= 6 && p.every(Boolean) && new Set(p).size === p.length,
      "Use up to five distinct switch cases",
    );
  }
  const seen = new Set<string>();
  for (const e of edges) {
    const a = byId.get(e.source),
      b = byId.get(e.target),
      key = JSON.stringify([e.source, e.sourceHandle || "out", e.target]);
    check(
      a &&
        b &&
        !triggers.includes(b.type) &&
        ports(a).includes(e.sourceHandle || "out") &&
        !seen.has(key),
      "Invalid connection",
    );
    seen.add(key);
  }
  const result: Block[] = [];
  while (byId.size) {
    const n = list.find(
      (n) =>
        byId.has(n.id) &&
        !edges.some((e) => e.target === n.id && byId.has(e.source)),
    );
    check(n, "Cycles are blocked");
    if (strict)
      check(
        triggers.includes(n.type) || edges.some((e) => e.target === n.id),
        "Connect " + n.data.label,
      );
    result.push(n);
    byId.delete(n.id);
  }
  return result;
}
export function read(obj: unknown, path: string): unknown {
  for (const key of path.split(".")) {
    if (
      !obj ||
      typeof obj !== "object" ||
      !Object.hasOwn(obj, key) ||
      ["constructor", "prototype", "__proto__"].includes(key)
    )
      return undefined;
    obj = (obj as Data)[key];
  }
  return obj;
}
export function mapValue(text: string, context: Data) {
  const get = (p: string) => {
    const v = read(context, p);
    check(v !== undefined, "Missing field " + p);
    return v;
  };
  const exact = text.match(/^\{\{([\w.-]+)\}\}$/);
  return exact
    ? get(exact[1])
    : text.replace(/\{\{([\w.-]+)\}\}/g, (_, p) => String(get(p)));
}
export function bounded(data: unknown, max = 48000) {
  inspectData(data);
  const raw = JSON.stringify(data);
  check(raw && raw.length <= max, "Data exceeds limit");
  return JSON.parse(raw);
}
export async function request(
  service: string,
  signal: AbortSignal,
  transport = fetch,
) {
  check(Object.hasOwn(services, service), "Unapproved service");
  for (let i = 0; ; i++)
    try {
      const res = await transport(services[service as keyof typeof services], {
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      });
      check(res.ok && res.body, "Service returned " + res.status);
      const reader = res.body.getReader(),
        decoder = new TextDecoder();
      let raw = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        raw += decoder.decode(value, { stream: true });
        if (raw.length > 45000) {
          await reader.cancel();
          throw Error("Response too large");
        }
      }
      return {
        response: {
          status: res.status,
          body: JSON.parse(raw + decoder.decode()),
        },
      };
    } catch (e) {
      if (i || signal.aborted) throw e;
      await new Promise((r) => setTimeout(r, 250));
    }
}
export type Step = {
  id: string;
  label: string;
  status: string;
  input: unknown;
  output?: unknown;
  error?: string;
  port?: string;
  ms: number;
};
export type Run = {
  id: string;
  flow: Flow;
  start: number;
  status: string;
  steps: Step[];
  input: unknown;
  error?: string;
};
function num(x: unknown) {
  check(
    (typeof x === "number" || (typeof x === "string" && x.trim())) &&
      Number.isFinite(Number(x)),
    "Expected a number",
  );
  return Number(x);
}
function integer(x: string, max: number) {
  const i = num(x);
  check(Number.isInteger(i) && i > 0 && i <= max, "Expected 1–" + max);
  return i;
}
export const interval = (n: Block) =>
  integer(n.data.config.minutes, 1440) * 60000;
export async function action(
  n: Block,
  input: unknown,
  context: Data,
  signal: AbortSignal,
) {
  const c = n.data.config,
    v = read(input, c.field || ""),
    resolve = (s: string) => mapValue(s, context);
  const object = () => {
    check(
      input && typeof input === "object" && !Array.isArray(input),
      "Expected an object",
    );
    return input as Data;
  };
  const test = (item: unknown) => {
    const a = read(item, c.field),
      b = resolve(c.value);
    check(a !== undefined, "Missing " + c.field);
    return c.operator === ">"
      ? num(a) > num(b)
      : c.operator === "<"
        ? num(a) < num(b)
        : c.operator === "contains"
          ? String(a).includes(String(b))
          : c.operator === "="
            ? String(a) === String(b)
            : String(a) !== String(b);
  };
  let port = "out",
    output: unknown = input;
  switch (n.type) {
    case "Schedule":
      interval(n);
      break;
    case "Condition":
      port = test(input) ? "yes" : "no";
      break;
    case "Switch":
      port = ports(n).includes(String(v)) ? String(v) : "default";
      break;
    case "Filter":
      if (Array.isArray(input)) output = input.filter(test);
      else if (!test(input)) port = "stop";
      break;
    case "Merge":
      output = Array.isArray(input) ? input : [input];
      break;
    case "Loop":
      output = Array.from({ length: integer(c.count, 20) }, (_, i) => ({
        index: i,
        item: input,
      }));
      break;
    case "Delay":
      await new Promise<void>((ok, fail) => {
        const t = setTimeout(ok, integer(c.milliseconds, 5000));
        signal.addEventListener(
          "abort",
          () => {
            clearTimeout(t);
            fail(Error("Stopped"));
          },
          { once: true },
        );
      });
      break;
    case "Set":
      output = { ...object(), [c.field]: resolve(c.value) };
      break;
    case "JSON":
      check(typeof v === "string", "Expected JSON text");
      output = JSON.parse(v);
      break;
    case "Transform":
    case "Respond": {
      const fields = JSON.parse(c.mapping || c.body);
      check(
        fields &&
          typeof fields === "object" &&
          !Array.isArray(fields) &&
          Object.keys(fields).length <= 30,
        "Expected a flat object",
      );
      output = Object.fromEntries(
        Object.entries(fields).map(([k, x]) => [
          k,
          typeof x === "string" ? resolve(x) : x,
        ]),
      );
      break;
    }
    case "Text":
      check(typeof v === "string", "Expected text");
      output = {
        ...object(),
        [c.field]:
          c.format === "trim"
            ? v.trim()
            : c.format === "uppercase"
              ? v.toUpperCase()
              : v.toLowerCase(),
      };
      break;
    case "Date":
      output = { ...object(), [c.field]: new Date(String(v)).toISOString() };
      break;
    case "Math": {
      const a = num(v),
        b = num(resolve(c.value));
      output = {
        ...object(),
        [c.field]: num(
          c.operation === "multiply"
            ? a * b
            : c.operation === "add"
              ? a + b
              : c.operation === "subtract"
                ? a - b
                : a / b,
        ),
      };
      break;
    }
    case "CSV": {
      check(typeof v === "string", "Expected CSV text");
      const parsed = Papa.parse(v, { header: true, skipEmptyLines: true });
      check(
        !parsed.errors.length && parsed.data.length <= 500,
        "Invalid CSV or over 500 rows",
      );
      output = parsed.data;
      break;
    }
    case "Sort":
    case "Unique":
    case "Aggregate":
    case "Limit": {
      check(
        Array.isArray(input) && input.length <= 500,
        "Expected up to 500 rows",
      );
      if (n.type === "Limit") {
        output = input.slice(0, integer(c.count, 500));
        break;
      }
      if (n.type === "Aggregate" && c.metric === "count") {
        output = { count: input.length };
        break;
      }
      const values = input.map((row) => {
        const value = read(row, c.field);
        check(
          typeof value === "string" || typeof value === "number",
          "Missing or invalid " + c.field,
        );
        return value;
      });
      if (n.type === "Unique") {
        const seen = new Set();
        output = input.filter((_, i) => {
          if (seen.has(values[i])) return false;
          seen.add(values[i]);
          return true;
        });
      } else if (n.type === "Sort") {
        const direction = c.direction === "ascending" ? 1 : -1;
        output = input
          .map((row, i) => ({ row, key: String(values[i]) }))
          .sort(
            (a, b) =>
              direction * a.key.localeCompare(b.key, "en", { numeric: true }),
          )
          .map(({ row }) => row);
        if (values.every((x) => String(x).trim() && Number.isFinite(Number(x))))
          output = input
            .map((row, i) => ({ row, key: Number(values[i]) }))
            .sort((a, b) => direction * (a.key - b.key))
            .map(({ row }) => row);
      } else {
        check(values.length > 0, "No rows to summarize");
        const numbers = values.map(num),
          sum = numbers.reduce((a, b) => a + b, 0);
        output = {
          [c.metric]: num(
            c.metric === "average"
              ? sum / numbers.length
              : c.metric === "minimum"
                ? Math.min(...numbers)
                : c.metric === "maximum"
                  ? Math.max(...numbers)
                  : sum,
          ),
        };
      }
      break;
    }
    case "HTTP":
      output = await request(c.service, signal);
      break;
    case "Record":
      output = { table: c.table, record: input };
      break;
    case "Notify":
      output = { message: String(resolve(c.message)) };
      break;
    case "Note":
      throw Error("Notes are for display only");
  }
  return { output: bounded(output), port };
}
export async function execute(
  run: Run,
  abort = new AbortController().signal,
  progress: (r: Run) => void = () => {},
) {
  const signal = AbortSignal.any([abort, AbortSignal.timeout(20000)]),
    steps: Data = Object.create(null);
  run.status = "Running";
  try {
    bounded(run.input, 12000);
    for (const n of order(run.flow)) {
      const incoming = run.flow.edges.filter((e) => e.target === n.id),
        values = incoming.flatMap((e) => {
          const s = run.steps.find((s) => s.id === e.source);
          return s?.port === (e.sourceHandle || "out") ? [s.output] : [];
        });
      const start = Date.now(),
        input = incoming.length
          ? values.length === 1
            ? values[0]
            : values
          : run.input;
      const s: Step = {
        id: n.id,
        label: n.data.label,
        input: bounded(input),
        status: "Running",
        ms: 0,
      };
      run.steps.push(s);
      if (incoming.length && !values.length) {
        s.status = "Skipped";
        continue;
      }
      progress(run);
      try {
        signal.throwIfAborted();
        const result = await action(
          n,
          input,
          { trigger: run.input, previous: input, steps },
          signal,
        );
        signal.throwIfAborted();
        Object.assign(s, result, { status: "Successful" });
        steps[n.id] = result;
        s.ms = Date.now() - start;
        bounded(run.steps, 320000);
      } catch (e) {
        s.status = abort.aborted ? "Cancelled" : "Failed";
        s.error = signal.aborted ? "Execution stopped" : safeError(e);
        throw Error(s.error);
      }
    }
    run.status = "Successful";
  } catch (e) {
    run.status = abort.aborted ? "Cancelled" : "Failed";
    run.error = safeError(e);
  }
  progress(run);
  return run;
}
export const job = (flow: Flow, input: unknown): Run => ({
  id: uid(),
  flow: structuredClone(flow),
  input,
  start: Date.now(),
  status: "Pending",
  steps: [],
});

export function importBatch(input: unknown): Flow[] {
  check(
    Array.isArray(input) && input.length >= 1 && input.length <= 100,
    "Import 1–100 workflow definitions",
  );
  return input.map((value) => {
    const flow = schema.parse(value);
    order(flow, false);
    check(
      new TextEncoder().encode(JSON.stringify(flow)).length <= 90000,
      "Maximum workflow size is 90 KB",
    );
    return { ...flow, id: uid(), updated: Date.now(), active: false };
  });
}
