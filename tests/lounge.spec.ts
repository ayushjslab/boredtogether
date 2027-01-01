import { test, expect } from "@playwright/test";
test("desktop and mobile guests share chat, votes and daily world",async({browser})=>{
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const a=await desktop.newPage(),b=await mobile.newPage();
 try {
  for(const p of [a,b]) {
   await p.goto("/",{waitUntil:"domcontentloaded"});
   await expect(p.getByRole("heading",{name:"bored?"})).toBeVisible();
   await p.getByRole("button",{name:/Let's be bored together/}).click();
   await p.getByLabel("I am 18 or older.").check();
   await p.getByLabel(/I accept the/).check();
   await p.getByRole("button",{name:/Enter the lounge/}).click();
   await expect(p).toHaveURL(/\/lounge/);
   await expect(p.getByText("Live",{exact:true})).toBeVisible();
  }
  await expect(a.getByText("2 here")).toBeVisible();
  await a.getByRole("textbox",{name:"Chat message"}).fill("Hello from desktop");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await expect(b.getByText("Hello from desktop")).toBeVisible();
  await a.getByRole("button",{name:"I'm bored",exact:true}).click();
  await b.getByRole("button",{name:"I'm bored",exact:true}).click();
  await expect(a.getByRole("heading",{name:"The Mystery Button"})).toBeVisible();
  await a.getByRole("button",{name:"Join activity"}).click();
  await a.getByRole("button",{name:/Amber/}).click();
  await b.getByRole("tab",{name:"Daily world"}).click();
  await b.getByRole("button",{name:"Place tree at row 1, column 1",exact:true}).click();
  await a.getByRole("tab",{name:"Daily world"}).click();
  await expect(a.getByRole("button",{name:"Place tree at row 1, column 1",exact:true})).toBeDisabled();
  const widths=await b.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:window.innerWidth}));
  expect(widths.scroll).toBeLessThanOrEqual(widths.viewport);
  await b.reload();await expect(b.getByText("Hello from desktop")).toBeVisible();
 } finally {await desktop.close();await mobile.close();}
});

test("a delayed chat confirmation preserves a new draft and prevents duplicate submissions", async ({page}) => {
  const release = Promise.withResolvers<void>();
  await page.routeWebSocket(/\/socket\.io\//, socket => {
    const server = socket.connectToServer();
    server.onMessage(async frame => {
      // Socket.IO acknowledgments over Engine.IO start with 43.
      if (typeof frame === "string" && frame.startsWith("43")) await release.promise;
      socket.send(frame);
    });
  });
  await page.goto("/lounge");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const input = page.getByRole("textbox",{name:"Chat message"});
  await input.fill("First draft");
  await input.press("Enter");
  await expect(page.getByText("First draft",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Sending…"})).toBeDisabled();
  await input.press("Enter");
  await input.fill("Second draft");
  release.resolve();
  await expect(page.getByRole("button",{name:"Send",exact:true})).toBeEnabled();
  await expect(input).toHaveValue("Second draft");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(page.getByText("Second draft",{exact:true})).toBeVisible();
  await expect(page.getByText("First draft",{exact:true})).toHaveCount(1);
});

test("a second tab pauses the first, with manual reconnect and draft recovery", async ({page,context}) => {
  await page.goto("/lounge");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const input = page.getByRole("textbox",{name:"Chat message"});
  await input.fill("Saved in this tab");
  const second = await context.newPage();
  await second.goto("/lounge");
  await expect(second.getByText("Live",{exact:true})).toBeVisible();
  await expect(page.getByText("Offline",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Send",exact:true})).toBeDisabled();
  await page.getByRole("button",{name:"Reconnect"}).click();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  await expect(input).toHaveValue("Saved in this tab");
});

test("mobile gallery recovers from failed and malformed responses without losing navigation", async ({page}) => {
  await page.setViewportSize({width: 360, height: 800});
  let unavailable = true;
  await page.route("**/api/gallery", route => unavailable
    ? route.fulfill({status: 503, json: {error: "Unavailable"}})
    : route.fulfill({json: {days: []}}));
  await page.route("**/api/stats", route => unavailable
    ? route.fulfill({json: {visitors: 1}})
    : route.fulfill({json: {visitors: 6, contributions: 3, activities: 1, seconds: 600, countries: []}}));
  await page.goto("/");
  await page.getByRole("link", {name: "World gallery"}).click();
  await expect(page.getByRole("button", {name: "Retry summary"})).toBeVisible({timeout: 15000});
  await expect(page.getByRole("button", {name: "Try again"})).toBeVisible();
  unavailable = false;
  await page.getByRole("button", {name:"Retry summary"}).click();
  await page.getByRole("button", {name:"Try again"}).click();
  await expect(page.getByRole("link", {name: "Visit the lounge"})).toBeVisible();
  await expect(page.getByRole("region", {name: "Room summary"})).toContainText("Minutes together");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
