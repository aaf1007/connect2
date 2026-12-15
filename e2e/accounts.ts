import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";

type User = { id: string; email: string; password: string };

const local = "http://127.0.0.1:55321";
export async function withAccounts(run: (alice: User, bob: User) => Promise<void>) {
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
    if (users.length)
      execFileSync("uv", [
        "run",
        "--directory",
        "apps/api",
        "--locked",
        "python",
        "local_db.py",
        "clean-fixtures",
        ...users.map((user) => user.id),
      ]);
    await Promise.all(
      users.map(async ({ id }) => {
        const result = await admin(`/${encodeURIComponent(id)}`, { method: "DELETE" });
        if (!result.ok) throw new Error("Local fixture cleanup failed");
      }),
    );
  }
}

export async function login(page: Page, user: User) {
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
