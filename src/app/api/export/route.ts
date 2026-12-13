import { NextRequest, NextResponse } from "next/server";
import { parseFilters } from "@/lib/filters";
import { getDashboard } from "@/lib/database";
import { exportCsv, tableModel } from "@/lib/tables";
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
    const data = await getDashboard(filters);
    return new Response(
      exportCsv(
        tableModel(data, filters.screen, request.nextUrl.searchParams),
        request.nextUrl.searchParams,
      ),
      {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="unrhyme-${filters.screen}-${filters.to}.csv"`,
          "Cache-Control": "no-store",
          "X-Snapshot-As-Of": data.meta.asOf,
        },
      },
    );
  } catch {
    console.error("CSV database unavailable");
    return NextResponse.json(
      { error: "CSV를 생성할 수 없습니다." },
      { status: 503 },
    );
  }
}
