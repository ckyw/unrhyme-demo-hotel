import { BRANCH_IDS, type Filters, type Scenario, type Screen } from "./types";
import { defaultDates, kstDate, shiftDate } from "./format";
export const SCREENS: Screen[] = [
  "overview",
  "performance",
  "operations",
  "profitability",
  "data-health",
];
export function parseFilters(params: URLSearchParams): Filters {
  const defaults = defaultDates();
  const from = params.get("from") ?? defaults.from,
    to = params.get("to") ?? defaults.to;
  const validDate = (s: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    !Number.isNaN(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
  if (
    !validDate(from) ||
    !validDate(to) ||
    from > to ||
    to >= kstDate() ||
    from < shiftDate(kstDate(), -365)
  )
    throw new Error("어제까지 최근 365일 이내의 올바른 기간을 선택하세요.");
  const branches = [
    ...new Set(
      (params.get("branches") ?? BRANCH_IDS.join(","))
        .split(",")
        .filter(Boolean),
    ),
  ];
  if (!branches.length || branches.some((b) => !BRANCH_IDS.includes(b)))
    throw new Error("지점을 한 곳 이상 선택하세요.");
  const scenario = (params.get("scenario") ?? "normal") as Scenario;
  if (!["normal", "peak", "ota"].includes(scenario))
    throw new Error("지원하지 않는 시나리오입니다.");
  const screen = (params.get("screen") ?? "overview") as Screen;
  if (!SCREENS.includes(screen)) throw new Error("지원하지 않는 화면입니다.");
  return { from, to, branches, scenario, screen };
}
