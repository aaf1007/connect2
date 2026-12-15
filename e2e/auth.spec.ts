import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

import { login, withAccounts } from "./accounts";

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.name)).toEqual([]);
});

test("verification recovers from an outage and refreshes a rejected token once", async ({
  page,
}) => {
  await withAccounts(async (alice) => {
    let checks = 0;
    let refreshes = 0;
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        url.pathname === "/auth/v1/token" &&
        url.searchParams.get("grant_type") === "refresh_token"
      )
        refreshes++;
    });
    await page.route("**/me", async (route) => {
      checks++;
      if (checks === 1) return route.fulfill({ status: 503 });
      if (checks === 2) return route.fulfill({ status: 401 });
      await route.continue();
    });
    await page.goto("/");
    await login(page, alice);
    const retry = page.getByRole("button", { name: "Retry verification" });
    await expect(retry).toBeVisible();
    await expect(page.getByText(alice.email)).toHaveCount(0);
    expect(refreshes).toBe(0);
    await retry.click();
    await expect(page.getByText(alice.email)).toBeVisible();
    expect(refreshes).toBe(1);
    expect(checks).toBe(3);
  });
});

test("local accounts stay separate across reload, sign-out and account switches", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  await withAccounts(async (alice, bob) => {
    const other = await browser.newPage();
    await page.goto("/");
    await expect(page.getByRole("status")).toHaveText("API connected");
    await login(page, { ...alice, password: randomUUID() });
    await expect(page.locator("form").getByRole("alert")).toHaveText(
      "Check your email and password and try again.",
    );
    await login(page, alice);
    await expect(page.getByText(alice.email)).toBeVisible();
    // Supply Alice's real ID on Bob's request. Only his token determines identity.
    let triedSelector = false;
    await other.route(
      "**/me",
      async (route) => {
        const url = new URL(route.request().url());
        url.searchParams.set("user_id", alice.id);
        triedSelector = true;
        await route.continue({ url: url.href });
      },
      { times: 1 },
    );
    await other.goto("http://localhost:3000/");
    await login(other, bob);
    await expect(other.getByText(bob.email)).toBeVisible();
    expect(triedSelector).toBe(true);
    await page.reload();
    await expect(page.getByText(alice.email)).toBeVisible();
    await page.goto("/?signed-in");
    await expect(page.getByText(alice.email)).toBeVisible();
    const held = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const delivered = Promise.withResolvers<void>();
    await page.route(
      "**/me",
      async (route) => {
        const response = await route.fetch();
        held.resolve();
        await release.promise;
        await route.fulfill({ response });
        delivered.resolve();
      },
      { times: 1 },
    );
    await page.reload();
    await held.promise;
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByLabel("Email")).toBeVisible();
    await login(page, bob);
    await expect(page.getByText(bob.email)).toBeVisible();
    release.resolve();
    await delivered.promise;
    await expect(page.getByText(alice.email)).toHaveCount(0);
    await expect(page.getByText(bob.email)).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByLabel("Email")).toBeVisible();
    let sentCredentials = false;
    page.on("request", (request) => {
      if (request.headers().authorization) sentCredentials = true;
    });
    await page.goBack();
    await expect(page.getByLabel("Email")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByText(alice.email)).toHaveCount(0);
    expect(sentCredentials).toBe(false);
    await other.reload();
    await expect(other.getByText(bob.email)).toBeVisible();
    expect((await other.pageErrors()).map((error) => error.name)).toEqual([]);
    await other.close();
  });
});
