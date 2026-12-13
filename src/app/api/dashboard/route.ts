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
        error: "데모 데이터를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.",
      },
      { status: 503 },
    );
  }
}
