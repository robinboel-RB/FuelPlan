import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 360, height: 780 } });

test("mobile training can pause, reload, resume and save actual intake", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button",{name:"Open livecoach"})).toBeEnabled({timeout: 20000});
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole("button", {name: "60 min", exact: true}).click();
  await expect(page.getByText("Geen eetmeldingen")).toBeVisible();
  await page.getByRole("button", {name: "180 min", exact: true}).click();
  await expect(page.getByText("5 × 30 g koolhydraten")).toBeVisible();
  await page.getByRole("button", {name: "Open livecoach"}).click();
  await page.getByRole("button", {name: "Start echte training"}).click();
  await expect(page.getByText(/Volgende portie van 30 g over (30:00|29:5[0-9])/)).toBeVisible();
  await page.getByRole("button", {name: "Noteer 15 g"}).click();
  await expect(page.getByText("15 g genoteerd", {exact:true})).toBeVisible();
  await page.getByRole("button", {name:"Laatste inname ongedaan maken"}).click();
  await page.getByRole("button", {name: "Noteer 30 g"}).click();
  await page.getByRole("button", {name: "Pauzeer"}).click();
  await expect(page.getByText("Gepauzeerd")).toBeVisible();
  await page.reload();
  await page.getByRole("button", {name: "Hervat"}).click();
  await page.getByRole("button", {name: "Afronden en bewaren"}).click();
  await page.getByRole("button", {name: "Ja, bewaar training"}).click();
  await page.getByRole("link", {name: "Bekijk historiek"}).click();
  await expect(page.getByText(/Genoteerd 30 g/)).toHaveCount(1);
  await page.getByLabel("Hoe voelde het?").selectOption("Maaglast");
  await page.reload();
  await expect(page.getByLabel("Hoe voelde het?")).toHaveValue("Maaglast");
});

test("COROS file stays local, importing twice creates one row", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Historiek", exact: true }).click();
  await page.getByText("Importeer een FIT of TCX", {exact:true}).click();
  await page.getByRole("button", {name: "COROS"}).click();
  const file = { name: "test.tcx", mimeType: "application/xml", buffer: Buffer.from(
    '<TrainingCenterDatabase><Activities><Activity Sport="Running"><Lap StartTime="2025-01-02T03:04:05Z"><TotalTimeSeconds>4500</TotalTimeSeconds><DistanceMeters>11200</DistanceMeters></Lap></Activity></Activities></TrainingCenterDatabase>') };
  const upload = page.getByLabel(/Importeer één TCX van COROS/);
  await upload.setInputFiles(file);
  await expect(page.getByText(/11,20 km/)).toBeVisible();
  await upload.setInputFiles(file);
  await expect(page.getByText(/staat al in je historiek/)).toBeVisible();
  await expect(page.getByText(/11,20 km/)).toHaveCount(1);
  page.once("dialog", d => d.accept());
  await page.getByRole("button", {name: "Verwijder activiteit"}).click();
  await expect(page.getByText("Nog geen trainingen bewaard.")).toBeVisible();
});

test("matches a local FIT summary only after confirmation and preserves food logs", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("fuelplan.history.v1", JSON.stringify([{
      id: "phone-1", source:"Telefoon", startMs: Date.parse("2025-01-02T03:04:06Z"),
      durationSeconds: 4499, sport:"Lopen", distanceMeters:null, carbs:45, planned:30
    }]));
  });
  // Synthetic single run produced by the official Encoder, as in fitImport.test.ts.
  const buffer = Buffer.from("DgLnUkcAAAAuRklUKcRAAAAAAAQAAQIEBIYBAoQCAoQABCW22EH/AAEAQQAAEgAGBQECAgSGCASGBwSGCQSGEAECAQEltthBhKpEAEBLTAAAFxEAi5S0", "base64");
  await page.goto("/");
  await page.getByRole("link", { name: "Historiek", exact: true }).click();
  await page.getByText("Importeer een FIT of TCX", {exact:true}).click();
  await page.getByRole("button", {name: "COROS"}).click();
  const upload = page.getByLabel(/Importeer één TCX van COROS/);
  const file = { name:"synthetic.fit", mimeType:"application/octet-stream", buffer };
  await upload.setInputFiles(file);
  await expect(page.getByText(/Mogelijk dezelfde training/)).toBeVisible();
  await expect(page.getByText(/11,20 km/)).toHaveCount(0);
  await page.getByRole("button", {name:"Koppel aan telefoonsessie"}).click();
  await expect(page.getByText(/11,20 km/)).toBeVisible();
  await expect(page.getByText(/Genoteerd 45 g/)).toHaveCount(1);
  await upload.setInputFiles(file);
  await expect(page.getByText(/staat al in je historiek/)).toBeVisible();
  await expect(page.locator("#history article")).toHaveCount(1);
});
