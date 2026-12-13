export type Screen =
  "overview" | "performance" | "operations" | "profitability" | "data-health";
export type Scenario = "normal" | "peak" | "ota";
export interface Branch {
  id: string;
  name: string;
  rooms: number;
  description: string;
}
export interface Metrics {
  revenue: number;
  roomRevenue: number;
  extras: number;
  available: number;
  sold: number;
  commission: number;
  payment: number;
  variable: number;
  ads: number;
  target: number;
  profit: number;
  occupancy: number | null;
  adr: number | null;
  revpar: number | null;
  margin: number | null;
  achievement: number | null;
}
export interface BranchMetrics extends Metrics {
  id: string;
  name: string;
  rooms: number;
  description: string;
}
export interface Daily extends Metrics {
  date: string;
}
export interface Room {
  id: string;
  branchId: string;
  number: string;
  type: string;
  status: "occupied" | "vacant" | "maintenance";
  cleaning: "clean" | "dirty" | "cleaning" | "maintenance";
  reservationId: string | null;
  checkIn: string | null;
  checkOut: string | null;
  channel: string | null;
}
export interface Movement {
  reservationId: string;
  roomId: string;
  roomNumber: string;
  branchId: string;
  channel: string;
  checkIn: string;
  checkOut: string;
  status: "scheduled" | "completed" | "no_show";
}
export interface Run {
  id: string;
  hour: string;
  completedAt: string;
  status: string;
  records: number;
  message: string | null;
}
export interface DashboardData {
  meta: {
    asOf: string;
    generatedAt: string;
    nextRun: string;
    version: string;
    source: "local" | "supabase";
    stale: boolean;
    scheduled: boolean;
  };
  config: Branch[];
  current: Metrics;
  previous: Metrics | null;
  branches: BranchMetrics[];
  daily: Daily[];
  roomTypes: (Metrics & { type: string })[];
  channels: {
    channel: string;
    revenue: number;
    commission: number;
    nights: number;
    share: number | null;
  }[];
  future: {
    date: string;
    available: number;
    booked: number;
    amount: number;
    occupancy: number | null;
  }[];
  operations: {
    rooms: Room[];
    arrivals: Movement[];
    departures: Movement[];
    date: string;
  };
  runs: Run[];
  quality: {
    totalRooms: number;
    totalNights: number;
    duplicates: number;
    invalidInventory: number;
    invalidStays: number;
    passed: boolean;
  };
}
export interface Filters {
  screen: Screen;
  from: string;
  to: string;
  branches: string[];
  scenario: Scenario;
}
export const BRANCH_IDS = ["myeongdong", "hongdae", "ddp", "bukchon"];
export const SCENARIOS: Record<Scenario, string> = {
  normal: "정상 운영",
  peak: "성수기 수요 증가",
  ota: "OTA 의존도 증가",
};
export const ROOM_TYPES: Record<string, string> = {
  standard: "스탠더드",
  twin: "트윈",
  deluxe: "디럭스",
};
export const STATUS: Record<string, string> = {
  occupied: "투숙 중",
  vacant: "공실",
  maintenance: "정비 중",
  clean: "청소 완료",
  dirty: "청소 대기",
  cleaning: "청소 중",
  scheduled: "예정",
  completed: "완료",
  no_show: "노쇼",
};
