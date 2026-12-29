# 0.2.0 · Studio update

- Edit test fields, compare sample amounts, switch workflows and see graph validation in a dedicated panel.
- Name up to 20 versions per workflow, download a version or restore a copy without overwriting your work.
- Build a draft with a trigger, comparison and both outcomes. Copy selected nodes with their internal connections.
- Find templates by node or description, inspect their sample inputs, and open integration examples directly.
- Sort rows, remove duplicates, calculate statistics and keep a limited number of rows. Four new templates bring the library to 15.
- Review success and failure trends, filter history and download run JSON. Search inbox items, filter records by table and export CSV or JSON.
- Browser demo data remains in the same local storage namespace. The local server adds the versions table on startup. Back up existing databases before updating.

# 0.1.0 · Portfolio MVP

First public demo with a shared runner, 11 templates, responsive node editor, execution inspection and local SQLite API. Browser review led to panel refitting, vertical mobile layout and improved labels. Updated the React repository integration to a fixed canonical endpoint.

## Roadmap

1. Add multi-tab conflict handling, bounded retention, secret redaction and deeper per-node schema coverage.
2. Separate worker leases from request handling, add schedule drift tests and migrate to PostgreSQL if multiple workers are required.
3. Add verified identity, managed credentials, team permissions and provider-specific delivery only with authorized hosting and credentials.
