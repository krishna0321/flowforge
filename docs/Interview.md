# FlowForge · Portfolio and interview notes

## Short description

A visual automation editor that shows how data moves through decisions, API calls and records.

## Portfolio description

FlowForge lets visitors edit and run workflows directly in a browser. A shared TypeScript engine powers both the public sandbox and a local Node.js application with SQLite jobs, authenticated triggers and execution history. The editor shows what each step received, produced or skipped. Fifteen examples include fictional production planning, order routing and CSV filtering.

## Résumé bullets

- Built a React and TypeScript workflow editor with drag-and-drop connections, graph validation, automatic layout and step previews.
- Implemented 25 executable node types with branching, bounded data processing and three fixed external API integrations.
- Developed a Node.js and SQLite job runner with owner-scoped history, verified webhooks and snapshot recovery, covered by engine, API and Playwright tests.

Use only statements you can demonstrate. Explain how you used AI assistance and which parts you personally reviewed or extended.

## LinkedIn project entry

**FlowForge | Visual workflow automation**

What happens to a ₹14,500 order when the review threshold is ₹10,000? FlowForge lets you run the example, trace the decision, then change the amount and compare both paths. I used React Flow for the canvas, TypeScript for execution and Node with SQLite for local background processing. The project includes a guided builder, example workflows and automated tests. [Try the editor](https://flowforge-krishna0321.quartzfalcon1024.chatgpt.site/).

## 30-second introduction

FlowForge is a visual automation project. You connect a trigger to decisions and actions, run a sample, and see the data at each step. The public demo works without signup. The local version adds accounts and persistent jobs. My favorite example is order routing because one change to the amount demonstrates both paths and shows why an action was skipped.

## Two-minute walkthrough

Start with the order template. A fictional customer submits a name and an amount. When the amount exceeds ₹10,000 the workflow creates a notification. Otherwise it stores a record. Both paths lead to a merge. Change the amount to exactly ₹10,000 and the order goes to storage because the comparison is strictly greater than.

The hardest part is deciding when the merge can run. The editor saves nodes, positions and edges, but positions have no execution meaning. The engine resolves dependencies, rejects cycles, then checks the selected output port of each predecessor. The merge receives only live results. Each step has a status, input and output that can be inspected independently.

There are two storage models. A visitor can explore the static site using browser storage. For accounts and persistent background work, a local Node server validates the same graph and inserts a pending SQLite run. A single process polls the queue and stores a snapshot so editing the workflow cannot change what an earlier run means. A unique key protects against repeated webhook deliveries when the sender supplies the same event identifier.

I limited HTTP requests to three read-only endpoints and used field references for expressions. I tested branch boundaries, account isolation and a complete browser journey. The main trade-off is deployment. The public site demonstrates execution while real background work depends on the local process. For a larger deployment I would add worker leases, retention policies and managed identity before accepting private customer data.

## Technical case study

**Problem.** A rule that looks correct on a canvas can send data down the wrong path or produce duplicate results. The product needs a way to distinguish expected omissions from failures.

**Decision.** Model the workflow as an acyclic directed graph. Keep presentation positions separate from graph traversal. Preserve the port chosen by each node. A node without live inputs is skipped. An invalid amount causes a failure. Merge waits until all predecessors have been considered, so it does not wait forever for a branch that was never selected.

**Data.** Flow documents are mutable. Each run embeds a graph snapshot and the input. Successful Record and Notify outputs are committed with local completion. A worker restart marks interrupted jobs failed for explicit review. This avoids claiming exactly-once delivery and makes replay intentional.

**Security.** The API uses an owner identifier from the session. A credential grants access only to one configured trigger. Typed field paths avoid arbitrary code execution. The graph cannot supply an HTTP URL. These controls do not protect data entered into a shared browser profile. The public demo is for fictional data.

**Observed problems.** GitHub redirected the old React URL, which strict redirect rejection correctly refused. The adapter now uses the canonical numeric repository endpoint. Horizontal graph fitting made labels too small on phones. Projecting the stored coordinates into a vertical layout made the graph easier to read without changing execution order.

**Verification.** Review PROJECT_STATUS.md for measurements and limits. For an interview show the successful high branch, a standard order, a missing amount error and an old run restored as a copy.

## Code reading path

Read docs/example.json beside src/templates.ts. Trace order, ports, action and execute in src/engine.ts. Find the rendering rules in src/ui.tsx, interaction state in src/Editor.tsx and navigation and save queue in src/main.tsx. Follow runFlow in src/store.ts to server/api.ts. Match each query to server/001.sql. Read tests/engine.test.ts, tests/api.test.ts and tests/studio.spec.ts before changing a contract. The API examples come from docs/generate.ts. Styling is in src/style.css.

## Thirty interview questions

1. **What is a workflow?** A graph of operations linked by directed data paths.
2. **What is a trigger?** The single starting block providing the first input.
3. **What is a DAG?** A directed graph with no route back to a previously visited node along the same path.
4. **Why reject cycles?** They prevent a finite dependency order and can cause unbounded work.
5. **How is order determined?** Repeatedly select a node whose predecessors are all resolved.
6. **What happens if no node qualifies?** Remaining dependencies contain a cycle and validation fails.
7. **Why store handles?** A conditional link must identify which output activates it.
8. **What is the difference between skipped and failed?** Skipped means no live input. Failed means execution encountered an error.
9. **How does merge work?** It collects live values in incoming edge order and normalizes a scalar to an array.
10. **How does a loop terminate?** It generates at most 20 indexed copies in one action.
11. **Why use TypeScript and Zod?** TypeScript checks code at build time. Zod checks imported or submitted data at runtime.
12. **What is a controlled canvas?** React holds the graph and applies library change events to state.
13. **How is undo implemented?** Previous document states are saved and restored with separate undo and redo stacks.
14. **Why debounce saves?** It batches rapid edits to reduce write frequency. A run flushes outstanding saves.
15. **What is a race condition here?** Two tabs can save different versions of a flow. Revision checks would prevent silent overwrites.
16. **How are expressions evaluated?** Own-property traversal resolves an allowed path, with no arbitrary JavaScript evaluation.
17. **Why restrict outbound requests?** A user-controlled destination could turn a server into a proxy. Only fixed destinations are allowed.
18. **How are redirects handled?** Fetch rejects them to avoid leaving the approved endpoint.
19. **What is a timeout?** A deadline aborts cooperative work such as an HTTP request. It cannot interrupt synchronous parsing.
20. **Why retry a GET?** A transient network error may clear. The runner permits one additional attempt.
21. **How are passwords stored?** Scrypt derives a digest using the random account ID as salt.
22. **How does logout work?** The server removes the session hash and expires the browser cookie.
23. **What enforces ownership?** The API obtains the user from the session and restricts record lookup by owner.
24. **What is idempotency?** Repeating the same event key returns the existing job for the same hook.
25. **Why use a transaction?** A local run's final status and its effects must be committed together.
26. **Why keep graph snapshots?** Deleting or editing a flow should not rewrite historical evidence.
27. **Why SQLite?** It supports transactions, indexes and persistence without installing a database service.
28. **How would you scale workers?** Use atomic claims, leases, expiry recovery, concurrency quotas and idempotent effects.
29. **How do you test external calls?** Inject a fake response sequence for retry tests, then run separate live read-only checks.
30. **What is the biggest release limitation?** The hosted app runs in the browser. Private accounts and unattended jobs require the local server.

## Seven-day learning plan

| Day | Office break, 20–30 minutes | Evening, 40–60 minutes | Self-test |
|---|---|---|---|
| 1 | Trace the five-node example on paper | Run 9999, 10000 and 10001 | Predict all statuses |
| 2 | Read block and edge schemas | Create a trigger and two actions without a template | Explain an invalid link |
| 3 | Trace order and execute | Add a test for a missing field | Explain a skipped branch |
| 4 | Inspect editor event handlers | Rename, move, undo and export a block | Locate the saved position |
| 5 | Read the SQL schema | Register locally and run Production planning | Find the snapshot and describe ownership |
| 6 | Read the security review | Use a synthetic local webhook twice with one key | Explain why one job exists |
| 7 | Rehearse the short pitch | Give the full walkthrough and run the tests | Answer ten random questions without notes |
