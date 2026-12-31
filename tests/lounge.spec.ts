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
   await expect(p.getByText("Connected",{exact:true})).toHaveCount(0);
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
