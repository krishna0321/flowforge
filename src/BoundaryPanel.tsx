import { useState, useRef, useEffect } from "react";
import { FlaskConical, ArrowUpRight } from "lucide-react";
import type { Flow } from "./engine";
import { boundaryRule, previewBoundaries } from "./boundaries";
import { safeError } from "./privacy";
export function BoundaryPanel({
  f,
  edit,
}: {
  f: Flow;
  edit: (p: Partial<Flow>) => void;
}) {
  const [result, set] =
    useState<Awaited<ReturnType<typeof previewBoundaries>>>();
  const [busy, wait] = useState(false),
    [error, warn] = useState("");
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (result) panel.current?.scrollIntoView({ block: "nearest" });
  }, [result]);
  const rule = boundaryRule(f);
  if (!rule) return null;
  async function run() {
    wait(true);
    warn("");
    try {
      set(await previewBoundaries(f));
    } catch (e) {
      warn(safeError(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section ref={panel} className="boundaries">
      <button className="outline" disabled={busy} onClick={run}>
        <FlaskConical />
        Test boundaries
      </button>
      <p>
        {rule.field} {rule.operator} {rule.cases[1]} · Check below, at and above
        the cutoff. No history or records are saved.
      </p>
      <div aria-live="polite">
        {error && <p role="alert">{error}</p>}
        {result?.map((t) => (
          <button
            key={t.value}
            className="case-row"
            title="Use this test value"
            onClick={() =>
              edit({
                sample: JSON.stringify(
                  { ...rule.input, [rule.field]: t.value },
                  null,
                  2,
                ),
              })
            }
          >
            <span>
              <b>
                {t.value.toLocaleString("en-IN", { maximumFractionDigits: 6 })}
              </b>
              <small>{t.error || t.next}</small>
            </span>
            <span className={"case-label " + (t.error ? "failed" : t.port)}>
              {t.error ? "Error" : t.port === "yes" ? "Yes" : "No"}
            </span>
            <ArrowUpRight />
          </button>
        ))}
        {result && <p>Select a row to load its input.</p>}
      </div>
    </section>
  );
}
