import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Workflow,
  LayoutDashboard,
  Layers,
  History,
  Blocks,
  Bell,
  Settings,
  BookOpen,
  Plus,
  Upload,
  Star,
  Copy,
  Download,
  Trash2,
  Search,
  PanelTop,
  ArrowUpDown,
  Play,
  Database,
} from "lucide-react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { Editor } from "./Editor";
import { templates, template, route, example } from "./templates";
import { services, schema, type Flow, type Run } from "./engine";
import { Icon, download, pretty } from "./ui";
import {
  demo,
  server,
  api,
  local,
  key,
  persist,
  create,
  runFlow,
} from "./store";
const sections = [
  "Editor",
  "Dashboard",
  "Workflows",
  "Templates",
  "History",
  "Integrations",
  "Inbox",
  "Records",
  "Guide",
  "Settings",
];
const icons = [
  Workflow,
  LayoutDashboard,
  Layers,
  PanelTop,
  History,
  Blocks,
  Bell,
  Database,
  BookOpen,
  Settings,
];
function Account({ done }: { done: (email: string) => void }) {
  const [mode, set] = useState("login"),
    [msg, error] = useState("");
  return (
    <main>
      <form
        className="auth"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            const data = await api(
              mode,
              "POST",
              Object.fromEntries(new FormData(e.currentTarget)),
            );
            if (data.recovery)
              alert(
                "Save your one-time recovery code offline.\n" + data.recovery,
              );
            done(data.email);
          } catch (e) {
            error(String(e));
          }
        }}
      >
        <h2>
          <img alt="" src="/logo.svg" />
          FlowForge
        </h2>
        <h3>
          {mode === "login"
            ? "Sign in"
            : mode === "register"
              ? "Create account"
              : "Reset password"}
        </h3>
        <label>
          Email
          <input required name="email" type="email" />
        </label>
        <label>
          {mode === "reset" ? "New password" : "Password"}
          <input
            required
            name="password"
            type="password"
            minLength={12}
            placeholder="12 characters or more"
          />
        </label>
        {mode === "reset" && (
          <label>
            Recovery code
            <input required name="recovery" />
          </label>
        )}
        <p className="error">{msg}</p>
        <button className="primary">Continue</button>
        {["login", "register", "reset"]
          .filter((s) => s !== mode)
          .map((s) => (
            <button type="button" key={s} onClick={() => set(s)}>
              {s === "login"
                ? "Sign in"
                : s === "reset"
                  ? "Forgot password?"
                  : "Register"}
            </button>
          ))}
      </form>
    </main>
  );
}
function App() {
  const [email, login] = useState(server ? "" : "Browser demo"),
    [ready, setReady] = useState(!server);
  const [initial] = useState(() =>
      server ? { flows: [], runs: [] } : (local() ?? demo()),
    ),
    [flows, setFlows] = useState<Flow[]>(initial.flows),
    [runs, setRuns] = useState<Run[]>(initial.runs);
  const [current, choose] = useState(initial.flows[0]?.id),
    [page, go] = useState(location.hash === "#welcome" ? "Welcome" : "Editor"),
    [msg, tell] = useState(""),
    [saved, status] = useState("Saved"),
    [busy, setBusy] = useState(false),
    [live, setLive] = useState<Run>(),
    [q, search] = useState(""),
    [filter, setFilter] = useState("All"),
    [sort, sortBy] = useState(false),
    [offset, skip] = useState(0),
    [grid, toggle] = useState(false),
    [builder, guide] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    timer = useRef(0),
    pending = useRef<Flow | null>(null),
    queue = useRef(Promise.resolve()),
    ctrl = useRef(new AbortController());
  const f = flows.find((w) => w.id === current) ?? flows[0];
  function toast(s: string) {
    tell(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => tell(""), 4000);
  }
  async function refresh() {
    const [fs, rs] = await Promise.all([api("flows"), api("runs")]);
    setFlows(fs);
    setRuns(rs);
  }
  useEffect(() => {
    if (server)
      api("me")
        .then((u) => login(u.email))
        .catch(() => {})
        .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (server && email) refresh().catch((e) => toast(String(e)));
  }, [email]);
  useEffect(() => {
    if (!server)
      try {
        persist({ flows, runs });
      } catch {
        status("Storage full");
        toast("Storage full. Export your work before leaving.");
      }
  }, [flows, runs]);
  function flush() {
    const draft = pending.current;
    if (draft) {
      pending.current = null;
      queue.current = queue.current
        .catch(() => {})
        .then(async () => {
          try {
            schema.parse(draft);
            if (server) await api("flows/" + draft.id, "PUT", draft);
            if (!pending.current) {
              status("Saved");
            }
          } catch (e) {
            status("Unsaved");
            if (!pending.current) pending.current = draft;
            throw e;
          }
        });
    }
    return queue.current;
  }
  useEffect(() => {
    const t = setTimeout(() => flush().catch((e) => toast(String(e))), 650);
    return () => clearTimeout(t);
  }, [flows]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (server && saved !== "Saved") {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saved]);
  function change(v: Flow) {
    pending.current = v;
    status("Saving…");
    setFlows((fs) => fs.map((a) => (a.id === v.id ? v : a)));
    if (!busy) setLive(undefined);
  }
  async function nav(p: string, id?: string) {
    try {
      await flush();
      if (server && p !== "Editor" && !busy) await refresh();
      if (id) {
        choose(id);
        setLive(undefined);
      }
      go(p);
      skip(0);
      search("");
      setFilter("All");
    } catch (e) {
      toast(String(e));
    }
  }
  async function add(v: Flow) {
    try {
      await flush();
      const newFlow = await create(v);
      setFlows((fs) => [newFlow, ...fs]);
      choose(newFlow.id);
      setLive(undefined);
      go("Editor");
      guide(false);
    } catch (e) {
      toast(String(e));
    }
  }
  async function run() {
    if (busy) return;
    try {
      await flush();
      setBusy(true);
      ctrl.current = new AbortController();
      const r = await runFlow(f, ctrl.current.signal, setLive);
      setLive(r);
      setRuns((rs) => [r, ...rs].slice(0, server ? 100 : 12));
      toast(r.error || "Workflow completed");
    } catch (e) {
      toast(String(e));
    } finally {
      setBusy(false);
    }
  }
  const recent = flows
    .filter(
      (w) =>
        w.name.toLowerCase().includes(q.toLowerCase()) &&
        (filter === "All" || (filter === "Favorites" ? w.favorite : w.active)),
    )
    .sort((a, b) =>
      sort ? a.name.localeCompare(b.name) : b.updated - a.updated,
    );
  const ok = runs.filter((r) => r.status === "Successful").length;
  const history = (list: Run[]) => (
    <div className="list">
      {!list.length && <p>No runs yet. Open a workflow and choose Run.</p>}
      {list.map((r) => (
        <details key={r.id}>
          <summary>
            {r.flow.name} · <b className={r.status}>{r.status}</b> ·{" "}
            {new Date(r.start).toLocaleString()}
          </summary>
          <pre>{pretty(r.error || r.input)}</pre>
          {r.steps.map((s) => (
            <details key={s.id}>
              <summary>
                {s.label} · {s.status} · {s.ms} ms
              </summary>
              <pre>{pretty(s)}</pre>
            </details>
          ))}
          <button
            onClick={() => add({ ...r.flow, name: r.flow.name + " snapshot" })}
          >
            Restore as copy
          </button>
          {server && r.status === "Failed" && (
            <button
              onClick={() =>
                api("runs/" + r.id + "/retry", "POST", {})
                  .then(refresh)
                  .catch((e) => toast(String(e)))
              }
            >
              Retry
            </button>
          )}
        </details>
      ))}
    </div>
  );
  const fresh = () => add(template("Untitled workflow", example, [["Manual"]]));
  if (!ready) return <main>Loading workspace…</main>;
  if (!email) return <Account done={login} />;
  const view = page === "Editor" && !f ? "Workflows" : page;
  return (
    <>
      <div className="shell">
        <nav>
          <button
            className="logo"
            title="FlowForge home"
            onClick={() => nav("Welcome")}
          >
            <img alt="" src="/logo.svg" />
          </button>
          {sections.map((p, i) => {
            const I = icons[i];
            return (
              <button
                title={p}
                aria-label={p}
                key={p}
                className={p === view ? "on" : ""}
                onClick={() => nav(p)}
              >
                <I />
              </button>
            );
          })}
        </nav>
        <div className="workspace">
          <div className="brand">
            <strong>FlowForge</strong>
            <span>/</span>
            <button onClick={() => nav("Workflows")}>Personal workspace</button>
            <span className="spacer" />
            <small>{email}</small>
          </div>
          {view === "Editor" ? (
            <Editor
              key={f.id}
              {...{ f, change, run, busy, saved, toast }}
              result={live?.flow.id === f.id ? live : undefined}
              save={() => {
                pending.current = f;
                flush()
                  .then(() => toast("Saved"))
                  .catch((e) => toast(String(e)));
              }}
              stop={() => ctrl.current.abort()}
            />
          ) : (
            <main>
              <article>
                <h2>
                  {view === "Welcome"
                    ? "Build a workflow, one step at a time."
                    : view}
                  {["Dashboard", "Workflows"].includes(view) && (
                    <button className="primary" onClick={fresh}>
                      <Plus />
                      New workflow
                    </button>
                  )}
                </h2>
                {view === "Welcome" && (
                  <>
                    <p>
                      Connect a trigger to decisions and actions. Inspect the
                      data at every step.
                    </p>
                    <div className="row">
                      <button className="primary" onClick={() => nav("Editor")}>
                        <Play />
                        {server ? "Open studio" : "Try demo"}
                      </button>
                      <button onClick={() => nav("Templates")}>
                        Browse templates
                      </button>
                    </div>
                    <h3>Features</h3>
                    <p>
                      Visual branching, structured data, read-only API requests
                      and replayable snapshots. Open Guide for shortcuts and
                      privacy.
                    </p>
                  </>
                )}
                {view === "Dashboard" && (
                  <>
                    <p>Based on the latest {runs.length} retained runs.</p>
                    <div className="grid">
                      {Object.entries({
                        Workflows: flows.length,
                        ...(server
                          ? { Active: flows.filter((w) => w.active).length }
                          : {}),
                        Successful: ok,
                        Failed: runs.filter((r) => r.status === "Failed")
                          .length,
                        "Success rate": runs.length
                          ? Math.round((ok / runs.length) * 100) + "%"
                          : "—",
                      }).map(([k, v]) => (
                        <div className="card" key={k}>
                          {k}
                          <h2>{v}</h2>
                        </div>
                      ))}
                    </div>
                    <h3>Last seven days</h3>
                    <div className="trend">
                      {Array.from({ length: 7 }, (_, i) => {
                        const d = new Date();
                        d.setDate(d.getDate() - 6 + i);
                        const count = runs.filter(
                          (r) =>
                            new Date(r.start).toDateString() ===
                            d.toDateString(),
                        ).length;
                        return (
                          <div key={i}>
                            {count}
                            <div
                              style={{
                                height:
                                  3 + (count / Math.max(runs.length, 1)) * 74,
                              }}
                            />
                            {d.toLocaleDateString("en", { weekday: "short" })}
                          </div>
                        );
                      })}
                    </div>
                    <h3>Recent runs</h3>
                    {history(runs.slice(0, 4))}
                    <h3>Recently edited</h3>
                  </>
                )}
                {["Workflows", "Dashboard"].includes(view) && (
                  <>
                    <div className="row">
                      <label className="search">
                        <Search />
                        <input
                          placeholder="Search workflows"
                          value={q}
                          onChange={(e) => {
                            search(e.target.value);
                            skip(0);
                          }}
                        />
                      </label>
                      <select
                        aria-label="Filter"
                        value={filter}
                        onChange={(e) => {
                          setFilter(e.target.value);
                          skip(0);
                        }}
                      >
                        <option>All</option>
                        <option>Favorites</option>
                        {server && <option>Active</option>}
                      </select>
                      <button
                        title="Sort by name or date"
                        onClick={() => sortBy(!sort)}
                      >
                        <ArrowUpDown />
                        {sort ? "Name" : "Recent"}
                      </button>
                      <button onClick={() => toggle(!grid)}>
                        {grid ? "List" : "Grid"}
                      </button>
                      <button onClick={() => file.current?.click()}>
                        <Upload />
                        Import
                      </button>
                      <input
                        hidden
                        ref={file}
                        type="file"
                        accept=".json"
                        onChange={async (e) => {
                          const upload = e.target.files?.[0];
                          e.target.value = "";
                          if (upload)
                            try {
                              if (upload.size > 90000)
                                throw Error("90 KB maximum");
                              await add(JSON.parse(await upload.text()));
                            } catch (e) {
                              toast(String(e));
                            }
                        }}
                      />
                    </div>
                    {!recent.length && (
                      <p>No matches. Create a workflow or open Templates.</p>
                    )}
                    <div className={grid ? "grid" : "list"}>
                      {recent.slice(offset, offset + 8).map((w) => (
                        <div className={grid ? "card" : "row item"} key={w.id}>
                          <button onClick={() => nav("Editor", w.id)}>
                            <Workflow />
                            {w.name}
                          </button>
                          <span className="spacer" />
                          <small>
                            {w.nodes.length} nodes {w.active ? "· Active" : ""}
                          </small>
                          <div className="row">
                            <button
                              title="Favorite"
                              onClick={() =>
                                change({ ...w, favorite: !w.favorite })
                              }
                            >
                              <Star fill={w.favorite ? "orange" : "none"} />
                            </button>
                            <button
                              title="Duplicate"
                              onClick={() =>
                                add({ ...w, name: w.name + " copy" })
                              }
                            >
                              <Copy />
                            </button>
                            <button title="Export" onClick={() => download(w)}>
                              <Download />
                            </button>
                            <button
                              title="Delete"
                              onClick={async () => {
                                if (
                                  confirm(
                                    "Delete " +
                                      w.name +
                                      "? History is retained.",
                                  )
                                )
                                  try {
                                    await flush();
                                    if (server)
                                      await api("flows/" + w.id, "DELETE");
                                    setFlows((fs) =>
                                      fs.filter((a) => a.id !== w.id),
                                    );
                                    skip(0);
                                  } catch (e) {
                                    toast(String(e));
                                  }
                              }}
                            >
                              <Trash2 />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="row">
                      {offset > 0 && (
                        <button onClick={() => skip(offset - 8)}>
                          Previous
                        </button>
                      )}
                      {recent.length > offset + 8 && (
                        <button onClick={() => skip(offset + 8)}>Next</button>
                      )}
                    </div>
                  </>
                )}
                {view === "Templates" && (
                  <>
                    <button className="outline" onClick={() => guide(!builder)}>
                      Guided order builder
                    </button>
                    {builder && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const val = String(
                            new FormData(e.currentTarget).get("threshold"),
                          );
                          add(route("Custom routing", "amount", val));
                        }}
                      >
                        <label>
                          Send an alert above this amount and store other orders
                          <input
                            name="threshold"
                            type="number"
                            required
                            defaultValue="10000"
                          />
                        </label>
                        <button>Create draft</button>
                      </form>
                    )}
                    <p>
                      Fictional inputs. HTTP steps need an internet connection.
                    </p>
                    <div className="grid">
                      {templates.map(([w, d]) => (
                        <div className="card" key={w.id}>
                          <Icon type={w.nodes[1].type} />
                          <h3>{w.name}</h3>
                          <p>{d}</p>
                          <button className="outline" onClick={() => add(w)}>
                            Use template
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {view === "History" && history(runs)}
                {["Inbox", "Records"].includes(view) && (
                  <>
                    <p>From successful runs in your retained history.</p>
                    {runs.flatMap((r) =>
                      r.steps
                        .filter(
                          (s) =>
                            r.status === "Successful" &&
                            s.status === "Successful" &&
                            r.flow.nodes.find((n) => n.id === s.id)?.type ===
                              (view === "Inbox" ? "Notify" : "Record"),
                        )
                        .map((s) => (
                          <div key={r.id + s.id}>
                            <b>{r.flow.name}</b>
                            <pre>{pretty(s.output)}</pre>
                          </div>
                        )),
                    )}
                  </>
                )}
                {view === "Integrations" && (
                  <>
                    {Object.entries(services).map(([k, v]) => (
                      <div key={k}>
                        <h3>{k}</h3>
                        <pre>GET {v}</pre>
                      </div>
                    ))}
                    <p>
                      Choose an HTTP request node and select a service. No keys
                      required. Weather data by{" "}
                      <a href="https://open-meteo.com/">Open-Meteo</a>.
                    </p>
                  </>
                )}
                {["Guide", "Settings"].includes(view) && (
                  <>
                    <h3>Workspace</h3>
                    <p>
                      {server
                        ? "Local SQLite · " + email
                        : "Browser demo · fictional examples · latest 12 runs retained in this browser."}
                    </p>
                    {server ? (
                      <button
                        className="outline"
                        onClick={async () => {
                          await api("logout", "POST", {});
                          location.reload();
                        }}
                      >
                        Sign out
                      </button>
                    ) : (
                      <button
                        className="outline"
                        onClick={() => {
                          if (
                            confirm(
                              "Erase demo changes and history on this browser?",
                            )
                          ) {
                            localStorage.removeItem(key);
                            location.reload();
                          }
                        }}
                      >
                        Reset demo
                      </button>
                    )}
                    <h3>Quick start</h3>
                    <p>
                      Change amount under Input to 8000 and run Order routing.
                      Open Records to see the saved order. Try 14500 and check
                      Inbox.
                    </p>
                    <p>
                      Drag nodes onto the canvas or click to add. Drag from
                      right to left handles, or use Connect from in the
                      inspector. Double-click a line to remove it. Hold Shift to
                      select a group. Use Ctrl + C, V, D, Z, Y and S to copy,
                      paste, duplicate, undo, redo and save.
                    </p>
                    <p>
                      Use {"{{trigger.name}}"} or {"{{previous.amount}}"} in
                      values. A failed filter skips its descendants. Loop
                      produces an indexed array of up to 20 copies.
                    </p>
                    <h3>Triggers and privacy</h3>
                    <p>
                      Demo triggers use sample input only. In the local app,
                      activate a schedule to run while the server is open.
                      Rotate a key on a form or webhook to accept authenticated
                      JSON posts.
                    </p>
                    <p>
                      Do not enter secrets or personal data. Inputs and outputs
                      are retained. HTTP steps contact fixed public services
                      without your workflow payload. A shared browser profile
                      shares its demo storage.
                    </p>
                  </>
                )}
              </article>
            </main>
          )}
        </div>
      </div>
      {msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
