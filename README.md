# FlowForge

[Open the workflow editor](https://flowforge-krishna0321.quartzfalcon1024.chatgpt.site/) · [Introduction](https://flowforge-krishna0321.quartzfalcon1024.chatgpt.site/#welcome) · [Technical guide](docs/Engineering.md) · [Verification](PROJECT_STATUS.md)

A visual workflow builder for exploring business rules. Start with a fictional order, change its value, and inspect which branch ran and what it produced. Built for Krishna Pathak's portfolio.

![Order routing on the local app](docs/editor.png)

## First minute

1. Click **Run workflow**. For the sample ₹14,500 order, Priority alert succeeds and Save order is skipped.
2. Choose **₹8,000** under **Test data**, and run again. Open **Records** to find the order.
3. Choose **Templates** and try Production planning. Its 80 units take 320 simulated machine minutes.
4. Use Workflows to export your changes. Settings can reset this browser's demo.

The public build runs entirely in your browser. It retains 12 runs and shares storage across tabs in the same browser profile. Use fictional data. External requests are fixed GETs to Open-Meteo, GitHub and JSONPlaceholder. Availability depends on provider limits, browser policy and network access. No signup required.

## Windows installation

Extract the ZIP. Install Node 24 LTS with npm. Open Command Prompt inside the directory containing package.json. PowerShell users can substitute npm.cmd.

~~~bat
node --version
npm ci
npm run build
npm start
~~~

## Linux installation

Use Node 24 LTS with npm. Run as an ordinary user with write permission to the project directory.

~~~sh
cd flowforge
npm ci
npm run build
npm start
~~~

On either OS visit http://127.0.0.1:4080 and register with a unique password of 12–128 characters. Save your one-time recovery code offline. The local server creates forge.sqlite on startup. Choose a template or import docs/example.json to seed a personal workspace. The local server accepts requests only on loopback. Stop it with Ctrl+C. Run npm start to reopen it. After source changes rebuild first.

The default environment requires no keys. For custom settings copy .env.example to .env and use node --env-file=.env server/api.ts instead of npm start. If port 4080 is occupied change PORT. DB selects a writable SQLite path. Do not commit database files.

## Development checks

~~~sh
npm run lint
npm run build
npm test
npx playwright install chromium
npm run e2e
node tests/live.ts
npm audit
~~~

The Playwright spec starts a temporary in-memory server. The last two commands need network access. The optional node tests/public.ts smoke check needs Chromium and direct access to the hosted domain. CI uses the offline engine and API suite after dependency installation.

## What's included

- 25 executable types plus sticky notes, 15 templates and a deterministic rule builder.
- Search, drag and drop, inspector, individual tests, undo/redo, keyboard shortcuts, minimap and layout controls.
- Local registration, session cookies, code-based password resets, authenticated JSON triggers, schedules, bounded queue concurrency, run snapshots, cancellation and retry.
- [Templates](docs/templates.png), [Dashboard](docs/dashboard.png), [Mobile screenshot](docs/mobile.png), [OpenAPI](docs/openapi.json), [Postman](docs/flowforge.postman_collection.json), [security review](SECURITY.md), [interview guide](docs/Interview.md) and [roadmap](CHANGELOG.md).

The hosted demo uses sample trigger data. Background jobs, actual webhook ingestion and SQL persistence require the local server. No email delivery, OAuth, hosted private accounts, general secret vault or team sharing is included.
