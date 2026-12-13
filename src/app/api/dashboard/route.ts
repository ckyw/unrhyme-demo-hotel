import { NextRequest, NextResponse } from "next/server";
import { parseFilters } from "@/lib/filters";
import { getDashboard } from "@/lib/database";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  let filters;
  try {
    filters = parseFilters(request.nextUrl.searchParams);
  } catch (error) {
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 400 },
    );
  }
  try {
    return NextResponse.json(await getDashboard(filters), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    console.error("Dashboard database unavailable");
    return NextResponse.json(
      {
        error:
          "데이터에 연결할 수 없습니다. 서버 또는 Supabase 연결 설정을 확인해주세요.",
      },
      { status: 503 },
    );
  }
}
