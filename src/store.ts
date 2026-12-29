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
  return JSON.parse(localStorage.getItem(key) || "null") as ReturnType<
    typeof demo
  > | null;
}
export function persist(data: ReturnType<typeof demo>) {
  localStorage.setItem(key, JSON.stringify(data));
}
export async function create(flow: Flow): Promise<Flow> {
  const f = schema.parse({
    ...flow,
    id: uid(),
    updated: Date.now(),
    active: false,
  });
  order(f, false);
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
