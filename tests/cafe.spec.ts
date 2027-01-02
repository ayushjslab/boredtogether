import { test, expect, type Page } from "@playwright/test";

async function join(page: Page, name: string) {
  await page.goto("/lounge");
  await page.getByLabel("Display name (optional)").fill(name);
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button", { name: "Enter the lounge" }).click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
}
test("three guests share a table privately, reconnect, vote and use the café on mobile", async ({
  browser,
}) => {
  const contexts = await Promise.all(
    [1440, 360, 1024].map((width, i) =>
      browser.newContext({
        viewport: { width, height: i === 1 ? 640 : 820 },
        isMobile: i === 1,
        hasTouch: i === 1,
        extraHTTPHeaders: { "x-forwarded-for": "192.0.2." + (80 + i) },
      }),
    ),
  );
  try {
    const [a, b, c] = await Promise.all(contexts.map((ctx) => ctx.newPage()));
    await Promise.all([join(a, "Mountain"), join(b, "Ocean"), join(c, "Forest")]);
    const nav = b.getByRole("navigation", { name: "Room navigation" });
    await nav.getByRole("button", { name: "Café" }).tap();
    await a.getByRole("button", { name: /Table 1, 0/ }).click();
    await a.getByRole("button", { name: "Join table 1" }).click();
    await expect(a.getByRole("tab", { name: "Table 1" })).toHaveAttribute("aria-selected", "true");
    await b.getByRole("button", { name: "Tables", exact: true }).tap();
    await b.getByRole("button", { name: "Join table 1" }).tap();
    await expect(b.getByLabel("Table message", { exact: true })).toBeVisible();
    await a.getByLabel("Table message", { exact: true }).fill("A secret at table one");
    await a.getByRole("button", { name: "Send to table" }).click();
    await expect(b.getByText("A secret at table one")).toBeVisible();
    await expect(c.getByRole("tab", { name: "Table 1" })).toHaveCount(0);
    await expect(c.getByText("A secret at table one")).toHaveCount(0);
    await b.getByRole("tab", { name: "General" }).tap();
    await expect(b.getByText("A secret at table one")).toHaveCount(0);
    await b.reload();
    await b.getByRole("tab", { name: "Table 1" }).tap();
    await expect(b.getByText("A secret at table one")).toBeVisible();
    await b.getByRole("button", { name: "Leave", exact: true }).tap();
    await expect(b.getByRole("tab", { name: "Table 1" })).toHaveCount(0);
    await nav.getByRole("button", { name: "Café" }).tap();
    await b.getByRole("button", { name: "Meet Mochi" }).tap();
    await b.getByRole("button", { name: "Pet Mochi" }).tap();
    await expect(a.locator(".mochi")).toHaveAttribute("data-reacting", "true");
    await b.getByRole("button", { name: "Close", exact: true }).tap();
    await b.getByRole("button", { name: "Daily", exact: true }).tap();
    await b.locator(".daily .secondary").first().tap();
    await expect(b.locator(".daily")).toContainText("100%");
    await b.getByRole("button", { name: "Discuss in General" }).tap();
    await expect(b.locator("#chat-message")).toBeVisible();
    await a.getByRole("button", { name: "Guestbook", exact: true }).click();
    await a.getByLabel("Guestbook note").fill("The table by the window is lovely");
    await a.getByRole("button", { name: "Sign guestbook" }).click();
    await expect(c.locator(".cafe-snippets")).toContainText("table by the window");
    await a.getByRole("button", { name: "Close", exact: true }).click();
    await a.getByRole("button", { name: "Passport", exact: true }).click();
    await a.getByLabel("Favourite window seat").selectOption("3");
    await expect(a.getByLabel("Favourite window seat")).toHaveValue("3");
    await a.getByText("Use this guest on another device").click();
    await a.getByRole("button", { name: "Create one-time code" }).click();
    const code = await a.getByLabel("One-time code", { exact: true }).inputValue();
    const fresh = await browser.newContext({ extraHTTPHeaders: { "x-forwarded-for": "192.0.2.89" } });
    try {
      const next = await fresh.newPage();
      await next.goto("/lounge");
      await next.getByText("Use a code from another device").click();
      await next.getByLabel(/One-time code/).fill(code);
      await next.getByLabel("I am 18 or older.").check();
      await next.getByLabel(/I accept the/).check();
      await next.getByRole("dialog").getByRole("button", { name: "Enter the lounge" }).click();
      await expect(next.getByRole("tab", { name: "Table 1" })).toBeVisible();
      await next.locator(".guest-roster summary").click();
      await expect(next.locator(".guest-name").filter({ hasText: "Mountain" })).toContainText("you");
    } finally {
      await fresh.close();
    }
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()));
  }
});
test("a direct challenge and rematch stay private unless both guests consent", async ({ browser }) => {
  const contexts = await Promise.all(
    [0, 1, 2].map((i) =>
      browser.newContext({
        viewport: { width: i === 1 ? 375 : 1200, height: 760 },
        extraHTTPHeaders: { "x-forwarded-for": "192.0.2." + (90 + i) },
      }),
    ),
  );
  try {
    const [a, b, c] = await Promise.all(contexts.map((ctx) => ctx.newPage()));
    await Promise.all([join(a, "Hazel"), join(b, "Clove"), join(c, "Berry")]);
    await a.getByRole("button", { name: "View Clove", exact: true }).click();
    await a.getByRole("button", { name: "Challenge to chess" }).click();
    await b.locator(".chess-invite").getByRole("button", { name: "Accept" }).click();
    await expect(a.getByText("Your move.", { exact: true })).toBeVisible();
    await expect(c.getByText("Private game", { exact: true })).toBeVisible();
    await expect(c.getByRole("button", { name: "Watch game" })).toHaveCount(0);
    b.once("dialog", (d) => d.accept());
    await b.getByRole("button", { name: "Resign", exact: true }).click();
    await a.getByRole("button", { name: "Rematch" }).click();
    await b.locator(".chess-invite").getByRole("button", { name: "Accept" }).click();
    await expect(a.getByText("Your move.", { exact: true })).toBeVisible();
    a.once("dialog", (d) => d.accept());
    await a.getByRole("button", { name: "Resign", exact: true }).click();
    await expect(b.getByText("Black wins by resignation.")).toBeVisible();
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()));
  }
});
