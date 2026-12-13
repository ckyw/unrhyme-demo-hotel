import { getDashboard } from "../src/lib/database";
import { parseFilters } from "../src/lib/filters";
import { SCENARIOS } from "../src/lib/types";

async function checkDeployment() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url))
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL에 전용 Supabase 프로젝트의 HTTPS 주소가 필요합니다.",
    );
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY에 publishable key가 필요합니다.",
    );

  for (const scenario of Object.keys(SCENARIOS)) {
    const filters = parseFilters(new URLSearchParams({ scenario }));
    const data = await getDashboard(filters).catch(() => {
      throw new Error(
        `${scenario} 조회 실패. Data API, 읽기 권한, 초기 생성을 확인하세요.`,
      );
    });
    const latest = data.runs[0];
    const age = Date.now() - Date.parse(data.meta.asOf);
    if (
      data.meta.source !== "supabase" ||
      !Number.isFinite(age) ||
      age < 0 ||
      data.meta.stale ||
      latest?.status !== "success" ||
      latest.records !== 68400 ||
      Date.parse(latest.hour) !== Date.parse(data.meta.asOf) ||
      !data.quality.passed ||
      data.quality.totalNights !== 68400 ||
      data.config.length !== 4 ||
      data.operations.rooms.length !== 150 ||
      data.daily.length !== 30
    )
      throw new Error(
        `${scenario}의 최신 생성 이력, 재고 또는 데이터 품질을 확인하세요.`,
      );
    console.log(
      `${scenario} 조회 확인 · ${data.meta.asOf} · 150객실 · 68,400객실박`,
    );
  }
}

checkDeployment().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
