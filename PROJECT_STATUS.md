# FlowForge 0.4.0 · 29 December 2026

The guided walkthrough, downloadable PDF, private starter links and boundary previews are available in this release. Public examples use browser storage or temporary memory. Real inbound triggers, accounts and background work require the local application.

- 56 Node tests passed, including numeric cutoffs, decimal precision, offline restrictions and downstream errors.
- 13 Chromium journeys passed on Linux, including guide delivery in both editions, template link copying, workflow preview and loading a test case into a saved run.
- Strict build, lint and formatting passed. The dependency audit reported zero known vulnerabilities at review time.
- These are local checks. Hosted CI and cross-browser certification are separate.

## Previous releases

# FlowForge 0.3.0 · 29 December 2026

## Verification

| Check | Result |
| --- | --- |
| TypeScript strict build, Oxlint and Prettier | Passed on Node 24.24.0, Linux |
| Node suite | 52 passed. Includes temporary SQLite scheduling, HTTP contracts, authentication, ownership and workflow execution. |
| Chromium | 10 journeys passed. Includes functional desktop and mobile checks, storage recovery, two-tab conflicts, version and run comparison, data export and import. |
| Live provider checks | Weather, service health and React repository report returned successfully through the Node adapter. This is a point-in-time check. |
| Dependency audit | npm audit reported zero known vulnerabilities at review time. |
| Packaging | Vite split the JavaScript into cacheable app, canvas, React and runtime files. Largest file about 218 kB before gzip. Dependency client directive warnings remain. |

Browser tests use a local build of both editions. The viewport checks include widths from 390 to 1920 pixels. Browser coverage is Chromium on Linux. Windows, Safari and Firefox were not independently tested. No new Lighthouse score is claimed. See SECURITY.md for the scope of the review.

The public site is a sample workspace. The SQLite server runs locally and requires a trusted host for account storage, background jobs and real inbound triggers. There is no hosted user database, outbound email delivery, OAuth, team sharing or general secret vault. The rule builder is deterministic. No hosted CI result was recorded for this build.

## Earlier results

# FlowForge 0.2.0 · 29 December 2026

- [x] Editor redesign, workflow switcher, editable sample fields and validation.
- [x] Named checkpoints saved in browser storage or owner-scoped SQLite. Restore creates an inactive copy.
- [x] 25 executable types, 15 templates and an expanded guided rule builder.
- [x] Searchable records, CSV and JSON downloads, run filters, template previews, statistics and responsive controls.
- [x] API examples, Postman, documentation, updated desktop and mobile screenshots.
- [ ] Hosted account backend and continuous server jobs remain outside this demo.

## Verification

Strict type checking, Vite build, Oxlint and Prettier passed. npm audit reported zero known vulnerabilities at the time of testing. The main script was approximately 579 kB, 182 kB gzip. Vite warned about chunk size and client directives in dependencies. No new Lighthouse score is claimed.

47 Node tests passed, including owner isolation for versions and tests of the new row operations. Three Playwright Chromium journeys passed on Linux. They cover both local modes, registration, editing, six viewport widths, checkpoints, restore, filtering, CSV content, the guided builder and persistence after reload. Tests use fictional inputs. The HTTP adapters are unchanged. The previous live checks below are historical. The browser test of demo mode runs the built site locally.

The public demo keeps the most recent 12 runs and stores versions per browser profile. It cannot perform unattended jobs or receive real inbound triggers. The local Node service handles accounts, triggers and scheduling. The UI reads the latest 100 local flows and runs. No OAuth, secret vault, outbound email or team administration is included. Save exports before clearing site data. Existing backups, credentials and execution snapshots should stay private.

## Previous release record

# FlowForge 0.1.0 · 29 December 2026

- [x] Separate Git repository and strict TypeScript build.
- [x] Responsive React Flow studio, dashboard, searchable workflows, run history and templates.
- [x] Local API, SQLite startup migration, personal accounts, recovery codes, trigger keys, schedules and job polling.
- [x] Shared execution engine, 21 executable types, sticky notes, 11 templates and guided threshold builder.
- [x] Public static demo published and checked in Chrome. The sample priority branch succeeded, storage was skipped and History retained the run after reload.
- [x] Source package, documentation, diagrams, example data, screenshots and interview guide.
- [ ] Authenticated GitHub publication, topics, Actions execution and GitHub release.
- [ ] Hosted account backend and continuous server jobs. These remain local.

## Test and performance report

Node 24.24.0 on Linux. Strict type checking, Vite build, Oxlint and formatting passed. npm audit reported zero known vulnerabilities at check time. Vite flagged a large JS chunk and ignored client directives from dependencies. Main JS was about 560 kB, 176 kB gzip. CSS was about 23 kB, 5 kB gzip.

38 Node tests passed, including node execution, graph validation, error handling, cancellation, mocked HTTP retry, branch boundaries, authentication, recovery, two-user isolation, verified hooks, deduplication and retained runs. The three network template cases validate structure offline. A separate live Node run returned a Surat temperature, a React repository star count and HTTP 200 for the sample task.

One Playwright Chromium journey passed with an in-memory local API. It covered registration, new workflow, node addition, inspector connection, editing, run results, export/import, template use, invalid input, sign-out and login. The test checked rendering and document width at 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024 and 390×844. Desktop and phone screenshots are in docs. These checks do not exhaustively test visual overlap, keyboard use or all browsers.

A local Lighthouse 13.9.1 mobile run against the production demo build scored 100 for performance, accessibility, best practices and SEO. Largest contentful paint was 0.9 s. This is one local lab sample, not a production benchmark. The standalone public Playwright smoke attempt encountered ERR_EMPTY_RESPONSE in its network environment. A separate Chrome session opened the deployed URL, ran the example and confirmed persistence. Network templates were exercised through Node, not through every hosted browser.

## Scope limits

The public demo has browser-local persistence and simulated trigger input. No always-on personal computer is required to view it. Server use needs the local process. Schedules have no long-duration reliability test. The UI displays the newest 100 local server workflows and runs, with 12 retained runs for demo mode. Browser limits may reduce storage. The guided builder applies a threshold rule. Form ingestion uses authenticated JSON. Credentials are limited to per-flow bearer key rotation. Guide and Settings combine several help and account functions. There is no separate custom 404 view, OAuth, outbound email, hosted private workspace, secret vault or team administration. No existing portfolio or LinkedIn changes were made.
