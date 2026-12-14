import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";

type User = { id: string; email: string; password: string };

const local = "http://127.0.0.1:55321";
async function withAccounts(run: (alice: User, bob: User) => Promise<void>) {
  const config = JSON.parse(
    execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8" }),
  );
  if (config.API_URL !== local || !config.SERVICE_ROLE_KEY)
    throw new Error("Local Supabase required");
  const admin = (path: string, options: RequestInit) =>
    fetch(`${local}/auth/v1/admin/users${path}`, {
      ...options,
      redirect: "error",
      headers: {
        apikey: config.SERVICE_ROLE_KEY,
        Authorization: `Bearer ${config.SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
    });
  const users: User[] = [];
  async function create() {
    const email = `test-${randomUUID()}@example.test`;
    const password = randomUUID();
    const response = await admin("", {
      method: "POST",
      body: JSON.stringify({ email, password, email_confirm: true }),
    });
    if (!response.ok) throw new Error(`Local user setup failed (${response.status})`);
    const { id } = await response.json();
    const user = { id, email, password };
    users.push(user);
    return user;
  }
  try {
    await run(await create(), await create());
  } finally {
    await Promise.all(
      users.map(async ({ id }) => {
        const result = await admin(`/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (!result.ok) throw new Error("Local fixture cleanup failed");
      }),
    );
  }
}

async function login(page: Page, user: User) {
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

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
