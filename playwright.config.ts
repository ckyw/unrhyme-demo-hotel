import { defineConfig } from "@playwright/test";
const publicURL = process.env.PUBLIC_DEMO_URL;
if (
  publicURL &&
  (new URL(publicURL).protocol !== "https:" ||
    new URL(publicURL).origin !== publicURL)
)
  throw new Error("PUBLIC_DEMO_URL에는 경로가 없는 HTTPS 주소를 입력하세요.");

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 30_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: publicURL ?? "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 1000 } } },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 } } },
    { name: "mobile", use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: publicURL
    ? undefined
    : {
        command: "npm run dev",
        url: "http://127.0.0.1:3000",
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
