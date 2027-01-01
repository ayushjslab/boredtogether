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
  await expect(a.getByText("2 / 40 here")).toBeVisible();
  await a.getByRole("textbox",{name:"Chat message"}).fill("Hello from desktop");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await expect(b.getByText("Hello from desktop")).toBeVisible();
  await a.getByRole("button",{name:"I'm bored",exact:true}).click();
  await b.getByRole("navigation",{name:"Room navigation"}).getByRole("button",{name:"Activities"}).click();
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

test("phone navigation keeps chat, invite, and activities usable without overflow", async ({browser}) => {
 const context=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 try {
  await page.goto("/lounge");
  await page.getByLabel("I am 18 or older.").check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(page.getByRole("textbox",{name:"Chat message"})).toBeVisible();
  await expect(page.getByText("Live",{exact:true})).toBeVisible();
  const nav=page.getByRole("navigation",{name:"Room navigation"});
  await expect(nav.getByRole("button",{name:"Chat"})).toHaveAttribute("aria-pressed","true");
  await page.getByRole("textbox",{name:"Chat message"}).fill("My unsent mobile draft");
  await nav.getByRole("button",{name:"Lounge"}).click();
  await expect(page.getByRole("img",{name:/pixel art café/})).toBeVisible();
  await nav.getByRole("button",{name:"Activities"}).click();
  await expect(page.getByRole("heading",{name:"I'm bored"})).toBeVisible();
  await expect(page.getByRole("link",{name:/Neal|Zooniverse/i})).toHaveCount(0);
  await page.getByRole("tab",{name:"Daily world"}).click();
  await expect(page.getByRole("heading",{name:"Build today's world"})).toBeVisible();
  await nav.getByRole("button",{name:"Chat"}).click();
  await expect(page.getByRole("textbox",{name:"Chat message"})).toHaveValue("My unsent mobile draft");
  await page.setViewportSize({width:320,height:380});
  await expect(page.getByRole("button",{name:"Send",exact:true})).toBeInViewport();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 } finally {await context.close();}
});

