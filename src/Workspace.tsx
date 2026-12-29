import { useState } from "react";
import Papa from "papaparse";
import {
  Bell,
  Database,
  Download,
  Search,
  Workflow,
  Activity,
  CircleCheck,
  AlertCircle,
} from "lucide-react";
import type { Run, Flow } from "./engine";
import { download, pretty } from "./ui";
import { server } from "./store";
export function Results({
  runs,
  records,
  example,
}: {
  runs: Run[];
  records: boolean;
  example: () => void;
}) {
  const [q, search] = useState(""),
    [table, filter] = useState("");
  const entries = runs.flatMap((r) =>
    r.steps
      .filter(
        (s) =>
          r.status === "Successful" &&
          s.status === "Successful" &&
          r.flow.nodes.find((n) => n.id === s.id)?.type ===
            (records ? "Record" : "Notify"),
      )
      .flatMap((s) => {
        const v = s.output as {
          table?: string;
          record?: unknown;
          message?: string;
        };
        const items = records
          ? Array.isArray(v.record)
            ? v.record
            : [v.record]
          : [v.message];
        return items.map((item: unknown) => ({
          workflow: r.flow.name,
          created: new Date(r.start).toISOString(),
          table: v.table || "",
          item,
        }));
      }),
  );
  const filtered = entries.filter(
    (x) =>
      (!table || x.table === table) &&
      JSON.stringify(x).toLowerCase().includes(q.toLowerCase()),
  );
  function csv() {
    const rows = filtered.map(({ workflow, created, table, item }) => {
      const row: Record<string, string> = { workflow, created, table };
      for (const [k, v] of Object.entries(
        item && typeof item === "object" && !Array.isArray(item)
          ? item
          : { value: item },
      ))
        row["data." + k] = typeof v === "string" ? v : JSON.stringify(v);
      return row;
    });
    const content = Papa.unparse(rows, {
      escapeFormulae: true,
      columns: [...new Set(rows.flatMap((r) => Object.keys(r)))],
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "records.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <p>From successful workflows in your retained history.</p>
      {!entries.length ? (
        <div className="card">
          <h3>No {records ? "records" : "notifications"} yet</h3>
          <p>
            Try Order routing with {records ? "₹8,000" : "₹14,500"} to see the
            result here.
          </p>
          <button className="outline" onClick={example}>
            Open order example
          </button>
        </div>
      ) : (
        <>
          <div className="row">
            <label className="search">
              <Search />
              <input
                placeholder="Search results"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {records && (
              <select
                aria-label="Record table"
                value={table}
                onChange={(e) => filter(e.target.value)}
              >
                <option value="">All tables</option>
                {[...new Set(entries.map((i) => i.table))].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            )}
            <span className="spacer" />
            <small>{filtered.length} results</small>
            {records && (
              <button
                className="outline"
                disabled={!filtered.length}
                onClick={csv}
              >
                <Download />
                Export CSV
              </button>
            )}
            <button
              className="outline"
              disabled={!filtered.length}
              onClick={() =>
                download(filtered, records ? "records.json" : "messages.json")
              }
            >
              Export JSON
            </button>
          </div>
          <div className="list">
            {filtered.map((row, i) => (
              <section className="entry" key={i}>
                <div className="row">
                  {records ? <Database /> : <Bell />}
                  <b>{row.workflow}</b>
                  <small>{row.table}</small>
                  <span className="spacer" />
                  <small>{new Date(row.created).toLocaleString()}</small>
                </div>
                {records ? (
                  <pre>{pretty(row.item)}</pre>
                ) : (
                  <p>{String(row.item)}</p>
                )}
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
export function Metrics({ runs, flows }: { runs: Run[]; flows: Flow[] }) {
  const ok = runs.filter((r) => r.status === "Successful").length,
    bad = runs.filter((r) => r.status === "Failed").length;
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    const list = runs.filter(
      (r) => new Date(r.start).toDateString() === d.toDateString(),
    );
    return {
      d,
      ok: list.filter((r) => r.status === "Successful").length,
      bad: list.filter((r) => r.status === "Failed").length,
    };
  });
  const max = Math.max(1, ...days.map((d) => d.ok + d.bad));
  return (
    <>
      <div className="metrics">
        {[
          ["Workflows", flows.length],
          ["Successful", ok],
          ["Failed", bad],
          [
            "Success rate",
            ok + bad ? Math.round((ok / (ok + bad)) * 100) + "%" : "—",
          ],
        ].map(([key, v], i) => {
          const I = [Workflow, CircleCheck, AlertCircle, Activity][i];
          return (
            <div key={key}>
              <small>
                <I />
                {key}
              </small>
              <strong>{v}</strong>
            </div>
          );
        })}
      </div>
      <div className="card">
        <div className="row">
          <b>Last seven days</b>
          <span className="spacer" />
          <small>
            {server
              ? flows.filter((w) => w.active).length + " active workflows"
              : "Browser demo"}{" "}
            · {runs.length} retained {runs.length === 1 ? "run" : "runs"}
          </small>
        </div>
        <div className="chart">
          {days.map(({ d, ok, bad }) => (
            <div key={String(d)} title={ok + " successful, " + bad + " failed"}>
              <small>{ok + bad}</small>
              <div
                style={{ height: (bad / max) * 80, background: "#dd786e" }}
              />
              <div style={{ height: (ok / max) * 80, background: "#368bc2" }} />
              <small>{d.toLocaleDateString("en", { weekday: "short" })}</small>
            </div>
          ))}
        </div>
        <small>
          Blue shows successes and coral shows failures. Cancelled and pending
          runs are excluded.
        </small>
      </div>
    </>
  );
}

import { route } from "./templates";
import { block, order, type Kind } from "./engine";
export function RuleBuilder({ add }: { add: (f: Flow) => void }) {
  const [field, set] = useState("amount"),
    [comparison, compare] = useState(">"),
    [threshold, value] = useState("10000"),
    [yes, positive] = useState("Notify"),
    [no, negative] = useState("Record"),
    [start, trigger] = useState("Form"),
    [error, warn] = useState("");
  function build() {
    try {
      const draft = route("Route by " + field, field, threshold, {
        name: "Aria Shah",
        [field]: Number(threshold) + 1,
      });
      draft.nodes[0] = block(start as Kind, 0, 0, start, {}, "step1");
      draft.nodes[1].data.config.operator = comparison;
      draft.nodes[1].data.label = "Check " + field;
      for (const [i, t] of [yes, no].entries()) {
        const n = draft.nodes[i + 2],
          tag = i ? "standard" : "priority";
        const config: Record<string, string> =
          t === "Record"
            ? { table: tag }
            : t === "Notify"
              ? { message: tag + " · {{trigger.name}}" }
              : { field: "queue", value: tag };
        draft.nodes[i + 2] = block(
          t as Kind,
          n.position.x,
          n.position.y,
          t + " " + tag,
          config,
          n.id,
        );
      }
      order(draft);
      add(draft);
    } catch (e) {
      warn(String(e));
    }
  }
  const select = (
    name: string,
    v: string,
    fn: (s: string) => void,
    options: string[],
  ) => (
    <label>
      {name}
      <select aria-label={name} value={v} onChange={(e) => fn(e.target.value)}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
  const actions = ["Notify", "Record", "Set"];
  return (
    <form
      className="card builder"
      onSubmit={(e) => {
        e.preventDefault();
        build();
      }}
    >
      <div className="rule">
        {select("Trigger", start, trigger, [
          "Form",
          "Manual",
          "Webhook",
          "Schedule",
        ])}
        {select("Field", field, set, ["amount", "units", "quantity", "score"])}
        {select("Comparison", comparison, compare, [">", "<", "=", "!="])}
        <label>
          Threshold
          <input
            type="number"
            min="-1000000000"
            max="1000000000"
            step="any"
            required
            value={threshold}
            onChange={(e) => value(e.target.value)}
          />
        </label>
        {select("When true", yes, positive, actions)}
        {select("Otherwise", no, negative, actions)}
      </div>
      <p>
        When {field} {comparison} {threshold}, use {yes} for the priority path.
        Otherwise use {no} for the standard path. Review the draft in the editor
        before activation.
      </p>
      {error && <p className="error">{error}</p>}
      <button className="primary">Create draft</button>
    </form>
  );
}
