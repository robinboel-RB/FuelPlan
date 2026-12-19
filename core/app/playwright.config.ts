import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  expect: {
    timeout: 10_000
  },
  use: {
    baseURL: "http://127.0.0.1:3100",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
    trace: "on-first-retry"
  },
  webServer: {
    command: `node node_modules/next/dist/bin/next ${process.env.FUELPLAN_E2E_PRODUCTION === "1" ? "start" : "dev"} --hostname 127.0.0.1 --port 3100`,
    url: "http://127.0.0.1:3100",
    env: {
      NEXT_PUBLIC_VAPID_PUBLIC_KEY: "test_public_key"
    },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ]
});
