import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("public domain opens without sign-in and serves current Supabase snapshots", async ({
  request,
}) => {
  test.skip(!process.env.PUBLIC_DEMO_URL, "공개 도메인 전용 검사");
  const home = await request.get("/");
  expect(new URL(home.url()).pathname).toBe("/overview");
  for (const scenario of ["normal", "peak", "ota"]) {
    const response = await request.get(`/api/dashboard?scenario=${scenario}`, {
      maxRedirects: 0,
    });
    expect(response.status()).toBe(200);
    const data = await response.json();
    expect(data.meta).toMatchObject({ source: "supabase", stale: false });
    expect(data.quality).toMatchObject({
      passed: true,
      totalNights: 68400,
      totalRooms: 150,
    });
    expect(data.runs[0]).toMatchObject({ status: "success", records: 68400 });
  }
});

async function ready(page: Page) {
  await expect(page.locator(".data-line")).toContainText("데이터 조회 완료");
}
test("all five screens, responsive layouts, charts and 150 room tiles render", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [path, title] of [
    ["overview", "공간의 가치를, 숫자로 읽다."],
    ["performance", "서로 다른 공간, 함께 보는 성장."],
    ["operations", "오늘의 모든 객실, 한눈에."],
    ["profitability", "예약의 경로에서, 수익의 구조까지."],
    ["data-health", "신뢰할 수 있는 숫자의 시작."],
  ]) {
    await page.goto(`/${path}`);
    await ready(page);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    if (path === "operations")
      expect(await page.locator(".room-tile").count()).toBe(150);
    if (path === "overview" || path === "operations")
      await page.screenshot({
        path: `.tmp/screenshots/${testInfo.project.name}-${path}.png`,
        fullPage: path === "overview",
      });
  }
  expect(errors).toEqual([]);
});
test("period, branch, scenario and navigation persist in URLs and reloads", async ({
  page,
}) => {
  await page.goto("/overview");
  await ready(page);
  await page.getByRole("button", { name: "7일", exact: true }).click();
  await expect(page).toHaveURL(/from=/);
  await ready(page);
  const before = new URL(page.url());
  expect(before.searchParams.get("from")).not.toBeNull();
  await page.locator(".branch-filter summary").click();
  await page.locator(".branch-filter input[type=checkbox]").first().uncheck();
  await expect(page).toHaveURL(/branches=/);
  await ready(page);
  await page.getByLabel("데모 시나리오", { exact: true }).selectOption("ota");
  await expect(page).toHaveURL(/scenario=ota/);
  await ready(page);
  if (
    await page
      .getByRole("button", { name: "메뉴 열기", exact: true })
      .isVisible()
  )
    await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
  await page
    .getByRole("link", { name: "지점 · 객실 분석", exact: true })
    .click();
  await expect(page).toHaveURL(/\/performance\?/);
  await ready(page);
  const next = new URL(page.url());
  expect(next.searchParams.get("scenario")).toBe("ota");
  expect(next.searchParams.get("branches")).not.toContain("myeongdong");
  await page.reload();
  await ready(page);
  expect(page.url()).toBe(next.toString());
});
test("room dialog, keyboard escape, arrival and departure tables work", async ({
  page,
}) => {
  await page.goto("/operations");
  await ready(page);
  await page.locator(".room-tile").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("현재 투숙 예약번호")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("button", { name: "체크인", exact: true }).click();
  await expect(
    page.getByRole("columnheader", { name: "입실 시각" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "체크아웃", exact: true }).click();
  await expect(
    page.getByRole("columnheader", { name: "퇴실 시각" }),
  ).toBeVisible();
});
test("search, sort, data table and current filtered CSV agree", async ({
  page,
}) => {
  await page.goto("/profitability");
  await ready(page);
  await page.getByLabel("예약 채널", { exact: true }).selectOption("Agoda");
  await expect(page).toHaveURL(/channel=Agoda/);
  await page.getByLabel("표 검색", { exact: true }).fill("Agoda");
  await expect(page).toHaveURL(/search=Agoda/);
  await page.getByRole("button", { name: "총매출", exact: true }).click();
  await expect(
    page.locator(".table-toolbar + .table-scroll tbody tr"),
  ).toHaveCount(1);
  const shown = await page
    .locator(".table-toolbar + .table-scroll tbody tr")
    .innerText();
  expect(shown).toContain("Agoda");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "CSV 다운로드", exact: true }).click();
  const file = await (await download).path();
  const csv = await readFile(file!, "utf8");
  expect(csv).toContain("Agoda");
  expect(csv).not.toContain("Booking.com");
  expect(csv).toContain("채널 수수료");
  await page.getByLabel("표 검색", { exact: true }).fill("없는-예약");
  await expect(page.getByText("조건에 맞는 항목이 없습니다.")).toBeVisible();
  await page
    .getByRole("button", { name: "검색과 필터 초기화", exact: true })
    .click();
  await expect(
    page.locator(".table-toolbar + .table-scroll tbody tr"),
  ).toHaveCount(5);
  await page.goto("/overview");
  await ready(page);
  await page.locator(".chart-data summary").click();
  await expect(page.locator(".chart-data tbody tr")).toHaveCount(30);
});
test("API rejects invalid filters and write methods", async ({ request }) => {
  expect((await request.get("/api/dashboard?branches=wrong")).status()).toBe(
    400,
  );
  expect((await request.get("/api/dashboard?from=2026-02-30")).status()).toBe(
    400,
  );
  expect((await request.post("/api/dashboard", { data: {} })).status()).toBe(
    405,
  );
});
