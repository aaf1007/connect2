import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { login, withAccounts } from "./accounts";

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.name)).toEqual([]);
});

function press(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true }).click();
}

test("profile edits survive reload, conflicts, and switching accounts", async ({ page }) => {
  test.setTimeout(90000);
  await withAccounts(async (alice, bob) => {
    await page.goto("/");
    await login(page, alice);
    await expect(page.getByText("Your profile is empty")).toBeVisible();
    const addRole = page.getByRole("button", { name: "Add role" });
    await addRole.click();
    await expect(page.getByLabel("Job title")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(addRole).toBeFocused();
    await press(page, "Add role");
    await page.getByLabel("Employer").fill("Northwind");
    await page.getByLabel("Job title").fill("Developer");
    await page.getByLabel("Start month").fill("2025-01");
    await page.getByLabel("End month").fill("2024-02");
    await press(page, "Save role");
    await expect(page.getByText(/End month must/)).toBeVisible();
    await page.getByLabel("Start month").fill("2023-01");
    const created = page.waitForResponse(
      (r) => r.url().endsWith("/profile/facts") && r.status() === 201,
    );
    await press(page, "Save role");
    const role = await (await created).json();
    await page.reload();
    await press(page, "Add achievement");
    await page.getByLabel("Achievement", { exact: true }).fill("Shipped one app");
    await page.getByLabel("Source note").fill("Q2 project retrospective");
    await press(page, "Save achievement");
    await expect(page.getByText("Shipped one app")).toBeVisible();
    await page.reload();
    await press(page, "Edit Developer");
    await page.getByLabel("End month").fill("2024-06");
    await press(page, "Save role");
    await expect(page.getByText("Jan 2023 – Jun 2024")).toBeVisible();
    await page.reload();
    await press(page, "Remove Developer");
    await expect(page.getByText(/Remove these achievements first/)).toBeVisible();
    await press(page, "Cancel");
    await press(page, "Add education");
    await page.getByLabel("Program").fill("Computer Science");
    await page.getByLabel("Institution").fill("West College");
    await page.getByLabel("Present").check();
    await press(page, "Save education");
    await expect(page.getByText("West College")).toBeVisible();
    await page.reload();
    await press(page, "Add skill");
    await page.getByLabel("Skill name").fill("PostgreSQL");
    await page.route(
      "**/profile/facts",
      async (route) => {
        const saved = await route.fetch();
        expect(saved.status()).toBe(201);
        await route.abort();
      },
      { times: 1 },
    );
    await press(page, "Save skill");
    await expect(page.getByText(/Changes could not be confirmed/)).toBeVisible();
    await press(page, "Save skill");
    await expect(page.getByText("PostgreSQL", { exact: true })).toHaveCount(1);
    await page.reload();

    await press(page, "Edit Shipped one app");
    await page.getByLabel("Achievement", { exact: true }).fill("First tab draft");
    const tab = await page.context().newPage();
    await tab.goto("/");
    await press(tab, "Edit Shipped one app");
    await tab.getByLabel("Achievement", { exact: true }).fill("Shipped two apps");
    await press(tab, "Save achievement");
    await expect(tab.getByText("Shipped two apps")).toBeVisible();
    expect(await tab.pageErrors()).toHaveLength(0);
    await tab.close();
    await press(page, "Save achievement");
    await expect(page.getByRole("dialog").getByText("Shipped two apps")).toBeVisible();
    await expect(page.getByLabel("Achievement", { exact: true })).toHaveValue("First tab draft");
    await press(page, "Use saved version");
    await page.reload();
    await expect(page.getByText("Shipped two apps")).toBeVisible();
    await press(page, "Sign out");
    const denied: number[] = [];
    await page.route(
      "**/profile/facts",
      async (route) => {
        const url = route.request().url();
        const headers = {
          "Content-Type": "application/json",
          "If-Match": '"2"',
          ...(await route.request().allHeaders()),
        };
        for (const method of ["PUT", "DELETE", "POST"]) {
          const result = await route.fetch({
            url: method === "POST" ? url : `${url}/${role.id}`,
            method,
            headers,
            postData:
              method === "POST"
                ? {
                    id: randomUUID(),
                    kind: "achievement",
                    details: { statement: "Test" },
                    role_id: role.id,
                  }
                : method === "PUT"
                  ? { kind: "role", details: role.details }
                  : undefined,
          });
          denied.push(result.status());
        }
        await route.continue();
      },
      { times: 1 },
    );
    await login(page, bob);
    await expect(page.getByText("Your profile is empty")).toBeVisible({ timeout: 15000 });
    await expect.poll(() => denied).toEqual([404, 404, 404]);
    await press(page, "Sign out");
    await login(page, alice);
    for (const content of [
      "Shipped two apps",
      "Q2 project retrospective",
      "West College",
      "PostgreSQL",
      "Jan 2023 – Jun 2024",
    ]) {
      await expect(page.getByText(content, { exact: true })).toHaveCount(1);
    }
    await press(page, "Remove Shipped two apps");
    await press(page, "Confirm removal");
    await expect(page.getByText("Shipped two apps")).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("Developer", { exact: true })).toBeVisible();
    await expect(page.getByText("Q2 project retrospective")).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 800 });
    await press(page, "Edit Developer");
    const editor = page.getByRole("dialog", { name: "Edit role" });
    await expect(editor).toBeVisible();
    expect(await editor.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await press(page, "Cancel");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
  });
});
