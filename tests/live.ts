import { templates } from "../src/templates.ts";
import { execute, job } from "../src/engine.ts";
await Promise.all(
  templates
    .filter(([f]) => f.nodes.some((n) => n.type === "HTTP"))
    .map(async ([f]) => {
      const r = await execute(job(f, {}));
      console.log(f.name, r.status, r.error ?? r.steps.at(-1)?.output);
      if (r.status !== "Successful") process.exitCode = 1;
    }),
);
