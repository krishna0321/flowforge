import { useEffect, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  MiniMap,
  Controls,
  useReactFlow,
  applyNodeChanges,
  applyEdgeChanges,
} from "@xyflow/react";
import {
  Undo2,
  Redo2,
  Play,
  Plus,
  History,
  SlidersHorizontal,
  ChevronDown,
  Search,
  Ellipsis,
  Workflow,
  Copy,
  Trash2,
  X,
  Square,
  Check,
  GripVertical,
  Download,
  Save,
  LayoutGrid,
  ShieldCheck,
  Terminal,
  Braces,
  Map as MapIcon,
} from "lucide-react";
import {
  types,
  block,
  order,
  options,
  action,
  uid,
  ports,
  triggers,
  type Kind,
  type Flow,
  type Block,
  type Run,
} from "./engine";
import { Icon, nameOf, nodeTypes, pretty, download } from "./ui";
import { api, server } from "./store";
import { TestPanel, Versions } from "./StudioTools";
type Props = {
  restore: (f: Flow) => void;
  flush: () => Promise<void>;
  f: Flow;
  change: (f: Flow) => void;
  run: () => void;
  stop: () => void;
  busy: boolean;
  result?: Run;
  saved: string;
  save: () => void;
  toast: (s: string) => void;
};
export function Editor(p: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...p} />
    </ReactFlowProvider>
  );
}
function Canvas({
  restore,
  flush,
  f,
  change,
  run,
  stop,
  busy,
  result,
  saved,
  save,
  toast,
}: Props) {
  const [vertical, setVertical] = useState(innerWidth < 650);
  useEffect(() => {
    const resize = () => setVertical(innerWidth < 650);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const project = ({ x, y }: { x: number; y: number }) =>
    vertical ? { x: y, y: x * 0.56 } : { x, y };
  const inverse = ({ x, y }: { x: number; y: number }) =>
    vertical ? { x: y / 0.56, y: x } : { x, y };
  const rf = useReactFlow(),
    [lib, setLib] = useState(f.nodes.length <= 1 && innerWidth > 850),
    [showTest, show] = useState(innerWidth >= 1150 && f.nodes.length > 1),
    [versions, setVersions] = useState(false),
    [q, search] = useState(""),
    [tab, setTab] = useState(""),
    [menu, setMenu] = useState(false),
    [map, setMap] = useState(innerWidth > 700),
    [selected, select] = useState<string[]>([]),
    [links, selectLinks] = useState<string[]>([]),
    [preview, setPreview] = useState(""),
    [source, setSource] = useState(""),
    [port, setPort] = useState("out");
  const undo = useRef<Flow[]>([]),
    redo = useRef<Flow[]>([]),
    clip = useRef<Block[]>([]),
    copiedEdges = useRef<Flow["edges"]>([]),
    drag = useRef<Flow | null>(null),
    area = useRef<HTMLDivElement>(null);
  const node =
    selected.length === 1
      ? f.nodes.find((n) => n.id === selected[0])
      : undefined;
  const step = result?.steps.find((s) => s.id === node?.id);
  function edit(p: Partial<Flow>, record = true) {
    if (record) {
      undo.current = [...undo.current.slice(-49), f];
      redo.current = [];
    }
    change({ ...f, ...p, updated: Date.now() });
  }
  function history(back = true) {
    const a = back ? undo : redo,
      b = back ? redo : undo,
      v = a.current.pop();
    if (v) {
      b.current.push(f);
      change(v);
      select([]);
    }
  }
  function fit() {
    setTimeout(
      () => rf.fitView({ padding: 0.105, maxZoom: 1.15, duration: 240 }),
      100,
    );
  }
  function add(type: Kind, x?: number, y?: number) {
    const bounds = area.current!.getBoundingClientRect(),
      pos = rf.screenToFlowPosition({
        x: x ?? bounds.left + bounds.width / 2,
        y: y ?? bounds.top + bounds.height / 2,
      });
    if (x === undefined)
      while (
        f.nodes.some(
          (n) =>
            Math.abs(project(n.position).x - pos.x + 90) < 190 &&
            Math.abs(project(n.position).y - pos.y + 35) < 85,
        )
      )
        pos.y += 105;
    const point = inverse({ x: pos.x - 90, y: pos.y - 35 });
    if (f.nodes.length >= 40)
      return toast("A workflow can have up to 40 nodes.");
    const b = block(type, point.x, point.y, nameOf(type));
    edit({ nodes: [...f.nodes, b] });
    select([b.id]);
    if (innerWidth < 1100) setLib(false);
    if (!x) fit();
  }
  function remove() {
    edit({
      nodes: f.nodes.filter((n) => !selected.includes(n.id)),
      edges: f.edges.filter(
        (e) =>
          !selected.includes(e.source) &&
          !selected.includes(e.target) &&
          !links.includes(e.id),
      ),
    });
    select([]);
    selectLinks([]);
  }
  function copy() {
    copiedEdges.current = f.edges.filter(
      (e) => selected.includes(e.source) && selected.includes(e.target),
    );
    clip.current = f.nodes.filter((n) => selected.includes(n.id));
  }
  function paste() {
    const copies = clip.current.map((n) => ({
      ...n,
      id: uid(),
      position: { x: n.position.x + 35, y: n.position.y + 98 },
    }));
    if (copies.length) {
      const ids = new Map(clip.current.map((n, i) => [n.id, copies[i].id]));
      edit({
        nodes: f.nodes.concat(copies),
        edges: f.edges.concat(
          copiedEdges.current.map((e) => ({
            ...e,
            id: uid(),
            source: ids.get(e.source)!,
            target: ids.get(e.target)!,
          })),
        ),
      });
      select(copies.map((n) => n.id));
    }
  }
  function connect(a: string, b: string, h: string | null = "out") {
    const edges = [
      ...f.edges,
      { id: uid(), source: a, target: b, sourceHandle: h },
    ];
    try {
      order({ ...f, edges }, false);
      edit({ edges });
      setSource("");
    } catch (e) {
      toast(String(e));
    }
  }
  function arrange() {
    try {
      const level = new Map<string, number>(),
        rows = new Map<number, number>(),
        ns = order(f, false);
      for (const n of ns) {
        const i = Math.max(
          0,
          ...f.edges
            .filter((e) => e.target === n.id)
            .map((e) => 1 + level.get(e.source)!),
        );
        level.set(n.id, i);
        rows.set(i, (rows.get(i) || 0) + 1);
      }
      const count = new Map<number, number>();
      edit({
        nodes: f.nodes.map((n) => {
          const i = level.get(n.id);
          if (i === undefined) return n;
          const j = count.get(i) || 0;
          count.set(i, j + 1);
          return {
            ...n,
            position: { x: i * 272, y: (j - (rows.get(i)! - 1) / 2) * 180 },
          };
        }),
      });
      fit();
    } catch (e) {
      toast(String(e));
    }
  }
  useEffect(() => {
    setPreview("");
    setSource("");
  }, [node?.id]);
  useEffect(() => {
    fit();
  }, [tab, lib, vertical, showTest, versions, !!node]);
  useEffect(() => {
    if (busy || result) {
      setTab("Run log");
      if (innerWidth < 1150) {
        show(false);
        select([]);
        setLib(false);
        setVersions(false);
      }
    }
  }, [busy, result?.id]);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      if (e.key === "Escape") {
        select([]);
        setVersions(false);
        show(false);
        setMenu(false);
        setTab("");
      }
      if (e.key === "Delete" || e.key === "Backspace") remove();
      if (e.ctrlKey || e.metaKey) {
        const fn: Record<string, () => void> = {
          z: () => history(!e.shiftKey),
          y: () => history(false),
          c: copy,
          v: paste,
          d: () => {
            copy();
            paste();
          },
          s: save,
        };
        if (Object.hasOwn(fn, e.key.toLowerCase())) {
          e.preventDefault();
          fn[e.key.toLowerCase()]();
        }
      }
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  function update(label: string, config: Record<string, string>) {
    edit({
      nodes: f.nodes.map((n) =>
        n === node ? { ...n, data: { label, config } } : n,
      ),
    });
  }
  const c = node?.data.config || {},
    upstream = f.nodes.find((n) => n.id === source);
  return (
    <section className="editor">
      <header>
        <button
          title="Node library"
          className="add-node"
          onClick={() => {
            setLib(!lib);
            setVersions(false);
            if (!lib) show(false);
            if (innerWidth < 1100) select([]);
          }}
        >
          <Plus />
          <span className="wide">Add node</span>
        </button>
        <input
          className="title"
          aria-label="Workflow name"
          value={f.name}
          onChange={(e) => edit({ name: e.target.value })}
        />
        <small className="wide">
          <Check />
          {saved}
        </small>
        <span className="spacer" />
        <button
          className="wide"
          title="Undo"
          onClick={() => history()}
          disabled={!undo.current.length}
        >
          <Undo2 />
        </button>
        <button
          className="wide"
          title="Redo"
          onClick={() => history(false)}
          disabled={!redo.current.length}
        >
          <Redo2 />
        </button>
        {server && (
          <button
            onClick={() => {
              if (!f.active)
                try {
                  order(f);
                } catch (e) {
                  return toast(String(e));
                }
              edit({ active: !f.active });
            }}
          >
            {f.active ? "Active" : "Draft"}
          </button>
        )}
        <button
          title="Versions"
          className={versions ? "on" : ""}
          onClick={() => {
            setVersions(!versions);
            select([]);
            setLib(false);
          }}
        >
          <History />
        </button>
        <button className="primary" onClick={busy ? stop : run}>
          {busy ? <Square /> : <Play fill="currentColor" />}
          {busy ? "Stop" : "Run"}
          <span className="wide">workflow</span>
        </button>
        <button title="Workflow options" onClick={() => setMenu(!menu)}>
          <Ellipsis />
        </button>
        {menu && (
          <div className="menu" onClick={() => setMenu(false)}>
            <button onClick={save}>
              <Save />
              Save now
            </button>
            <button
              onClick={() => {
                try {
                  order(f);
                  toast("Graph is valid");
                } catch (e) {
                  toast(String(e));
                }
              }}
            >
              <ShieldCheck />
              Validate
            </button>
            <button onClick={arrange}>
              <LayoutGrid />
              Auto arrange
            </button>
            <button onClick={() => setMap(!map)}>
              <MapIcon />
              Toggle map
            </button>
            <button onClick={() => download(f)}>
              <Download />
              Export JSON
            </button>
          </div>
        )}
      </header>
      <div className="studio">
        {lib && (
          <aside>
            <h3>
              Node library
              <button title="Close library" onClick={() => setLib(false)}>
                <X />
              </button>
            </h3>
            <label className="search">
              <Search />
              <input
                placeholder="Search nodes"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </label>
            {["Triggers", "Logic", "Data", "Actions", "Canvas"].map(
              (group, i) => {
                const list = types
                  .slice([0, 4, 10, 21, 25][i], [4, 10, 21, 25, 26][i])
                  .filter((t) =>
                    (nameOf(t) + t).toLowerCase().includes(q.toLowerCase()),
                  );
                return list.length ? (
                  <div key={group}>
                    <h4>{group}</h4>
                    {list.map((t) => (
                      <button
                        className="tool"
                        key={t}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("node", t)}
                        onClick={() => add(t)}
                      >
                        <Icon type={t} />
                        {nameOf(t)}
                        <GripVertical />
                      </button>
                    ))}
                  </div>
                ) : null;
              },
            )}
          </aside>
        )}
        <div className="center">
          <div
            className="area"
            ref={area}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              const t = e.dataTransfer.getData("node") as Kind;
              if (types.includes(t)) add(t, e.clientX, e.clientY);
            }}
          >
            <div className="float">
              <button onClick={arrange}>
                <Workflow />
                Arrange
              </button>
              <button
                className={showTest && !node && !versions ? "on" : ""}
                onClick={() => {
                  select([]);
                  setVersions(false);
                  setLib(false);
                  show(node || versions ? true : !showTest);
                }}
              >
                <SlidersHorizontal />
                Test data
              </button>
            </div>
            <ReactFlow
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.105, maxZoom: 1.12 }}
              minZoom={0.12}
              deleteKeyCode={null}
              nodes={f.nodes.map((n) => ({
                ...n,
                position: project(n.position),
                measured: { width: 194, height: 78 },
                selected: selected.includes(n.id),
                data: {
                  ...n.data,
                  vertical,
                  status: result?.steps.find((s) => s.id === n.id)?.status,
                },
              }))}
              edges={f.edges.map((e) => {
                const s = result?.steps.find((s) => s.id === e.source),
                  live = s && s.port === (e.sourceHandle || "out");
                return {
                  ...e,
                  selected: links.includes(e.id),
                  animated: busy && live,
                  style: {
                    stroke: links.includes(e.id)
                      ? "#eb553b"
                      : live
                        ? "#10a47b"
                        : e.sourceHandle === "yes"
                          ? "#1ea78a"
                          : e.sourceHandle === "no"
                            ? "#d89747"
                            : "#91a3b2",
                    strokeWidth: 2,
                  },
                };
              })}
              onNodesChange={(changes) => {
                let ids = selected;
                for (const a of changes)
                  if (a.type === "select")
                    ids = a.selected
                      ? [...new Set([...ids, a.id])]
                      : ids.filter((i) => i !== a.id);
                if (ids !== selected) select(ids);
                if (changes.some((a) => a.type === "position"))
                  edit(
                    {
                      nodes: applyNodeChanges(
                        changes.map((a) =>
                          a.type === "position" && a.position
                            ? { ...a, position: inverse(a.position) }
                            : a,
                        ),
                        f.nodes,
                      ) as Block[],
                    },
                    !drag.current,
                  );
              }}
              onNodeDragStart={() => {
                drag.current = f;
                undo.current.push(f);
                redo.current = [];
              }}
              onNodeDragStop={() => (drag.current = null)}
              onEdgesChange={(changes) => {
                const edges = applyEdgeChanges(
                  changes,
                  f.edges.map((e) => ({
                    ...e,
                    selected: links.includes(e.id),
                  })),
                );
                selectLinks(edges.filter((e) => e.selected).map((e) => e.id));
              }}
              onConnect={(c) => connect(c.source, c.target, c.sourceHandle)}
              onEdgeDoubleClick={(_, e) =>
                edit({ edges: f.edges.filter((a) => a.id !== e.id) })
              }
              onPaneClick={() => {
                select([]);
                setMenu(false);
              }}
              onNodeClick={(_, n) => {
                setVersions(false);
                if (innerWidth < 1100) setLib(false);
                if (!selected.includes(n.id) && innerWidth < 800)
                  select([n.id]);
              }}
            >
              <Background gap={22} size={1.2} color="#c6cfd6" />
              <Controls showInteractive={false} orientation="horizontal" />
              {map && (
                <MiniMap
                  pannable
                  zoomable
                  nodeColor="#809da2"
                  style={{ width: 140, height: 85 }}
                />
              )}
            </ReactFlow>
          </div>
          <footer>
            {["Input", "Run log", "Output"].map((v, i) => (
              <button
                className={tab === v ? "on" : ""}
                key={v}
                onClick={() => setTab(tab === v ? "" : v)}
              >
                {i === 1 ? <Terminal /> : <Braces />}
                {v}
              </button>
            ))}
            <span className="spacer" />
            <small className="wide">
              {result?.status ||
                f.nodes.length + " nodes · " + f.edges.length + " connections"}
            </small>
            {tab && (
              <button title="Collapse" onClick={() => setTab("")}>
                <ChevronDown />
              </button>
            )}
          </footer>
          {tab && (
            <div className="drawer">
              {tab === "Input" ? (
                <textarea
                  aria-label="Sample JSON"
                  value={f.sample}
                  onChange={(e) => edit({ sample: e.target.value })}
                />
              ) : !result ? (
                "Run the workflow to see results."
              ) : tab === "Output" ? (
                <pre>
                  {result.error ||
                    pretty(
                      result.steps.findLast((s) => s.status === "Successful")
                        ?.output,
                    ) ||
                    result.error}
                </pre>
              ) : (
                <>
                  {result.error && <p className="error">{result.error}</p>}
                  {result.steps.map((s) => (
                    <button
                      key={s.id}
                      className="line"
                      onClick={() => {
                        setVersions(false);
                        select([s.id]);
                      }}
                    >
                      {s.label}
                      <span className="spacer" />
                      {s.status} · {s.ms} ms
                    </button>
                  ))}
                </>
              )}
            </div>
          )}
        </div>
        {versions && (
          <Versions
            f={f}
            toast={toast}
            flush={flush}
            restore={restore}
            close={() => setVersions(false)}
          />
        )}
        {!versions && !node && showTest && (
          <TestPanel
            f={f}
            result={result}
            edit={edit}
            toast={toast}
            close={() => show(false)}
          />
        )}
        {!versions && node && (
          <aside className="inspector">
            <h3>
              <Icon type={node.type} />
              {nameOf(node.type)}
              <button title="Close inspector" onClick={() => select([])}>
                <X />
              </button>
            </h3>
            <label>
              Label
              <input
                value={node.data.label}
                onChange={(e) => update(e.target.value, c)}
              />
            </label>
            {Object.entries(c).map(([k, v]) => {
              const props = {
                value: v,
                onChange: (e: { target: { value: string } }) =>
                  update(node.data.label, { ...c, [k]: e.target.value }),
              };
              return (
                <label key={k}>
                  {k}
                  {options[k] ? (
                    <select {...props}>
                      {options[k].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  ) : (
                    <textarea rows={v.length > 34 ? 4 : 1} {...props} />
                  )}
                </label>
              );
            })}
            <small>Step ID · {node.id}</small>
            {!triggers.includes(node.type) && node.type !== "Note" && (
              <>
                <label>
                  Connect from
                  <select
                    value={source}
                    onChange={(e) => {
                      setSource(e.target.value);
                      setPort(
                        ports(
                          f.nodes.find((n) => n.id === e.target.value) ?? node,
                        )[0],
                      );
                    }}
                  >
                    <option value="">Choose a node</option>
                    {f.nodes
                      .filter((n) => n !== node && n.type !== "Note")
                      .map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.data.label}
                        </option>
                      ))}
                  </select>
                </label>
                {upstream && (
                  <>
                    <select
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                    >
                      {ports(upstream).map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                    <button onClick={() => connect(source, node.id, port)}>
                      Connect
                    </button>
                  </>
                )}
              </>
            )}
            {f.edges
              .filter((e) => e.target === node.id)
              .map((e) => (
                <button
                  key={e.id}
                  onClick={() =>
                    edit({ edges: f.edges.filter((a) => a.id !== e.id) })
                  }
                >
                  <X />
                  Remove {
                    f.nodes.find((n) => n.id === e.source)?.data.label
                  } · {e.sourceHandle}
                </button>
              ))}
            <div className="row">
              <button
                title="Duplicate node"
                onClick={() => {
                  copy();
                  paste();
                }}
              >
                <Copy />
              </button>
              <button title="Delete node" onClick={remove}>
                <Trash2 />
              </button>
              {node.type !== "Note" && (
                <button
                  className="outline"
                  onClick={async () => {
                    try {
                      const input = step?.input ?? JSON.parse(f.sample);
                      setPreview(
                        pretty(
                          await action(
                            node,
                            input,
                            {
                              trigger: JSON.parse(f.sample),
                              previous: input,
                              steps: Object.fromEntries(
                                result?.steps.map((s) => [s.id, s]) || [],
                              ),
                            },
                            new AbortController().signal,
                          ),
                        ),
                      );
                    } catch (e) {
                      setPreview(String(e));
                    }
                  }}
                >
                  Test node
                </button>
              )}
            </div>
            {server && ["Form", "Webhook"].includes(node.type) && (
              <button
                onClick={async () => {
                  if (confirm("Replace the current bearer key?"))
                    try {
                      const { secret } = await api(
                        "flows/" + f.id + "/key",
                        "POST",
                        {},
                      );
                      alert(
                        "POST /api/hooks/" +
                          f.id +
                          "\nAuthorization: Bearer " +
                          secret,
                      );
                    } catch (e) {
                      toast(String(e));
                    }
                }}
              >
                Rotate webhook key
              </button>
            )}
            {preview && <pre>{preview}</pre>}
            <h4>Input</h4>
            <pre>{step ? pretty(step.input) : f.sample}</pre>
            {step && (
              <>
                <h4>Output</h4>
                <pre>{step.error || pretty(step.output)}</pre>
              </>
            )}
          </aside>
        )}
      </div>
    </section>
  );
}
