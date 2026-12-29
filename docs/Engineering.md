# Engineering and operations

## Architecture

~~~mermaid
flowchart TD
  UI["React Flow editor"] --> Mode{"Storage mode"}
  Mode --> Demo["Browser storage"]
  Mode --> API["Loopback Node API"]
  API --> SQL["SQLite jobs and snapshots"]
  SQL --> Worker["In-process worker"]
  Worker --> Engine["Shared TypeScript engine"]
  Demo --> Engine
  Engine --> Read["Three fixed GET endpoints"]
~~~

The Vite build provides a static demo without idle compute. The local server serves that build with a different mode flag. One TypeScript engine avoids maintaining two implementations. React handles workspace state and React Flow handles viewport math. SQLite keeps account setup and background work reproducible with one process. This design trades distributed workers, concurrent writes at scale and hosted accounts for simple installation.

## Database

~~~mermaid
erDiagram
  USERS ||--o{ SESSIONS : owns
  USERS ||--o{ FLOWS : edits
  USERS ||--o{ RUNS : starts
  RUNS ||--o{ EFFECTS : produces
~~~

See server/001.sql. Each user owns one implicit workspace. Sessions use token hashes. Flows store a validated graph document, optional hook hash and next scheduled time. The run document includes the entire graph at enqueue time, input and step log. It survives flow deletion. Effects reference the run, so a successful transaction can write results and status together. Owner and time indexes support history. One unique owner and deduplication key pair prevents duplicate hook runs when the sender provides the same key. Manual requests create a fresh execution each time.

Startup applies the idempotent schema. For backup stop the only server instance, copy the database and any matching -wal and -shm files together to protected storage. Restore the matching set in a clean directory with the server stopped. Point DB at the restored file, start the app and confirm login, flow count and a known run. Keep an untouched backup. Never share a backup as sample data.

## Execution contract

src/engine.ts exports a config registry, Zod schemas, port enumeration, ordering, expression resolver, actions and execution functions. Every block has a unique id within a flow, type, position and data containing label and string config. src/ui.tsx maps types to icons. Actions return a bounded JSON output and port or throw. The engine records input, output, duration, status and any error. Test node previews compute outputs without saving effects.

A graph needs one trigger. Resolve dependencies by repeatedly removing a node with no remaining predecessors. Reject a cycle if none qualifies. The simple scan suits the 40-node and 80-edge caps. Inbound edges pass data only when their requested port matches the predecessor's output port. No matches means Skipped. One match passes its value, multiple matches produce an array in edge order. An error ends traversal. Later untouched nodes have no step. A run has a 20-second cooperative deadline. Trigger input is limited to 12,000 serialized characters, individual values to 48,000 and step history to roughly 320,000. Large or deeply nested data may fail earlier.

Expressions allow own-property paths only. For example {{trigger.name}}, {{previous.response.status}} and {{steps.step2.output.total}}. A complete expression preserves the value type. Embedded values become text. Use IDs from the inspector. Mapping resolves top-level string fields only. Protect literal JSON by using the parser step.

| Type | Configuration or input | Example result |
|---|---|---|
| Manual | Run with amount 3 | Original object |
| Form | Authorized JSON post with name Jo | Same fields |
| Webhook | Authorized JSON post with id 5 | Same object |
| Schedule | minutes 60, sample amount 3 | Original object hourly |
| Condition | amount > 10000 on 14500 | Original on yes |
| Switch | priority high with cases high,normal | Original on high, otherwise matching case or default |
| Filter | amount > 10 on rows 3 and 18 | Row 18 only, single unmatched objects stop |
| Merge | Two live parents giving 1 and 2 | [1,2] |
| Loop | count 2, input 7 | Two indexed items containing 7, maximum 20 |
| Delay | milliseconds 500 | Same input after half a second, maximum 5000 ms |
| Set | priority high on an object | Object with priority high |
| JSON | raw text containing [3] | Array with 3 |
| Transform | map customer to {{trigger.name}} | Object with customer Jo |
| Text | uppercase name Jo | Object with name JO |
| Date | date 2026-01-01 | UTC ISO timestamp in date |
| Math | multiply amount 4 by 2 | Object with amount 8 |
| CSV | raw header name,amount and row Jo,8 | Array with string fields |
| HTTP | Todo | response with status and body |
| Record | table orders, amount 8 | Table label and input record |
| Notify | message Hello {{trigger.name}} | Inbox message Hello Jo |
| Respond | body {"ok":true} | JSON returned to hook caller |

Loop expands data once. It does not repeat downstream actions. Switch supports up to five named cases plus default. Notes never execute. To add a type, extend the registry, align the category slices and icon/name arrays, define config checks, ports and action, add a specific input/output assertion, then test a graph and its invalid inputs. Update the fixed service list and CSP together for new HTTP providers.

## Local API

Import the Postman collection. Set base to http://127.0.0.1:4080/api, supply temporary email and password variables locally, and keep cookies enabled. Set id to the current resource ID. Use recovery and key only in private variables. The OpenAPI document lists routes and example request bodies. Successful responses are JSON resources or arrays. Errors have an error field. Use application/json exactly for writes including DELETE.

1. POST /register with email and password returns email and a recovery code plus a session cookie. POST /reset with email, new password and recovery invalidates existing sessions and rotates recovery. POST /login renews access.
2. POST /flows with docs/example.json creates a draft with a new id. GET /flows/{id} exports it. PUT the complete document to rename or change active. GET /flows?offset=100 and GET /runs?offset=100 page in batches of 100. The UI loads the newest batch.
3. POST /flows/{id}/run with {"input":{"name":"Jo","amount":8000}} returns a pending run with id. Poll GET /runs/{id}. GET /runs/{id}/logs returns steps. The sample ends with a saved order. POST /runs/{id}/cancel requests cancellation. POST /runs/{id}/retry reuses a failed snapshot.
4. Select a Form or Webhook trigger, rotate its key, then activate the flow. Use the following from a trusted local sender with environment variables. Do not embed a key in public HTML.

~~~sh
curl -X POST "http://127.0.0.1:4080/api/hooks/$FLOW_ID" \
  -H "Authorization: Bearer $HOOK_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order-004" \
  -d '{"name":"Jo","amount":8000}'
~~~

Normal hooks return HTTP 202 with an id. Respond waits up to about 22 seconds for a successful response step, otherwise returns an accepted job or error. Schedule intervals are 1–1440 minutes, reset on save. The single process checks due work every three seconds. Pending jobs resume at startup. Interrupted runs become Failed. Missed intervals coalesce. Three concurrent jobs are permitted. Use History to refresh local results.

## Deployment

The live release publishes only dist over HTTPS. No backend keys, database, billing enrollment or third-party OAuth callback is needed. To reproduce, run npm ci and npm run build on Node 24 and serve dist at the root of a static HTTPS host. Do not publish the source directory. The .openai manifest identifies this specific site and should be omitted for unrelated deployments. For a separate Cloudflare Pages deployment check https://developers.cloudflare.com/pages/platform/limits/ before proceeding. No other hosting plan was activated. There is no guarantee of permanent unlimited free hosting.

Verify in a fresh browser, run the order example, reload, inspect History and reset from Settings. External APIs must allow browser reads. The local server enforces same-origin writes and does not expose cross-origin API access. Hosting it publicly would require HTTPS session hardening, a supported database and worker environment, abuse protection, monitoring and retention policies.

## Release 0.2 additions

Use Versions in the editor to save a named checkpoint, export it or restore an inactive copy. Browser checkpoints live in a per-workflow localStorage key. SQLite checkpoints reference a workflow and cascade on deletion. Limit 20 per flow. GET /flows/{id}/versions lists snapshots. POST the name to save the current persisted body, or DELETE with a JSON id field to remove a checkpoint. These three operations check the authenticated owner before accessing snapshots. Run history survives deleting the workflow. To keep a checkpoint after deleting its parent, export it first.

Each new row node accepts an array of up to 500 items. Sort uses numeric comparison for all-numeric fields and English natural order otherwise. Unique keeps the first row per field value. Aggregate computes sum, average, minimum, maximum or count. Limit keeps the first 1–500 entries. In Top invoices, CSV rows with amounts 5500, 11000 and 8400 become a descending two-row result for 11000 and 8400. Use Record to retain rows, filter by table in Records and export CSV or JSON. The CSV writer escapes formula prefixes. Nested values are serialized as JSON text.

The test data panel edits scalar fields. Use JSON for arrays, nested objects and explicit type control. Its readiness check covers graph structure, JSON syntax and selected configuration bounds. Runtime input values can still fail. The guided builder constructs a draft using a trigger, a numeric comparison and two actions. It uses deterministic rules. Select Set to add a queue field, Notify for an inbox item or Record for a saved row.
