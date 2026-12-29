import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  MousePointerClick,
  Webhook,
  Clock3,
  ClipboardList,
  Split,
  Signpost,
  Filter,
  Merge,
  Repeat,
  Timer,
  PenLine,
  Braces,
  Shuffle,
  CaseSensitive,
  CalendarDays,
  Calculator,
  Table2,
  ArrowDownWideNarrow,
  ListFilter,
  Sigma,
  ListOrdered,
  Globe,
  Database,
  Bell,
  Send,
  StickyNote,
} from "lucide-react";
import { ports, triggers, types, type Kind, type Block } from "./engine";
const icons = [
  MousePointerClick,
  Webhook,
  Clock3,
  ClipboardList,
  Split,
  Signpost,
  Filter,
  Merge,
  Repeat,
  Timer,
  PenLine,
  Braces,
  Shuffle,
  CaseSensitive,
  CalendarDays,
  Calculator,
  Table2,
  ArrowDownWideNarrow,
  ListFilter,
  Sigma,
  ListOrdered,
  Globe,
  Database,
  Bell,
  Send,
  StickyNote,
];
export const names = [
  "Manual trigger",
  "Webhook",
  "Schedule",
  "Form submission",
  "If / Else",
  "Switch",
  "Filter",
  "Merge",
  "Loop",
  "Delay",
  "Set fields",
  "JSON parser",
  "Transform",
  "Text formatter",
  "Date formatter",
  "Math",
  "CSV parser",
  "Sort rows",
  "Remove duplicates",
  "Summarize",
  "Limit rows",
  "HTTP request",
  "Database record",
  "Notification",
  "Webhook response",
  "Sticky note",
];
export const nameOf = (t: Kind) => names[types.indexOf(t)];
export function Icon({ type }: { type: Kind }) {
  const i = types.indexOf(type),
    I = icons[i];
  return (
    <span
      className={
        "badge c" +
        (i < 4 ? 0 : i < 10 ? 1 : i < 21 ? 2 : i === 23 ? 3 : i === 25 ? 5 : 4)
      }
    >
      <I />
    </span>
  );
}
function Card({ id, type, data, selected }: NodeProps) {
  const n = { id, type, data } as Block,
    c = n.data.config,
    p = ports(n);
  return (
    <div
      className={
        "block node-" +
        type +
        " " +
        (selected ? "selected " : "") +
        String(data.status || "") +
        (type === "Note" ? " note" : "")
      }
    >
      {!triggers.includes(n.type) && type !== "Note" && (
        <Handle
          type="target"
          position={data.vertical ? Position.Top : Position.Left}
        />
      )}
      {type === "Note" ? (
        c.text
      ) : (
        <>
          <Icon type={n.type} />
          <div>
            <strong>{n.data.label}</strong>
            <small>
              {type === "Condition"
                ? c.field + " " + c.operator + " " + c.value
                : type === "Record"
                  ? "Table · " + c.table
                  : nameOf(n.type)}
            </small>
          </div>
        </>
      )}
      {p.map((port, i) => (
        <Handle
          key={port}
          type="source"
          id={port}
          position={data.vertical ? Position.Bottom : Position.Right}
          style={{
            [data.vertical ? "left" : "top"]:
              ((i + 1) * 100) / (p.length + 1) + "%",
          }}
        >
          {p.length > 1 && <span>{port}</span>}
        </Handle>
      ))}
      {data.status ? (
        <small className="status">{String(data.status)}</small>
      ) : null}
    </div>
  );
}
export const nodeTypes = Object.fromEntries(types.map((t) => [t, Card]));
export const pretty = (v: unknown) => JSON.stringify(v, null, 2);
import { inspectData, safeError } from "./privacy";
export function download(f: unknown, filename = "workflow.json") {
  try {
    inspectData(f);
  } catch (e) {
    alert(safeError(e));
    return;
  }
  if (
    filename === "workflows.json" &&
    Array.isArray(f) &&
    (f.length > 100 || new Blob([pretty(f)]).size > 950000)
  ) {
    alert(
      "This backup is too large. Export individual definitions from Workflows.",
    );
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([pretty(f)], { type: "application/json" }),
  );
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
