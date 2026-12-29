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
