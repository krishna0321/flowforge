import { useState } from "react";
import {
  ArrowRight,
  Bell,
  Database,
  GitBranch,
  CircleCheck,
  LayoutGrid,
  BookOpen,
  ShieldCheck,
  FileText,
} from "lucide-react";
import { route } from "./templates";
import type { Flow } from "./engine";
import { server, temporary } from "./store";
export function Welcome({
  open,
  nav,
}: {
  open: (f: Flow) => void;
  nav: (p: string) => void;
}) {
  const [amount, choose] = useState(14500);
  const high = amount > 10000;
  return (
    <div className="welcome">
      <div className="intro">
        <section>
          <span className="kicker">
            <GitBranch /> Order routing
          </span>
          <h1>Where should this order go?</h1>
          <p>
            Move the slider to see which orders need a review. Open the workflow
            to change the rule and run it step by step.
          </p>
          <div className="row">
            <button
              className="primary"
              onClick={() =>
                open(
                  route("Order routing", "amount", "10000", {
                    name: "Aria Shah",
                    amount,
                  }),
                )
              }
            >
              Create a draft <ArrowRight />
            </button>
            <button onClick={() => nav("Editor")}>Go to workspace</button>
          </div>
        </section>
        <section className="branch-demo card">
          <div className="row">
            <FileText />
            <label htmlFor="amount-demo">Order value</label>
            <strong>₹{amount.toLocaleString("en-IN")}</strong>
          </div>
          <input
            type="range"
            id="amount-demo"
            min={0}
            max={20000}
            step={500}
            value={amount}
            onChange={(e) => choose(Number(e.target.value))}
          />
          <div className="rule-demo">Over ₹10,000?</div>
          <svg
            className="branches"
            viewBox="0 0 320 46"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
          >
            <path
              className={high ? "selected" : ""}
              d="M160 0V9Q160 22 144 22H88Q76 22 76 35V46"
            />
            <path
              className={!high ? "selected" : ""}
              d="M160 0V9Q160 22 176 22H232Q244 22 244 35V46"
            />
          </svg>
          <div className="routes" aria-live="polite">
            {["Priority alert", "Save order"].map((name, i) => {
              const active = i === Number(!high);
              return (
                <div key={name} className={active ? "picked" : ""}>
                  <small>
                    {i ? "No" : "Yes"} {active && <CircleCheck />}
                  </small>
                  <b>
                    {i ? <Database /> : <Bell />}
                    {name}
                  </b>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <div className="grid">
        {[
          [
            "Templates",
            LayoutGrid,
            "Try 15 workflows for orders, invoices and more.",
          ],
          ["Guide", BookOpen, "Learn to connect nodes and inspect outputs."],
          [
            "Settings",
            ShieldCheck,
            server
              ? "Manage sessions, history and webhook keys."
              : temporary
                ? "This temporary workspace clears on reload."
                : "Export your workflows or open a temporary session.",
          ],
        ].map(([title, Icon, copy]) => (
          <button
            key={String(title)}
            className="card"
            onClick={() => nav(String(title))}
          >
            <Icon />
            <b>
              {String(title)}
              <ArrowRight />
            </b>
            <span>{String(copy)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
