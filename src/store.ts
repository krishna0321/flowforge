import {
  execute,
  job,
  order,
  schema,
  uid,
  type Flow,
  type Run,
} from "./engine";
import { templates } from "./templates";
export const server = document.documentElement.dataset.mode === "server";
import { inspectData } from "./privacy";
function getBrowserStorage() {
  if (server || new URLSearchParams(location.search).get("private") === "1")
    return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const browserStorage = getBrowserStorage();
export const temporary = !server && !browserStorage;
const memory = new Map<string, string>();
export const storage = browserStorage ?? {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => {
    memory.set(k, v);
  },
  removeItem: (k: string) => {
    memory.delete(k);
  },
};
let lastRead: string | null = null;
export async function api(path: string, method = "GET", body?: unknown) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error);
  return data;
}
export const demo = () => ({
  flows: templates
    .filter((_, i) => [0, 5, 10].includes(i))
    .map(([f]) => structuredClone(f)),
  runs: [] as Run[],
});
export const key = "forge-v1";
export function local() {
  lastRead = storage.getItem(key);
  return JSON.parse(lastRead || "null") as ReturnType<typeof demo> | null;
}
export function persist(data: ReturnType<typeof demo>) {
  const raw = JSON.stringify(data);
  if (lastRead === raw) return;
  if (storage.getItem(key) !== lastRead)
    throw Error("Another tab saved changes. Export your edits and reload.");
  for (const f of data.flows) {
    schema.parse(f);
    verifySample(f);
  }
  storage.setItem(key, raw);
  lastRead = raw;
}
export function verifySample(flow: Flow) {
  inspectData(flow);
  const raw = flow.sample.trim();
  if (raw) {
    try {
      JSON.parse(raw);
    } catch {
      throw Error("Invalid sample JSON. Fix the input to save.");
    }
  }
}
export async function create(flow: Flow): Promise<Flow> {
  const f = schema.parse({
    ...flow,
    id: uid(),
    updated: Date.now(),
    active: false,
  });
  order(f, false);
  verifySample(f);
  return server ? api("flows", "POST", f) : f;
}
export async function runFlow(
  f: Flow,
  signal: AbortSignal,
  show: (r: Run) => void,
) {
  const input = JSON.parse(f.sample);
  order(f);
  if (!server)
    return execute(job(f, input), signal, (r) => show(structuredClone(r)));
  let r: Run = await api("flows/" + f.id + "/run", "POST", { input });
  while (["Pending", "Running"].includes(r.status)) {
    show(r);
    if (signal.aborted) await api("runs/" + r.id + "/cancel", "POST", {});
    await new Promise((ok) => setTimeout(ok, 300));
    r = await api("runs/" + r.id);
  }
  return r;
}