test("returning guests re-enter directly and can report, block and unblock from the phone",async({browser})=>{
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});
 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const a=await desktop.newPage(), b=await mobile.newPage();
 try {
  for(const p of [a,b]){
   await p.goto("/");
   await p.getByRole("button",{name:/Let's be bored together/}).click();
   await p.getByLabel("I am 18 or older.").check();
   await p.getByLabel(/I accept the/).check();
   await p.getByRole("button",{name:"Enter the lounge"}).click();
   await expect(p.getByText("Live",{exact:true})).toBeVisible();
  }
  await a.getByRole("textbox",{name:"Chat message"}).fill("A message for the moderation flow");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  const message=b.locator("article").filter({hasText:"A message for the moderation flow"});
  await expect(message).toBeVisible();
  await message.locator("summary").click();
  await message.getByRole("button",{name:"Report",exact:true}).click();
  await expect(b.getByRole("dialog",{name:"Report a message"})).toBeVisible();
  await b.getByLabel("Report reason").fill("Testing the report flow");
  await b.getByRole("button",{name:"Send report"}).click();
  await expect(b.getByText("Report sent for review")).toBeVisible();
  await message.locator("summary").click();
  await message.getByRole("button",{name:"Block",exact:true}).click();
  await expect(message).toHaveCount(0);
  await b.getByRole("button",{name:"Your guest"}).click();
  await b.getByText("Blocked guests (1)",{exact:true}).click();
  await b.getByRole("button",{name:"Unblock",exact:true}).click();
  await b.getByRole("button",{name:"Close guest settings"}).click();
  await expect(message).toBeVisible();
  await b.goto("/");
  await b.getByRole("button",{name:/Let's be bored together/}).click();
  await expect(b).toHaveURL(/\/lounge/);
  await expect(b.getByText("Live",{exact:true})).toBeVisible();
  await expect(b.getByRole("dialog")).toHaveCount(0);
 }finally{await desktop.close();await mobile.close();}
});

test("quiet-room companion stays local and doesn't interrupt real chat",async({browser})=>{
 const mobile=await browser.newContext({viewport:{width:320,height:640},isMobile:true,hasTouch:true});
 const desktop=await browser.newContext({viewport:{width:1440,height:900}});
 const a=await mobile.newPage(),b=await desktop.newPage();
 async function enter(p:typeof a){
  await p.goto("/lounge");
  await p.getByLabel("I am 18 or older.").check();await p.getByLabel(/I accept the/).check();
  await p.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
  await expect(p.getByText("Live",{exact:true})).toBeVisible();
 }
 try {
  await enter(a);await expect(a.getByText("1 / 40 here")).toBeVisible();
  await a.getByRole("textbox",{name:"Chat message"}).fill("A public draft, not sent");
  await a.getByRole("button",{name:/Chat with Miso/}).click();
  await expect(a.getByText("Automated café companion")).toBeVisible();
  await a.getByRole("button",{name:"Tell me a joke"}).click();
  const history=a.getByRole("log",{name:"Companion conversation"});
  await expect(history.locator("article.miso")).toHaveCount(2);
  const first=await history.locator("article.miso p").last().innerText();
  await a.getByRole("textbox",{name:"Message Miso"}).fill("Another joke please");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await expect(history.locator("article.miso")).toHaveCount(3);
  expect(await history.locator("article.miso p").last().innerText()).not.toBe(first);
  await expect(a.getByText("1 / 40 here")).toBeVisible();
  await enter(b);
  await expect(a.getByText("2 / 40 here")).toBeVisible();
  await expect(a.getByRole("button",{name:/Public chat.*1 other guest here/})).toBeVisible();
  await expect(b.getByRole("log",{name:"Chat history"})).not.toContainText(first);
  await expect(b.getByRole("log",{name:"Chat history"})).not.toContainText("Another joke please");
  await a.getByRole("button",{name:/Public chat.*1 other guest here/}).click();
  await expect(a.getByRole("textbox",{name:"Chat message"})).toHaveValue("A public draft, not sent");
  await a.getByRole("button",{name:"Send",exact:true}).click();
  await expect(b.getByText("A public draft, not sent",{exact:true})).toBeVisible();
  expect(await a.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 }finally{await mobile.close();await desktop.close();}
});


test("guests can pick a nickname at entry and duplicate active names are distinguished",async({browser})=>{
 const aContext=await browser.newContext({viewport:{width:1440,height:900}});
 const bContext=await browser.newContext({viewport:{width:320,height:640},hasTouch:true,isMobile:true});
 const a=await aContext.newPage(),b=await bContext.newPage();
 try {
  for(const p of [a,b]){
   await p.goto("/lounge");
   await p.getByRole("textbox",{name:"Display name (optional)"}).fill("Alex");
   await p.getByLabel("I am 18 or older.").check();
   await p.getByLabel(/I accept the/).check();
   await p.getByRole("dialog").getByRole("button",{name:"Enter the lounge"}).click();
   await expect(p.getByText("Live",{exact:true})).toBeVisible();
  }
  await expect(a.getByText("2 / 40 here")).toBeVisible();
  await b.getByRole("button",{name:"Your guest"}).click();
  await expect(b.getByRole("textbox",{name:"Nickname"})).toHaveValue("Alex 2");
  await b.getByRole("textbox",{name:"Nickname"}).fill("Taylor");
  await b.getByRole("button",{name:"Save guest"}).click();
  await expect(b.getByRole("dialog")).toHaveCount(0);
  await b.reload();await expect(b.getByText("Live",{exact:true})).toBeVisible();
  await b.getByRole("button",{name:"Your guest"}).click();
  await expect(b.getByRole("textbox",{name:"Nickname"})).toHaveValue("Taylor");
  expect(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 }finally{await aContext.close();await bContext.close();}
});
