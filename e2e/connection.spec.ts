import { expect, test } from "@playwright/test";

test("the dashboard connects to FastAPI", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.toString()));
  page.on("console", (message) => {
    if (message.text().includes("unhandledRejection")) errors.push(message.text());
  });
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("API connected");
  expect(errors).toEqual([]);
});

test("retry reaches FastAPI without reloading the dashboard", async ({ page }) => {
  await page.route("**/health", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("API unavailable");
  await page.unroute("**/health");
  const navigations: string[] = [];
  page.on("framenavigated", (frame) => navigations.push(frame.url()));
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("status")).toHaveText("API connected");
  expect(navigations).toEqual([]);
});
