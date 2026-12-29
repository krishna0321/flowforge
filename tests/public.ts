import { chromium } from "@playwright/test";
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const response = await page.goto(
    "https://flowforge-krishna0321.quartzfalcon1024.chatgpt.site/",
  );
  console.log(response?.status(), page.url(), await page.title());
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Run workflow");
  await page.getByText("Workflow completed").waitFor();
  await click("Output");
  console.log(await page.locator(".drawer").innerText());
  await page.reload();
  await click("History");
  await page
    .getByText(/Order routing/)
    .first()
    .waitFor();
  console.log(await page.locator("main").innerText(), errors);
} finally {
  await browser.close();
}
