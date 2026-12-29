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
