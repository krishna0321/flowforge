import { spawn } from "node:child_process";
import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { template } from "../src/templates.ts";
test(
  "a corrupt schedule is paused without blocking another due workflow",
  { timeout: 16000 },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), "forge-check-"));
    const path = join(dir, "test.sqlite");
    const db = new DatabaseSync(path);
    db.exec(readFileSync("server/001.sql", "utf8"));
    db.prepare("INSERT INTO users VALUES(?,?,?,?)").run(
      "fixture",
      "test@example.test",
      crypto.randomUUID(),
      crypto.randomUUID(),
    );
    const f = template("Scheduled record", { units: 12 }, [
      ["Schedule"],
      ["Record"],
    ]);
    f.active = true;
    const insert = db.prepare(
      "INSERT INTO flows(id,owner,body,due) VALUES(?,?,?,?)",
    );
    const broken = { ...f, id: "invalid", sample: "{" };
    insert.run(broken.id, "fixture", JSON.stringify(broken), Date.now() - 5000);
    insert.run(f.id, "fixture", JSON.stringify(f), Date.now() - 2000);
    const child = spawn(process.execPath, ["server/api.ts"], {
      env: { ...process.env, PORT: "4901", DB: path },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(async () => {
      if (child.exitCode === null && child.signalCode === null) {
        const exited = once(child, "exit");
        child.kill();
        await exited;
      }
      db.close();
      rmSync(dir, { recursive: true, force: true });
    });
    await once(child.stdout, "data");
    for (let i = 0; i < 90; i++) {
      if (db.prepare("SELECT id FROM effects").get()) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(
      db
        .prepare("SELECT count(*) AS n FROM runs WHERE status='Successful'")
        .get()?.n,
      1,
    );
    assert.equal(db.prepare("SELECT count(*) AS n FROM effects").get()?.n, 1);
    const paused = db
      .prepare("SELECT due,body FROM flows WHERE id=?")
      .get(broken.id)!;
    assert.equal(paused.due, null);
    assert.equal(JSON.parse(String(paused.body)).active, false);
    assert.ok(
      Number(db.prepare("SELECT due FROM flows WHERE id=?").get(f.id)?.due) >
        Date.now(),
    );
  },
);
