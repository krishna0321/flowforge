import { Component, useState, useEffect, useRef } from "react";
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
import { Metrics, Results, RuleBuilder } from "./Workspace";
import "./polish.css";
import { RunReview } from "./Review";
import { Welcome } from "./Welcome";
import { Security } from "./Security";
import { storage, temporary, verifySample } from "./store";
import { safeError } from "./privacy";
import { versionKey } from "./StudioTools";
import { ChevronsUpDown, CalendarClock } from "lucide-react";

import { Editor } from "./Editor";
import { templates, template, example } from "./templates";
import { importBatch, services, schema, type Flow, type Run } from "./engine";
import { Icon, download, nameOf } from "./ui";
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
const templateHash = (name: string) =>
  "#template/" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const sharedTemplate = templates.find(
  ([w]) => templateHash(w.name) === location.hash,
)?.[0];
function App() {
  const [email, login] = useState(
      server ? "" : temporary ? "Temporary session" : "Browser demo",
    ),
    [ready, setReady] = useState(!server);
  const [initial] = useState(() =>
      server ? { flows: [], runs: [] } : (local() ?? demo()),
    ),
    [flows, setFlows] = useState<Flow[]>(initial.flows),
    [runs, setRuns] = useState<Run[]>(initial.runs);
  const [switcher, switchFlows] = useState(false);
  const saveFailure = useRef("");

  const [current, choose] = useState(
      (!server && storage.getItem("forge-current")) || initial.flows[0]?.id,
    ),
    [page, go] = useState(
      sharedTemplate
        ? "Templates"
        : location.hash === "#guide"
          ? "Guide"
          : location.hash === "#welcome"
            ? "Welcome"
            : "Editor",
    ),
    [msg, tell] = useState(""),
    [saved, status] = useState("Saved"),
    [busy, setBusy] = useState(false),
    [live, setLive] = useState<Run>(),
    [q, search] = useState(sharedTemplate?.name ?? ""),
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
  useEffect(() => {
    if (!server && f)
      try {
        storage.setItem("forge-current", f.id);
      } catch {
        toast("Could not remember this workflow.");
      }
  }, [f?.id]);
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
        saveFailure.current = "";
      } catch (e) {
        saveFailure.current =
          e instanceof DOMException
            ? "Browser storage unavailable. Export before leaving."
            : safeError(e);
        status("Unsaved");
        if (!pending.current) toast(saveFailure.current);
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
            if (saveFailure.current) throw Error(saveFailure.current);
            verifySample(draft);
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
      if ((server || saveFailure.current) && saved !== "Saved") {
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
      tell("");
      go(p);
      switchFlows(false);
      skip(0);
      search("");
      setFilter("All");
    } catch (e) {
      toast(safeError(e));
    }
  }
  async function add(v: Flow) {
    try {
      await flush();
      const newFlow = await create(v);
      setFlows((fs) => [newFlow, ...fs]);
      choose(newFlow.id);
      setLive(undefined);
      tell("");
      go("Editor");
      switchFlows(false);
      guide(false);
    } catch (e) {
      toast(safeError(e));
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
      toast(
        r.status === "Successful" ? "Workflow completed" : r.error || r.status,
      );
    } catch (e) {
      toast(safeError(e));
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

  const filtered = runs.filter(
    (r) =>
      (r.flow.name + " " + r.id + " " + r.steps.map((s) => s.label).join(" "))
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (filter === "All" || r.status === filter),
  );
  const history = (list: Run[]) => (
    <div className="list">
      {!list.length && (
        <p>
          {runs.length
            ? "No runs match these filters."
            : "No runs yet. Open a workflow and choose Run."}
        </p>
      )}
      {list.map((r) => (
        <RunReview
          key={r.id}
          r={r}
          previous={runs.find(
            (x) =>
              x.flow.id === r.flow.id &&
              x.start < r.start &&
              ["Successful", "Failed", "Cancelled"].includes(x.status),
          )}
          restore={add}
          retry={
            server
              ? () => {
                  void api("runs/" + r.id + "/retry", "POST", {})
                    .then(refresh)
                    .catch((e) => toast(safeError(e)));
                }
              : undefined
          }
        />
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
                <span>{p}</span>
              </button>
            );
          })}
        </nav>
        <div className="workspace">
          <div className="brand">
            <strong>FlowForge</strong>
            <span>/</span>
            <button onClick={() => nav("Workflows")}>Personal workspace</button>
            {view === "Editor" && (
              <>
                <span className="wide">/</span>
                <button
                  className="wide flow-switch"
                  onClick={() => switchFlows(!switcher)}
                >
                  {f.name}
                  <ChevronsUpDown />
                </button>
              </>
            )}
            <span className="spacer" />
            <button className="wide" onClick={fresh}>
              <Plus />
              New
            </button>
            <button
              className="account"
              title="Privacy and settings"
              onClick={() => nav("Settings")}
            >
              <small>{email}</small>
            </button>
            {switcher && (
              <div className="menu flow-menu">
                <h4>Switch workflow</h4>
                {flows.map((w) => (
                  <button
                    className={w.id === f?.id ? "on" : ""}
                    key={w.id}
                    onClick={() => nav("Editor", w.id)}
                  >
                    <Workflow />
                    {w.name}
                  </button>
                ))}
                <button onClick={() => switchFlows(false)}>Close</button>
              </div>
            )}
          </div>
          {saved === "Unsaved" && (
            <div className="unsaved" role="alert">
              <span>
                Unsaved changes.{" "}
                {saveFailure.current ||
                  "Check the workflow and try saving again."}
              </span>
              <button onClick={() => download(f)}>Export draft</button>
            </div>
          )}
          {view === "Editor" ? (
            <Editor
              key={f.id}
              flush={flush}
              restore={add}
              {...{
                f,
                change,
                run,
                busy,
                saved: temporary && saved === "Saved" ? "In memory" : saved,
                toast,
              }}
              result={live?.flow.id === f.id ? live : undefined}
              save={() => {
                pending.current = f;
                flush()
                  .then(() => toast(temporary ? "Saved in memory" : "Saved"))
                  .catch((e) => toast(String(e)));
              }}
              stop={() => ctrl.current.abort()}
            />
          ) : (
            <main>
              <article>
                {view === "Welcome" ? (
                  <Welcome open={add} nav={nav} />
                ) : (
                  <h2>
                    {view}
                    {["Dashboard", "Workflows"].includes(view) && (
                      <button className="primary" onClick={fresh}>
                        <Plus />
                        New workflow
                      </button>
                    )}
                  </h2>
                )}
                {view === "Dashboard" && (
                  <>
                    <Metrics runs={runs} flows={flows} />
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
                              if (upload.size > 950000)
                                throw Error("Maximum backup size is 950 KB");
                              const value = JSON.parse(await upload.text());
                              if (Array.isArray(value)) {
                                await flush();
                                const drafts = importBatch(value);
                                if (
                                  !confirm(
                                    "Import " +
                                      drafts.length +
                                      " workflows as new inactive copies?",
                                  )
                                )
                                  return;
                                const created: Flow[] = server
                                  ? await api("import", "POST", {
                                      flows: drafts,
                                    })
                                  : drafts;
                                const next = [...created, ...flows];
                                if (!server) persist({ flows: next, runs });
                                setFlows(next);
                                search("");
                                setFilter("All");
                                skip(0);
                                toast("Imported " + created.length + " drafts");
                              } else {
                                if (upload.size > 90000)
                                  throw Error("90 KB maximum per flow");
                                await add(value);
                              }
                            } catch (e) {
                              toast(safeError(e));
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
                                add({
                                  ...w,
                                  name: w.name.slice(0, 85) + " copy",
                                })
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
                                      " and its saved versions? Run history is retained.",
                                  )
                                )
                                  try {
                                    await flush();
                                    if (server)
                                      await api("flows/" + w.id, "DELETE");
                                    if (!server)
                                      storage.removeItem(versionKey(w.id));
                                    setFlows((fs) =>
                                      fs.filter((a) => a.id !== w.id),
                                    );
                                    skip(0);
                                  } catch (e) {
                                    toast(safeError(e));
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
                      Guided rule builder
                    </button>
                    {builder && <RuleBuilder add={add} />}
                    <p>
                      Fictional inputs. HTTP steps need an internet connection.
                    </p>
                    <label className="search">
                      <Search />
                      <input
                        value={q}
                        placeholder="Search templates and nodes"
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                    {!templates.some(([w, d]) =>
                      (
                        w.name +
                        d +
                        w.nodes.map((n) => nameOf(n.type)).join(" ")
                      )
                        .toLowerCase()
                        .includes(q.toLowerCase()),
                    ) && <p>No matching templates.</p>}
                    <div className="grid collection">
                      {templates
                        .filter(([w, d]) =>
                          (
                            w.name +
                            d +
                            w.nodes.map((n) => nameOf(n.type)).join(" ")
                          )
                            .toLowerCase()
                            .includes(q.toLowerCase()),
                        )
                        .map(([w, d]) => (
                          <div className="card" key={w.id}>
                            <div className="chain">
                              {w.nodes.map((n) => (
                                <span title={nameOf(n.type)} key={n.id}>
                                  <Icon type={n.type} />
                                </span>
                              ))}
                            </div>
                            <h3>{w.name}</h3>
                            <p>{d}</p>
                            <details>
                              <summary>Preview input</summary>
                              <pre>{w.sample}</pre>
                              {w.nodes.map((n) => (
                                <small key={n.id}>
                                  {n.data.label} · {nameOf(n.type)}
                                </small>
                              ))}
                            </details>
                            <div className="row">
                              <button
                                className="outline"
                                onClick={() => add(w)}
                              >
                                Use template
                              </button>
                              {!server && (
                                <button
                                  title="Copy public template link"
                                  aria-label={"Copy link to " + w.name}
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(
                                        location.origin +
                                          "/?private=1" +
                                          templateHash(w.name),
                                      );
                                      toast(
                                        "Template link copied. Your edits stay private.",
                                      );
                                    } catch {
                                      toast(
                                        "Clipboard unavailable. Try allowing clipboard access.",
                                      );
                                    }
                                  }}
                                >
                                  <Copy />
                                  Copy link
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                    </div>
                  </>
                )}
                {view === "History" && (
                  <>
                    <div className="row">
                      <label className="search">
                        <Search />
                        <input
                          value={q}
                          placeholder="Workflow, step or run ID"
                          onChange={(e) => search(e.target.value)}
                        />
                      </label>
                      <select
                        aria-label="Run status"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        {[
                          "All",
                          "Successful",
                          "Failed",
                          "Cancelled",
                          "Running",
                          "Pending",
                        ].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                      <button
                        className="outline"
                        onClick={() =>
                          download(filtered, "execution-history.json")
                        }
                      >
                        <Download />
                        Export results
                      </button>
                    </div>
                    {history(filtered)}
                  </>
                )}
                {["Inbox", "Records"].includes(view) && (
                  <Results
                    key={view}
                    runs={runs}
                    records={view === "Records"}
                    example={() => add(templates[0][0])}
                  />
                )}
                {view === "Integrations" && (
                  <>
                    {Object.entries(services).map(([k, v]) => (
                      <div className="card service" key={k}>
                        <h3>{k}</h3>
                        <pre>GET {v}</pre>
                        <button
                          className="outline"
                          onClick={() =>
                            add(
                              templates.find(([w]) =>
                                w.nodes.some(
                                  (n) =>
                                    n.type === "HTTP" &&
                                    n.data.config.service === k,
                                ),
                              )![0],
                            )
                          }
                        >
                          <Play />
                          Open example
                        </button>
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
                    {view === "Settings" && (
                      <Security flows={flows} toast={toast} />
                    )}
                    {view === "Settings" && (
                      <section className="card retention">
                        <div>
                          <b>Run history</b>
                          <p>
                            {server
                              ? "Clear all completed runs for this account, including older pages. This also removes their webhook retry identifiers."
                              : "Keep up to 12 recent runs in this workspace."}{" "}
                            Clearing removes related records and inbox items.
                            Workflows and versions stay available.
                          </p>
                        </div>
                        <button
                          disabled={busy || !runs.length}
                          className="outline"
                          onClick={async () => {
                            if (
                              !confirm(
                                "Permanently clear completed runs, records and inbox items in this workspace?",
                              )
                            )
                              return;
                            try {
                              await flush();
                              if (server) {
                                await api("history", "DELETE", {
                                  confirm: "clear-completed",
                                });
                                await refresh();
                              } else {
                                persist({ flows, runs: [] });
                                setRuns([]);
                              }
                              setLive(undefined);
                              toast("Completed runs cleared");
                            } catch (e) {
                              toast(safeError(e));
                            }
                          }}
                        >
                          <Trash2 />
                          Clear history
                        </button>
                      </section>
                    )}
                    {view === "Guide" && (
                      <div className="card getting-started">
                        <h3>Try order routing</h3>
                        <p>
                          FlowForge runs a set of connected steps. A trigger
                          starts the workflow, a rule chooses a branch, and an
                          action records the result.
                        </p>
                        <ol>
                          <li>
                            Create the example below. Open Test data and choose
                            Test boundaries.
                          </li>
                          <li>
                            At ₹10,000 the order is saved. At ₹10,001 it goes to
                            the priority inbox. Select either test value and run
                            the workflow.
                          </li>
                          <li>
                            Run the other value. Expand the latest result in
                            History and choose Compare previous.
                          </li>
                        </ol>
                        <div className="row">
                          <button
                            className="primary"
                            onClick={() => add(templates[0][0])}
                          >
                            Create order example
                          </button>
                          <a
                            href="/FlowForge-Guide.pdf"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open PDF guide
                          </a>
                        </div>
                      </div>
                    )}
                    <h3>Workspace</h3>
                    {view === "Settings" && (
                      <div className="card">
                        <h3>
                          <CalendarClock />
                          Automation settings
                        </h3>
                        <p>
                          {server
                            ? "Schedules run while the local server is open. Manage keys on each trigger."
                            : "This browser runs samples on demand. Scheduled jobs and incoming webhook keys are available in the local app."}
                        </p>
                        {flows
                          .filter((w) =>
                            w.nodes.some((n) =>
                              ["Schedule", "Webhook", "Form"].includes(n.type),
                            ),
                          )
                          .map((w) => (
                            <button
                              key={w.id}
                              onClick={() => nav("Editor", w.id)}
                            >
                              {w.name} ·{" "}
                              {w.active
                                ? "Active"
                                : server
                                  ? "Draft"
                                  : "Sample"}
                            </button>
                          ))}
                      </div>
                    )}
                    <p>
                      {server
                        ? "Local SQLite · " + email
                        : "Browser demo · fictional examples · up to 12 recent runs."}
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
                              "Erase changes, versions and history for this demo workspace?",
                            )
                          ) {
                            flows.forEach((w) =>
                              storage.removeItem(versionKey(w.id)),
                            );
                            storage.removeItem("forge-current");
                            storage.removeItem(key);
                            location.reload();
                          }
                        }}
                      >
                        Reset demo
                      </button>
                    )}
                    <h3>Quick start</h3>
                    <p>
                      Set Amount to 8000 under Test data and run Order routing.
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
class WorkspaceGuard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return <App />;
    return (
      <main>
        <section className="auth card">
          <h2>Workspace unavailable</h2>
          <p>
            Reload to try again. If this continues, check the saved data before
            making more changes.
          </p>
          <button className="primary" onClick={() => location.reload()}>
            Reload workspace
          </button>
          {!server && !temporary && (
            <p>
              <a href="/?private=1">Start a temporary session</a> to keep
              working separately.
            </p>
          )}
        </section>
      </main>
    );
  }
}
createRoot(document.getElementById("root")!).render(<WorkspaceGuard />);
