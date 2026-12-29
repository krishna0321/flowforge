import { useState } from "react";
import {
  GitCompareArrows,
  ChevronRight,
  Download,
  Copy,
  RotateCcw,
  CircleCheck,
  CircleAlert,
  Clock,
  MinusCircle,
} from "lucide-react";
import type { Flow, Run, Step } from "./engine";
import { download, pretty } from "./ui";
export function Changes({ before, after }: { before: Flow; after: Flow }) {
  const changes: string[] = [];
  if (before.name !== after.name) changes.push("Renamed to " + after.name);
  if (before.sample !== after.sample) changes.push("Edited test input");
  if (before.active !== after.active)
    changes.push(after.active ? "Activated" : "Deactivated");
  for (const n of before.nodes) {
    const current = after.nodes.find((v) => v.id === n.id);
    if (!current) {
      changes.push("Removed " + n.data.label);
      continue;
    }
    const title = current.data.label;
    if (n.data.label !== title) changes.push(n.data.label + " → " + title);
    if (n.type !== current.type) changes.push(title + " changed type");
    const fields = Object.keys(current.data.config).filter(
      (k) => n.data.config[k] !== current.data.config[k],
    );
    if (fields.length) changes.push(title + " · edited " + fields.join(", "));
    if (
      n.position.x !== current.position.x ||
      n.position.y !== current.position.y
    )
      changes.push("Moved " + title);
  }
  for (const n of after.nodes)
    if (!before.nodes.some((v) => v.id === n.id))
      changes.push("Added " + n.data.label);
  if (JSON.stringify(before.edges) !== JSON.stringify(after.edges))
    changes.push("Changed connections");
  return (
    <details className="diff">
      <summary>Compare with draft</summary>
      {changes.length ? (
        <ul>
          {changes.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      ) : (
        <p>No changes to the workflow.</p>
      )}
    </details>
  );
}
function Status({ status }: { status: string }) {
  const Icon =
    status === "Successful"
      ? CircleCheck
      : status === "Failed"
        ? CircleAlert
        : status === "Running" || status === "Pending"
          ? Clock
          : MinusCircle;
  return (
    <span className={"run-state " + status}>
      <Icon />
      {status}
    </span>
  );
}
const outcome = (s?: Step) =>
  s
    ? s.status === "Successful" && s.port && s.port !== "out"
      ? "Branch " + s.port
      : s.status
    : "No step";
function Compare({ previous, current }: { previous: Run; current: Run }) {
  const pairs = [
    ...new Set([...current.steps, ...previous.steps].map((s) => s.id)),
  ]
    .map((id) => {
      const a = previous.steps.find((n) => n.id === id),
        b = current.steps.find((n) => n.id === id);
      return {
        id,
        name: b?.label ?? a?.label,
        from: outcome(a),
        to: outcome(b),
        changed: JSON.stringify(a?.output) !== JSON.stringify(b?.output),
      };
    })
    .filter((c) => c.from !== c.to || c.changed);
  return (
    <div className="compare-run">
      <b>Previous run · {new Date(previous.start).toLocaleString()}</b>
      <p>
        {JSON.stringify(previous.input) === JSON.stringify(current.input)
          ? "Same input"
          : "Different input"}{" "}
        ·{" "}
        {pairs.length === 0
          ? "Same step outcomes and outputs"
          : pairs.length +
            " changed " +
            (pairs.length === 1 ? "step" : "steps")}
      </p>
      {pairs.map((c) => (
        <div className="row" key={c.id}>
          <strong>{c.name}</strong>
          <span>
            {c.from !== c.to ? c.from + " → " + c.to : "Output changed"}
          </span>
        </div>
      ))}
    </div>
  );
}
export function RunReview({
  r,
  previous,
  restore,
  retry,
}: {
  r: Run;
  previous?: Run;
  restore: (f: Flow) => void;
  retry?: () => void;
}) {
  const [open, toggle] = useState(false),
    [compare, setCompare] = useState(false);
  const total = r.steps.reduce((a, b) => a + b.ms, 0);
  return (
    <details
      className="run-detail"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary>
        <ChevronRight />
        <b>{r.flow.name}</b>
        <Status status={r.status} />
        <time>{new Date(r.start).toLocaleString()}</time>
        <span className="step-count">
          {r.steps.length} steps · {total} ms
        </span>
      </summary>
      {open && (
        <div className="review-body">
          <div className="row">
            <button
              className="outline"
              onClick={() =>
                restore({
                  ...r.flow,
                  name: r.flow.name.slice(0, 81) + " snapshot",
                  sample: JSON.stringify(r.input) ?? r.flow.sample,
                })
              }
            >
              <Copy />
              Restore as copy
            </button>
            {previous && (
              <button
                className={compare ? "on" : "outline"}
                aria-pressed={compare}
                onClick={() => setCompare(!compare)}
              >
                <GitCompareArrows />
                Compare previous
              </button>
            )}
            <button onClick={() => download(r, "run.json")}>
              <Download />
              Export run
            </button>
            {retry && r.status === "Failed" && (
              <button onClick={retry}>
                <RotateCcw />
                Retry
              </button>
            )}
          </div>
          {previous && compare && <Compare previous={previous} current={r} />}
          {r.error && <p className="health bad">{r.error}</p>}
          <details>
            <summary>Trigger input</summary>
            <pre>{pretty(r.input)}</pre>
          </details>
          {r.steps.map((s, i) => (
            <details className="step-review" key={s.id}>
              <summary>
                <span className="step-index">{i + 1}</span>
                <strong>{s.label}</strong>
                {s.port && s.port !== "out" && (
                  <span className="port">{s.port}</span>
                )}
                <Status status={s.status} />
                <span>{s.ms} ms</span>
              </summary>
              {s.status === "Skipped" ? (
                <p>No matching input arrived on this branch.</p>
              ) : (
                <div className="io">
                  <div>
                    Input<pre>{pretty(s.input)}</pre>
                  </div>
                  <div>
                    {s.error ? "Error" : "Output"}
                    <pre>
                      {s.error ?? pretty(s.output) ?? "Waiting for output"}
                    </pre>
                  </div>
                </div>
              )}
            </details>
          ))}
          <small>Run ID · {r.id}</small>
        </div>
      )}
    </details>
  );
}
