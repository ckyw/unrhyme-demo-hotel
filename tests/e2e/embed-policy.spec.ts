import { expect, test } from "@playwright/test";

const sameOrigin = "frame-ancestors 'self'; object-src 'none'; base-uri 'self'";
const demoPolicy =
  "frame-ancestors 'self' https://unrhyme.com; object-src 'none'; base-uri 'self'";

test("only public demo pages permit framing by the official Unrhyme origin", async ({
  request,
}) => {
  for (const path of [
    "/overview",
    "/overview?scenario=peak",
    "/performance",
    "/operations",
    "/profitability",
    "/data-health",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(200);
    const headers = response.headers();
    expect(headers["content-security-policy"], path).toBe(demoPolicy);
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["referrer-policy"], path).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headers["x-frame-options"], path).toBeUndefined();
  }

  const home = await request.get("/", { maxRedirects: 0 });
  expect(home.status()).toBe(307);
  expect(home.headers()["content-security-policy"]).toBe(sameOrigin);
  const api = await request.get("/api/dashboard?scenario=not-a-scenario");
  expect(api.status()).toBe(400);
  expect(api.headers()["content-security-policy"]).toBe(sameOrigin);
  const missing = await request.get("/not-a-demo-screen");
  expect(missing.status()).toBe(404);
  expect(missing.headers()["content-security-policy"]).toBe(sameOrigin);
});
