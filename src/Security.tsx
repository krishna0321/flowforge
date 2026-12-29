import { useState, useEffect } from "react";
import {
  ShieldCheck,
  LockKeyhole,
  Monitor,
  KeyRound,
  ExternalLink,
  LogOut,
  Trash2,
  FileDown,
} from "lucide-react";
import { api, server, temporary } from "./store";
import { download } from "./ui";
import type { Flow } from "./engine";
type Info = { sessions: number; keys: { id: string; name: string }[] };
export function Security({
  flows,
  toast,
}: {
  flows: Flow[];
  toast: (s: string) => void;
}) {
  const [info, set] = useState<Info>(),
    [pending, wait] = useState(false);
  const handle = (e: unknown) => toast(String(e));
  useEffect(() => {
    if (server) api("security").then(set).catch(handle);
  }, []);
  async function revoke(id?: string) {
    if (
      pending ||
      !confirm(
        id
          ? "Revoke this key? Callers will need a new key."
          : "Sign out all other sessions for this account?",
      )
    )
      return;
    wait(true);
    try {
      await api(
        id ? "flows/" + id + "/key" : "logout-others",
        id ? "DELETE" : "POST",
        {},
      );
      set(await api("security"));
      toast(id ? "Key revoked" : "Other sessions signed out");
    } catch (e) {
      handle(e);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="security card">
      <div className="row">
        <span className="badge c0">
          <ShieldCheck />
        </span>
        <div>
          <b>Privacy & access</b>
          <small>
            {server
              ? "Local account"
              : temporary
                ? "Temporary browser session"
                : "Browser workspace"}
          </small>
        </div>
      </div>
      {server ? (
        <>
          <h4>Sign-ins</h4>
          <div className="row">
            <Monitor />
            {info
              ? info.sessions +
                " active session" +
                (info.sessions === 1 ? "" : "s")
              : "Checking sessions…"}
            <span className="spacer" />
            <button
              disabled={pending || !info || info.sessions < 2}
              className="outline"
              onClick={() => revoke()}
            >
              <LogOut />
              Sign out other sessions
            </button>
          </div>
          <h4>Webhook keys</h4>
          {info?.keys.length === 0 && (
            <p>No active keys. Generate one from a form or webhook node.</p>
          )}
          {info?.keys.map((k) => (
            <div className="keyrow row" key={k.id}>
              <KeyRound />
              {k.name}
              <span className="spacer" />
              <button disabled={pending} onClick={() => revoke(k.id)}>
                <Trash2 />
                Revoke key
              </button>
            </div>
          ))}
        </>
      ) : (
        <>
          <p>
            {temporary
              ? "Edits, history and versions live in memory. Reloading or closing this tab clears this temporary workspace. Your saved workspace stays separate."
              : "This browser profile shares saved workflows across tabs. For a short test on a shared device, open a separate temporary session."}
          </p>
          <div className="row">
            <a
              className="outline"
              href={temporary ? "/" : "/?private=1"}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink />
              {temporary ? "Open saved workspace" : "Open temporary session"}
            </a>
            <button
              className="outline"
              disabled={!flows.length}
              onClick={() => download(flows, "workflows.json")}
            >
              <FileDown />
              Export workflows
            </button>
          </div>
        </>
      )}
      {server && (
        <button
          className="outline"
          disabled={!flows.length}
          onClick={() => download(flows, "workflows.json")}
        >
          <FileDown />
          Export workflows
        </button>
      )}
      <p>
        Exported definitions omit run history, saved versions and webhook keys.
        Import the file in Workflows to create inactive copies. Imports accept
        up to 100 definitions and 950 KB per file.
      </p>
      <div className="safety">
        <LockKeyhole />
        <span>
          Use fictional inputs. Common credential fields are blocked, but text
          can still contain private information. Downloads remain on your
          device.
        </span>
      </div>
    </section>
  );
}
