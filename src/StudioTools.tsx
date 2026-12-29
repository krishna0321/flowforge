import { BoundaryPanel } from "./BoundaryPanel";
import { useState, useEffect } from "react";
import {
  CircleCheck,
  TriangleAlert,
  History,
  X,
  Trash2,
  Download,
  RotateCcw,
  Braces,
  SlidersHorizontal,
  Clock3,
  ClipboardCopy,
} from "lucide-react";
import { schema, order, uid, type Flow, type Run } from "./engine";
import { Changes } from "./Review";
import { inspectData } from "./privacy";
import { api, server, storage, verifySample } from "./store";
import { pretty, download } from "./ui";
export function validate(f: Flow) {
  try {
    const parsed = schema.safeParse(f);
    if (!parsed.success) return parsed.error.issues[0].message;
    order(f);
    JSON.parse(f.sample);
    for (const n of f.nodes) {
      const c = n.data.config;
      if (n.type === "Transform" || n.type === "Respond") {
        const value = JSON.parse(c.mapping || c.body);
        if (!value || typeof value !== "object" || Array.isArray(value))
          return n.data.label + " needs a JSON object.";
      }
      const range =
        n.type === "Delay"
          ? [c.milliseconds, 5000]
          : n.type === "Limit"
            ? [c.count, 500]
            : n.type === "Loop"
              ? [c.count, 20]
              : n.type === "Schedule"
                ? [c.minutes, 1440]
                : null;
      if (range) {
        const num = Number(range[0]);
        if (!Number.isInteger(num) || num < 1 || num > Number(range[1]))
          return n.data.label + " requires 1–" + range[1];
      }
    }
    return "";
  } catch (e) {
    return e instanceof SyntaxError
      ? "Fix JSON syntax in your input or mapping."
      : (e as Error).message;
  }
}
type Version = { id: string; name: string; created: number; body: Flow };
export const versionKey = (id: string) => "forge-versions:" + id;
export function Versions({
  f,
  close,
  flush,
  restore,
  toast,
}: {
  f: Flow;
  close: () => void;
  flush: () => Promise<void>;
  restore: (v: Flow) => void;
  toast: (s: string) => void;
}) {
  const [list, setList] = useState<Version[]>([]),
    [pending, setPending] = useState(true),
    [name, setName] = useState("");
  const path = "flows/" + f.id + "/versions";
  useEffect(() => {
    async function get() {
      try {
        setList(
          server
            ? await api(path)
            : JSON.parse(storage.getItem(versionKey(f.id)) || "[]"),
        );
        setPending(false);
      } catch (e) {
        toast(String(e));
      }
    }
    void get();
  }, [path]);
  async function save(remove?: Version) {
    if (pending) return;
    setPending(true);
    try {
      let next: Version[];
      if (remove) {
        if (!confirm("Remove this saved version?")) return;
        if (server) await api(path, "DELETE", { id: remove.id });
        next = list.filter((x) => x.id !== remove.id);
      } else {
        await flush();
        verifySample(f);
        inspectData({ name });
        const v = server
          ? await api(path, "POST", { name })
          : {
              id: uid(),
              name: name.trim(),
              created: Date.now(),
              body: structuredClone(f),
            };
        next = [v, ...list];
      }
      if (!server) {
        const raw = storage.getItem(versionKey(f.id)) || "[]";
        if (raw !== JSON.stringify(list))
          throw Error(
            "Versions changed in another tab. Reopen Versions first.",
          );
        storage.setItem(versionKey(f.id), JSON.stringify(next));
      }
      setList(next);
      setName("");
      toast(remove ? "Version removed" : "Version saved");
    } catch (e) {
      toast(String(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <aside className="inspector versions">
      <h3>
        <History />
        Versions
        <button title="Close versions" onClick={close}>
          <X />
        </button>
      </h3>
      <p>
        Save up to 20 checkpoints for this workflow. Restoring creates a draft
        and keeps the current workflow.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Version name
          <input
            required
            maxLength={60}
            placeholder="Before changing the rule"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <button
          className="primary"
          disabled={pending || !name.trim() || list.length >= 20}
        >
          Save version
        </button>
      </form>
      {list.map((v) => (
        <div key={v.id} className="revision">
          <strong>{v.name}</strong>
          <small>
            {new Date(v.created).toLocaleString()} · {v.body.nodes.length} nodes
          </small>
          <Changes before={v.body} after={f} />
          <div className="row">
            <button
              disabled={pending}
              onClick={() =>
                restore({
                  ...v.body,
                  name: (v.body.name + " · " + v.name).slice(0, 90),
                })
              }
            >
              <RotateCcw />
              Restore copy
            </button>
            <button title="Export version" onClick={() => download(v.body)}>
              <Download />
            </button>
            <button title="Remove version" onClick={() => save(v)}>
              <Trash2 />
            </button>
          </div>
        </div>
      ))}
    </aside>
  );
}
export function TestPanel({
  f,
  result,
  edit,
  close,
  toast,
}: {
  f: Flow;
  result?: Run;
  edit: (p: Partial<Flow>) => void;
  close: () => void;
  toast: (s: string) => void;
}) {
  const [raw, setRaw] = useState(false),
    issue = validate(f);
  let fields: Record<string, unknown> = {};
  try {
    const v = JSON.parse(f.sample);
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      Object.values(v).every(
        (x) =>
          typeof x === "number" ||
          typeof x === "string" ||
          typeof x === "boolean",
      )
    )
      fields = v;
  } catch {}
  const form = !!Object.keys(fields).length && !raw;
  const last = result?.steps.findLast((s) => s.status === "Successful");
  return (
    <aside className="testpanel">
      <h3>
        <SlidersHorizontal />
        Test data
        <button title="Close test panel" onClick={close}>
          <X />
        </button>
      </h3>
      <div className="seg">
        <button
          disabled={!Object.keys(fields).length}
          className={form ? "on" : ""}
          onClick={() => setRaw(false)}
        >
          Fields
        </button>
        <button className={!form ? "on" : ""} onClick={() => setRaw(true)}>
          <Braces />
          JSON
        </button>
      </div>
      {form ? (
        Object.entries(fields).map(([k, v]) => (
          <label key={k}>
            {k}
            {typeof v === "boolean" ? (
              <select
                value={String(v)}
                onChange={(e) =>
                  edit({
                    sample: pretty({
                      ...fields,
                      [k]: e.target.value === "true",
                    }),
                  })
                }
              >
                <option>true</option>
                <option>false</option>
              </select>
            ) : typeof v === "string" && v.length > 48 ? (
              <textarea
                rows={4}
                value={v}
                onChange={(e) =>
                  edit({ sample: pretty({ ...fields, [k]: e.target.value }) })
                }
              />
            ) : (
              <input
                value={String(v)}
                inputMode={typeof v === "number" ? "decimal" : "text"}
                onChange={(e) => {
                  const x = e.target.value;
                  edit({
                    sample: pretty({
                      ...fields,
                      [k]:
                        typeof v === "number" && x.trim() && Number.isFinite(+x)
                          ? +x
                          : x,
                    }),
                  });
                }}
              />
            )}
          </label>
        ))
      ) : (
        <textarea
          className="code"
          aria-label="Test JSON"
          rows={8}
          value={f.sample}
          onChange={(e) => edit({ sample: e.target.value })}
        />
      )}
      {f.nodes.some(
        (n) => n.type === "Condition" && n.data.config.field === "amount",
      ) &&
        "amount" in fields && (
          <div className="presets">
            {[8000, 14500].map((v) => (
              <button
                key={v}
                onClick={() =>
                  edit({ sample: pretty({ ...fields, amount: v }) })
                }
              >
                ₹{v.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
        )}
      <div className={"health " + (issue ? "bad" : "")}>
        {issue ? <TriangleAlert /> : <CircleCheck />}
        {issue || "Ready to run"}
      </div>
      {!issue && <BoundaryPanel key={JSON.stringify(f)} f={f} edit={edit} />}
      {result ? (
        <>
          <h3>
            Run result
            <button
              title="Copy run JSON"
              onClick={() =>
                navigator.clipboard
                  .writeText(pretty(result))
                  .then(() => toast("Copied run"))
                  .catch(() => toast("Clipboard unavailable"))
              }
            >
              <ClipboardCopy />
            </button>
          </h3>
          <small className={result.status}>
            <Clock3 />
            {result.status} · {result.steps.reduce((a, s) => a + s.ms, 0)} ms
          </small>
          <pre>{result.error || pretty(last?.output)}</pre>
        </>
      ) : (
        <div className="tip">
          <h4>How to test</h4>Change the input, then run the workflow. Select a
          node to inspect its data or adjust a rule.
        </div>
      )}
    </aside>
  );
}
