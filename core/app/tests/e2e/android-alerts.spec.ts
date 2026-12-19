import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true,
  userAgent: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36"
});

for (const [label, watch, duration, interval] of [
  ["Galaxy Watch", "galaxy", 120, 60], ["Garmin", "garmin", 180, 30], ["COROS", "coros", 60, 0]
] as const) {
  test(label + " offers a separate Android test and an unstarted plan", async ({page}) => {
    await page.goto("/?private=example#home");
    await page.getByRole("button", {name: duration + " min", exact: true}).click();
    await page.getByRole("link", {name:"Horloge en meldingen instellen"}).click();
    await page.getByRole("button", {name:label, exact:true}).click();
    const panel = page.getByRole("region", {name:"Android-meldingen"});
    const suffix = "#Intent;scheme=fuelplan;package=be.fuelplan.watch;S.browser_fallback_url=" +
      encodeURIComponent(new URL(page.url()).origin + "/#log") + ";end";
    await expect(panel.getByRole("link", {name:"Test openen voor " + label}))
      .toHaveAttribute("href", "intent://alerts/v1?watch=" + watch + suffix);
    await expect(panel.getByRole("link", {name:"Plan openen in de app"}))
      .toHaveAttribute("href", `intent://alerts/v1?duration=${duration}&interval=${interval}&watch=${watch}${suffix}`);
    await expect(panel).toContainText("Test over 30 seconden");
    if (!interval) await expect(panel).toContainText("zonder eetmeldingen");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    expect(await page.evaluate(() => localStorage.getItem("fuelplan.timer.v1"))).toBeNull();
    await page.getByRole("link", {name:"Simulatie", exact:true}).click();
    await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
  });
}

test("Unavailable plans do not launch a timer and a pending server stop blocks handoff", async ({page, context}) => {
  await page.goto("/");
  await page.getByLabel("Duur (min)").fill("721");
  await page.getByRole("link", {name:"Horloges", exact:true}).click();
  await expect(page.getByRole("link", {name:/Test openen voor/})).toBeVisible();
  await expect(page.locator("a[href^='intent://alerts/v1?duration']")).toHaveCount(0);
  const other = await context.newPage();
  await other.goto("/#log");
  await other.evaluate(() => localStorage.setItem("fuelplan.serverPlan.v1", JSON.stringify({state:"stopping"})));
  await expect(page.getByText(/Rond eerst je webtraining af/)).toBeVisible();
  await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
  await other.evaluate(() => {
    localStorage.setItem("fuelplan.timer.v1", JSON.stringify({anchor:null}));
    localStorage.removeItem("fuelplan.serverPlan.v1");
  });
  await expect(page.getByText("Controleer je sessie")).toBeVisible();
  await expect(page.locator("a[href^='intent:']")).toHaveCount(0);
});
