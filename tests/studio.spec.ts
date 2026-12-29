import { test, expect } from "@playwright/test";
test("local studio journey", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const password = crypto.randomUUID();
  const auth = async () => {
    await page.getByLabel("Email").fill("studio@example.test");
    await page.getByLabel("Password").fill(password);
    await btn("Continue").click();
  };
  await page.goto("/");
  await btn("Register").click();
  await auth();
  await btn("New workflow").click();
  await btn("Set fields").click();
  await page.getByLabel("Label", { exact: true }).fill("Add priority");
  await page.getByLabel("Connect from").selectOption({ label: "Manual" });
  await btn("Connect").click();
  await page.getByTitle("Close inspector").click();
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await btn("Output").click();
  await expect(page.locator(".drawer")).toContainText("priority");
  await btn("Workflows").click();
  const dl = page.waitForEvent("download");
  await page.getByTitle("Export", { exact: true }).click();
  await page.locator("input[type=file]").setInputFiles(await (await dl).path());
  await expect(page.getByLabel("Workflow name")).toBeVisible();
  await btn("Templates").click();
  await btn("Use template").first().click();
  await expect(page.getByLabel("Workflow name")).toHaveValue("Order routing");
  await expect(page.locator(".react-flow__edge")).toHaveCount(5);
  await page.getByText("Ready to run").waitFor();
  await page.screenshot({ path: "docs/editor.png" });
  await btn("Input").click();
  await page.getByLabel("Sample JSON").fill("{}");
  await btn("Run workflow").click();
  await expect(page.locator(".drawer")).toContainText("Missing amount");
  await page.getByLabel("Settings", { exact: true }).click();
  await btn("Sign out").click();
  await auth();
  await btn("Workflows").click();
  await btn("Order routing").click();
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.reload();
    await expect(page.locator(".block").first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width === 390) await page.screenshot({ path: "docs/mobile.png" });
  }
  expect(errors).toEqual([]);
});
test("versions, test fields, run filters and CSV export", async ({ page }) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("dialog", (d) => d.accept());
  await page.goto("/");
  await btn("Register").click();
  await page.getByLabel("Email").fill("versions@example.test");
  await page.getByLabel("Password").fill(crypto.randomUUID());
  await btn("Continue").click();
  await btn("Templates").click();
  await page
    .getByPlaceholder("Search templates and nodes")
    .fill("order routing");
  await expect(btn("Use template")).toHaveCount(1);
  await btn("Use template").click();
  await btn("₹8,000").click();
  await expect(page.getByLabel("Amount")).toHaveValue("8000");
  await page.getByTitle("Versions").click();
  await page.getByLabel("Version name").fill("Baseline");
  await btn("Save version").click();
  await btn("Restore copy").click();
  await expect(page.getByLabel("Workflow name")).toHaveValue(
    "Order routing · Baseline",
  );
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await btn("Records").click();
  await expect(page.locator(".entry")).toContainText("8000");
  const dl = page.waitForEvent("download");
  await btn("Export CSV").click();
  const { readFileSync } = await import("node:fs");
  expect(readFileSync(await (await dl).path(), "utf8")).toContain("8000");
  await btn("History").click();
  await page.getByLabel("Run status").selectOption("Failed");
  await expect(page.getByText("No runs match these filters.")).toBeVisible();
  await page.getByLabel("Run status").selectOption("Successful");
  await expect(page.locator(".run-detail")).toHaveCount(1);
  await btn("Dashboard").click();
  await expect(page.locator(".metrics")).toContainText("100%");
  await page.screenshot({ path: "docs/dashboard.png" });
  await btn("Templates").click();
  await expect(btn("Use template")).toHaveCount(15);
  await page.screenshot({ path: "docs/templates.png" });
  expect(errors).toEqual([]);
});
test("public app mode retains drafts, runs and versions after reload", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("http://127.0.0.1:4898/");
  await expect(page.getByText("Browser demo")).toBeVisible();
  await btn("Templates").click();
  await btn("Guided rule builder").click();
  await page.getByLabel("Field", { exact: true }).selectOption("units");
  await page.getByLabel("Threshold").fill("40");
  await btn("Create draft").click();
  await expect(page.getByLabel("Workflow name")).toHaveValue("Route by units");
  await page.getByTitle("Versions").click();
  await page.getByLabel("Version name").fill("First");
  await btn("Save version").click();
  await expect(btn("Restore copy")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Workflow name")).toHaveValue("Route by units");
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await page.reload();
  await page.getByTitle("Versions").click();
  await expect(btn("Restore copy")).toBeVisible();
  await btn("Inbox").click();
  await expect(page.locator(".entry")).toContainText("priority");
  await btn("History").click();
  await expect(page.locator(".run-detail")).toContainText("Successful");
});
test("temporary sessions stay separate and clear on reload", async ({
  page,
}) => {
  const url = "http://127.0.0.1:4898/";
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto(url);
  await expect(page.getByText("Browser demo")).toBeVisible();
  const saved = () => page.evaluate(() => JSON.stringify(localStorage));
  const original = await saved();
  await page.goto(url + "?private=1");
  await expect(
    page.getByText("Temporary session", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Workflow name").fill("In memory only");
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await btn("Settings").click();
  await expect(page.getByText("Temporary browser session")).toBeVisible();
  await page.screenshot({ path: "docs/privacy.png" });
  await page.reload();
  await expect(page.getByLabel("Workflow name")).toHaveValue("Order routing");
  await btn("History").click();
  await expect(page.locator(".run-detail")).toHaveCount(0);
  expect(await saved()).toBe(original);
});
test("credential-like input never reaches saved browser workflows", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4898/");
  await page.getByRole("button", { name: "Input", exact: true }).click();
  const sample = page.getByLabel("Sample JSON");
  await sample.fill('{"password":"fictional-example"}');
  await expect(page.getByText(/Unsaved changes/)).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "fictional-example",
  );
  await sample.fill('{"amount":8000}');
  await expect(page.getByText(/Unsaved changes/)).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Input", exact: true }).click();
  await expect(sample).toHaveValue('{"amount":8000}');
});
test("backup restores drafts, clearing runs preserves flows and saved versions", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  page.on("dialog", (d) => d.accept());
  await page.goto("http://127.0.0.1:4898/");
  await page.getByTitle("Versions").click();
  await page.getByLabel("Version name").fill("Before cleanup");
  await btn("Save version").click();
  await expect(btn("Restore copy")).toBeVisible();
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await btn("Settings").click();
  const dl = page.waitForEvent("download");
  await btn("Export workflows").click();
  const file = await (await dl).path();
  await btn("Clear history").click();
  await expect(btn("Clear history")).toBeDisabled();
  await btn("History").click();
  await expect(page.getByText(/No runs yet/)).toBeVisible();
  await btn("Editor").click();
  await page.getByTitle("Versions").click();
  await expect(page.getByText("Before cleanup")).toBeVisible();
  await btn("Workflows").click();
  await page.locator("input[type=file]").setInputFiles(file);
  await expect(page.getByText("Imported 3 drafts")).toBeVisible();
  await expect(btn("Order routing")).toHaveCount(2);
  await btn("Settings").click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("the interactive introduction creates a runnable draft with the selected amount", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4898/#welcome");
  const slider = page.getByRole("slider", { name: "Order value" });
  await expect(slider).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "docs/welcome.png" });
  await slider.press("Home");
  await slider.press("ArrowRight");
  await expect(page.locator(".picked")).toContainText("Save order");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Create a draft" }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Test data", exact: true }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("500");
  await page.getByRole("button", { name: "Run workflow", exact: true }).click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await page.getByRole("button", { name: "Records", exact: true }).click();
  await expect(page.locator(".entry")).toContainText("500");
});
test("unreadable demo data stays untouched while the temporary session opens", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:4898/");
  await expect(page.getByText("Browser demo")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("forge-v1", "incomplete"));
  await page.reload();
  await page.getByText("Start a temporary session").click();
  await expect(
    page.getByText("Temporary session", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("forge-v1"))).toBe(
    "incomplete",
  );
});
test("compare checkpoints and the two branches of an order run", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("http://127.0.0.1:4898/?private=1");
  await page.getByTitle("Versions").click();
  await page.getByLabel("Version name").fill("Initial order");
  await btn("Save version").click();
  await expect(btn("Restore copy")).toBeVisible();
  await page.getByTitle("Close versions").click();
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  if (!(await btn("₹8,000").isVisible())) await btn("Test data").click();
  await btn("₹8,000").click();
  await page.getByTitle("Versions").click();
  await page.getByText("Compare with draft").click();
  await expect(page.getByText("Edited test input")).toBeVisible();
  await page.getByTitle("Close versions").click();
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await btn("History").click();
  await expect(page.locator(".run-detail")).toHaveCount(2);
  await page.locator(".run-detail>summary").first().click();
  await btn("Compare previous").click();
  await expect(page.locator(".compare-run")).toContainText(
    "Branch yes → Branch no",
  );
  await expect(page.locator(".compare-run")).toContainText(
    "Skipped → Successful",
  );
  await page.screenshot({ path: "docs/history.png", fullPage: true });
  await btn("Restore as copy").click();
  await expect(page.getByLabel("Amount")).toHaveValue("8000");
});
test("an older tab warns before overwriting a newer saved draft", async ({
  page,
  context,
}) => {
  const url = "http://127.0.0.1:4898/";
  await page.goto(url);
  await expect(page.getByText("Browser demo")).toBeVisible();
  const other = await context.newPage();
  await other.goto(url);
  await expect(other.getByText("Browser demo")).toBeVisible();
  await page.getByLabel("Workflow name").fill("Newer draft");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("forge-v1")))
    .toContain("Newer draft");
  await other.getByLabel("Workflow name").fill("Stale tab");
  await expect(other.getByRole("alert")).toContainText(
    "Another tab saved changes",
  );
  await other.close();
  await page.reload();
  await expect(page.getByLabel("Workflow name")).toHaveValue("Newer draft");
});
test("guide tests the cutoff privately, then loads a case for a real run", async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole("button", { name, exact: true });
  await page.goto("http://127.0.0.1:4898/?private=1#guide");
  await btn("Create order example").click();
  await btn("Test boundaries").click();
  await expect(page.locator(".case-row")).toHaveCount(3);
  await expect(page.locator(".case-row").nth(1)).toContainText("Save order");
  await expect(page.locator(".case-row").last()).toContainText(
    "Priority alert",
  );
  await expect(page.locator(".react-flow__edge")).toHaveCount(5);
  await expect(page.locator(".case-row").last()).toBeInViewport({
    ratio: 0.98,
  });
  await page.screenshot({ path: "docs/boundary-tests.png" });
  await page.locator(".case-row").last().click();
  await expect(page.getByLabel("Amount")).toHaveValue("10001");
  await btn("History").click();
  await expect(page.getByText(/No runs yet/)).toBeVisible();
  await btn("Editor").click();
  await btn("Run workflow").click();
  await expect(page.getByText("Workflow completed")).toBeVisible();
  await btn("Inbox").click();
  await expect(page.locator(".entry")).toContainText("Aria");
});
test("shared starter URL exposes just a public template in a temporary session", async ({
  page,
}) => {
  await page.goto(
    "http://127.0.0.1:4898/?private=1#template/production-planning",
  );
  await expect(
    page.getByText("Temporary session", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Use template" })).toHaveCount(
    1,
  );
  await page.getByRole("button", { name: "Use template" }).click();
  await expect(page.getByLabel("Workflow name")).toHaveValue(
    "Production planning",
  );
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});
test("the guide is served in both editions and a copied link excludes user input", async ({
  page,
  context,
}) => {
  for (const port of [4897, 4898]) {
    const res = await page.request.get(
      "http://127.0.0.1:" + port + "/FlowForge-Guide.pdf",
    );
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("application/pdf");
    expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("http://127.0.0.1:4898/");
  await page.getByLabel("Workflow name").fill("My draft");
  await page.getByRole("button", { name: "Templates", exact: true }).click();
  await page
    .getByRole("button", { name: "Copy link to Order routing", exact: true })
    .click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toBe("http://127.0.0.1:4898/?private=1#template/order-routing");
});
