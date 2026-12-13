import type { DashboardData, Screen } from "./types";
import { ROOM_TYPES, STATUS } from "./types";
import { pct, stamp, time, won } from "./format";
export type Cell = string | number | null;
export interface Column {
  key: string;
  label: string;
  kind?: "money" | "percent" | "time" | "stamp" | "number" | "status";
}
export interface TableModel {
  columns: Column[];
  rows: Record<string, Cell>[];
}
export function tableModel(
  data: DashboardData,
  screen: Screen,
  params: URLSearchParams,
): TableModel {
  const names = Object.fromEntries(data.config.map((b) => [b.id, b.name]));
  if (screen === "operations") {
    const view = params.get("view") ?? "rooms";
    if (view === "arrivals" || view === "departures")
      return {
        columns: [
          { key: "reservationId", label: "합성 예약번호" },
          { key: "branch", label: "지점" },
          { key: "roomNumber", label: "객실" },
          { key: "channel", label: "예약 채널" },
          {
            key: "eventTime",
            label: view === "arrivals" ? "입실 시각" : "퇴실 시각",
            kind: "time",
          },
          { key: "status", label: "상태", kind: "status" },
        ],
        rows: data.operations[view].map((r) => ({
          ...r,
          branch: names[r.branchId],
          eventTime: view === "arrivals" ? r.checkIn : r.checkOut,
        })),
      };
    return {
      columns: [
        { key: "branch", label: "지점" },
        { key: "number", label: "객실" },
        { key: "typeName", label: "유형" },
        { key: "status", label: "운영 상태", kind: "status" },
        { key: "cleaning", label: "청소 상태", kind: "status" },
        { key: "reservationId", label: "합성 예약번호" },
      ],
      rows: data.operations.rooms.map((r) => ({
        ...r,
        branch: names[r.branchId],
        typeName: ROOM_TYPES[r.type],
      })),
    };
  }
  if (screen === "profitability")
    return {
      columns: [
        { key: "channel", label: "예약 채널" },
        { key: "revenue", label: "총매출", kind: "money" },
        { key: "share", label: "구성비", kind: "percent" },
        { key: "nights", label: "판매 객실박", kind: "number" },
        { key: "commission", label: "채널 수수료", kind: "money" },
        { key: "feeRate", label: "수수료 / 총매출", kind: "percent" },
      ],
      rows: data.channels.map((c) => ({
        ...c,
        feeRate: c.revenue ? c.commission / c.revenue : null,
      })),
    };
  if (screen === "data-health")
    return {
      columns: [
        { key: "hour", label: "생성 기준 시각", kind: "stamp" },
        { key: "completedAt", label: "실행 시각", kind: "stamp" },
        { key: "status", label: "결과", kind: "status" },
        { key: "records", label: "객실박 레코드", kind: "number" },
        { key: "message", label: "메시지" },
      ],
      rows: data.runs.map((r) => ({
        ...r,
        message: r.message ?? "품질 검사 통과",
      })),
    };
  return {
    columns: [
      { key: "name", label: "지점" },
      { key: "rooms", label: "객실 수", kind: "number" },
      { key: "revenue", label: "총매출", kind: "money" },
      { key: "occupancy", label: "점유율", kind: "percent" },
      { key: "adr", label: "ADR", kind: "money" },
      { key: "revpar", label: "RevPAR", kind: "money" },
      { key: "profit", label: "공헌이익", kind: "money" },
      { key: "achievement", label: "목표 달성", kind: "percent" },
    ],
    rows: data.branches.map((b) => ({ ...b })),
  };
}
export function displayCell(value: Cell, kind?: Column["kind"]) {
  if (value === null || value === undefined) return "—";
  if (kind === "money") return `₩${won(Number(value))}`;
  if (kind === "percent") return pct(Number(value));
  if (kind === "number") return won(Number(value));
  if (kind === "time") return time(String(value));
  if (kind === "stamp") return stamp(String(value));
  if (kind === "status")
    return (
      { success: "완료", failed: "실패", ...STATUS }[String(value)] ??
      String(value)
    );
  return String(value);
}
export function visibleRows(model: TableModel, params: URLSearchParams) {
  const search = (params.get("search") ?? "").trim().toLowerCase();
  const channel = params.get("channel") ?? "all",
    status = params.get("status") ?? "all";
  const sort = params.get("sort") ?? model.columns[0].key,
    desc = params.get("desc") === "true";
  return model.rows
    .filter(
      (row) =>
        (channel === "all" || row.channel === channel) &&
        (status === "all" ||
          row.status === status ||
          row.cleaning === status) &&
        (!search ||
          model.columns.some((col) =>
            displayCell(row[col.key], col.kind).toLowerCase().includes(search),
          )),
    )
    .sort((a, b) => {
      const av = a[sort],
        bv = b[sort];
      if (av === null) return bv === null ? 0 : 1;
      if (bv === null) return -1;
      const comparison =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av ?? "").localeCompare(String(bv ?? ""), "ko");
      return desc ? -comparison : comparison;
    });
}
function csvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}
export function exportCsv(model: TableModel, params: URLSearchParams) {
  return (
    "\uFEFF" +
    [
      model.columns.map((c) => csvCell(c.label)).join(","),
      ...visibleRows(model, params).map((row) =>
        model.columns
          .map((c) => csvCell(displayCell(row[c.key], c.kind)))
          .join(","),
      ),
    ].join("\r\n")
  );
}
