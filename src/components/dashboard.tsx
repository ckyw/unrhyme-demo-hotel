"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ArrowUpDown,
  BedDouble,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Database,
  Download,
  Hotel,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
  DoorOpen,
  MapPin,
  Info,
  Clock3,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DashboardData,
  Filters,
  Metrics,
  Room,
  Screen,
} from "@/lib/types";
import { BRANCH_IDS, ROOM_TYPES, SCENARIOS, STATUS } from "@/lib/types";
import {
  compact,
  defaultDates,
  kstDate,
  pct,
  shiftDate,
  stamp,
  time,
  won,
} from "@/lib/format";
import {
  displayCell,
  tableModel,
  visibleRows,
  type TableModel,
} from "@/lib/tables";

const NAV = [
  {
    id: "overview",
    label: "경영 개요",
    icon: LayoutDashboard,
    eyebrow: "EXECUTIVE OVERVIEW",
    title: "공간의 가치를, 숫자로 읽다.",
    description: "서울의 네 공간, 오늘의 성과와 내일의 가능성을 연결합니다.",
  },
  {
    id: "performance",
    label: "지점 · 객실 분석",
    icon: Hotel,
    eyebrow: "PROPERTY PERFORMANCE",
    title: "서로 다른 공간, 함께 보는 성장.",
    description:
      "지점과 객실 유형의 차이에서 더 나은 운영의 실마리를 발견하세요.",
  },
  {
    id: "operations",
    label: "오늘의 운영",
    icon: DoorOpen,
    eyebrow: "DAILY OPERATIONS",
    title: "오늘의 모든 객실, 한눈에.",
    description:
      "입실부터 퇴실, 다음 손님을 맞을 준비까지. 공간의 현재를 확인하세요.",
  },
  {
    id: "profitability",
    label: "채널 · 수익성",
    icon: TrendingUp,
    eyebrow: "CHANNELS & PROFITABILITY",
    title: "예약의 경로에서, 수익의 구조까지.",
    description: "매출이 어디에서 오는지, 얼마가 남는지 함께 살펴보세요.",
  },
  {
    id: "data-health",
    label: "데이터 상태",
    icon: Database,
    eyebrow: "DATA HEALTH",
    title: "신뢰할 수 있는 숫자의 시작.",
    description:
      "데이터의 출처와 갱신 상태, 모든 지표의 계산 기준을 확인하세요.",
  },
] as const;
const COLORS = ["#772d46", "#779286", "#b59472", "#a2a9b7", "#d4c9bf"];
type Patch = (values: Record<string, string | null>) => void;

export default function Dashboard({ screen }: { screen: Screen }) {
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const params = new URLSearchParams(query);
  const dates = defaultDates();
  const filters: Filters = {
    screen,
    from: params.get("from") ?? dates.from,
    to: params.get("to") ?? dates.to,
    branches: (params.get("branches") ?? BRANCH_IDS.join(",")).split(","),
    scenario: (params.get("scenario") ?? "normal") as Filters["scenario"],
  };
  const requestParams = new URLSearchParams({
    screen,
    from: filters.from,
    to: filters.to,
    branches: filters.branches.join(","),
    scenario: filters.scenario,
  });
  const requestQuery = requestParams.toString();
  const [data, setData] = useState<DashboardData | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [refresh, setRefresh] = useState(0);
  const [mobile, setMobile] = useState(false),
    [help, setHelp] = useState(false),
    [room, setRoom] = useState<Room | null>(null);
  const [branchDetail, setBranchDetail] = useState<string | null>(null);
  const patch: Patch = (values) => {
    const p = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(values))
      if (v === null) p.delete(k);
      else p.set(k, v);
    window.history.replaceState(null, "", `/${screen}?${p}`);
  };
  useEffect(() => {
    const controller = new AbortController();
    let first = true;
    async function load() {
      await Promise.resolve();
      if (controller.signal.aborted) return;
      if (first) setLoading(true);
      try {
        const response = await fetch(`/api/dashboard?${requestQuery}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error);
        if (!controller.signal.aborted) {
          setData(json);
          setError("");
        }
      } catch (e) {
        if (!controller.signal.aborted)
          setError((e as Error).message || "데이터를 불러오지 못했습니다.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
        first = false;
      }
    }
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [requestQuery, refresh]);
  const nav = NAV.find((n) => n.id === screen)!;
  const linkQuery = new URLSearchParams({
    from: filters.from,
    to: filters.to,
    branches: filters.branches.join(","),
    scenario: filters.scenario,
  }).toString();
  const exportParams = new URLSearchParams(query);
  exportParams.set("screen", screen);
  exportParams.set("from", filters.from);
  exportParams.set("to", filters.to);
  const model = data ? tableModel(data, screen, params) : null;
  const selectedBranch = data?.branches.find((b) => b.id === branchDetail);
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        본문으로 이동
      </a>
      {mobile && (
        <button
          className="sidebar-backdrop"
          aria-label="메뉴 닫기"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={`sidebar ${mobile ? "is-open" : ""}`}>
        <Link href={`/overview?${linkQuery}`} className="brand">
          <span className="brand-mark">
            <Hotel size={23} strokeWidth={1.4} />
          </span>
          <span>
            <strong>UNRHYME STAY</strong>
            <small>HOSPITALITY INTELLIGENCE</small>
          </span>
        </Link>
        <div className="workspace">
          <span className="workspace-icon">U</span>
          <span>
            <strong>언라임 스테이</strong>
            <small>Seoul · 4 properties</small>
          </span>
          <span className="tiny-label">DEMO</span>
        </div>
        <span className="nav-label">WORKSPACE</span>
        <nav aria-label="주 메뉴">
          {NAV.map((item) => (
            <Link
              key={item.id}
              href={`/${item.id}?${linkQuery}`}
              onClick={() => setMobile(false)}
              aria-current={screen === item.id ? "page" : undefined}
              className={screen === item.id ? "nav-link active" : "nav-link"}
            >
              <item.icon size={18} />
              <span>{item.label}</span>
              {screen === item.id && <i />}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-note">
            <span className="tiny-label">SYNTHETIC DATA</span>
            <h3>
              머무는 경험을,
              <br />더 나은 의사결정으로.
            </h3>
            <p>
              150개 객실의 이야기를
              <br />
              데이터로 만나보세요.
            </p>
            <button onClick={() => setHelp(true)}>
              데모 사용 가이드 <ArrowRight size={15} />
            </button>
          </div>
          <div className="sidebar-source">
            <span
              className={`status-dot ${error || data?.meta.stale ? "warning" : ""}`}
            />{" "}
            {error
              ? "데이터 조회 오류"
              : !data
                ? "데이터 조회 중"
                : data.meta.source === "supabase"
                  ? "공개 데모 · 합성데이터"
                  : "로컬 데모 · 서버 타이머"}
          </div>
          <div className="profile">
            <span className="avatar">U</span>
            <span>
              <strong>UNRHYME workspace</strong>
              <small>Demo viewer · 읽기 전용</small>
            </span>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <button
              className="mobile-menu icon-button"
              aria-label="메뉴 열기"
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={12} />
            <strong>{nav.label}</strong>
          </div>
          <div className="topbar-right">
            <span className="synthetic-indicator">
              <i /> 합성 데이터 · 실제 실적 아님
            </span>
            <button
              className="icon-button"
              onClick={() => setHelp(true)}
              aria-label="사용 가이드"
            >
              <CircleHelp size={18} />
            </button>
            <span className="avatar small">U</span>
          </div>
        </header>
        <main id="main">
          <section className="page-heading">
            <div>
              <div className="eyebrow">{nav.eyebrow}</div>
              <h1>{nav.title}</h1>
              <p>{nav.description}</p>
            </div>
            <a
              className={`button export-button ${!data || loading ? "disabled" : ""}`}
              href={`/api/export?${exportParams}`}
              aria-disabled={!data || loading}
              onClick={(e) => {
                if (!data || loading) e.preventDefault();
              }}
            >
              <Download size={15} /> CSV 다운로드
            </a>
          </section>
          <FilterBar
            key={`${filters.from}:${filters.to}`}
            filters={filters}
            data={data}
            patch={patch}
          />
          <div className="data-line">
            <span>
              <i
                className={`status-dot ${error || data?.meta.stale ? "warning" : ""}`}
              />
              {loading
                ? "데이터 조회 중"
                : error
                  ? "조회 오류"
                  : data?.meta.stale
                    ? "갱신 지연"
                    : "데이터 조회 완료"}
              <b>·</b>
              {screen === "operations"
                ? `운영일 ${data?.operations.date ?? kstDate()}`
                : `숙박일 ${filters.from} — ${filters.to}`}
              <b>·</b> KRW · 부가세 제외
            </span>
            <button
              onClick={() => setRefresh((n) => n + 1)}
              className="text-button refresh-button"
              aria-label="데이터 새로고침"
            >
              <RefreshCw size={12} className={loading ? "spin" : ""} />
              {data ? `${time(data.meta.asOf)} KST 기준` : "서버 연결 중"}
            </button>
          </div>
          {error && (
            <div className="alert error" role="alert">
              <Info size={18} />
              <span>{error}</span>
              <button
                className="text-button"
                onClick={() => setRefresh((n) => n + 1)}
              >
                다시 시도
              </button>
            </div>
          )}
          {data?.meta.stale && (
            <div className="alert" role="status">
              <Clock3 size={18} />
              <span>
                최근 성공 갱신이 90분을 넘었습니다. {stamp(data.meta.asOf)} 기준
                데이터를 표시합니다.
              </span>
            </div>
          )}
          {loading ? (
            <LoadingSkeleton />
          ) : !data ? (
            <div className="empty-state">
              <Database size={34} />
              <h2>아직 데이터를 가져오지 못했습니다.</h2>
              <p>잠시 후 다시 시도해주세요.</p>
              <button
                className="button"
                onClick={() => setRefresh((n) => n + 1)}
              >
                다시 불러오기
              </button>
            </div>
          ) : (
            <div className={error ? "outdated-content" : ""}>
              {screen === "overview" && (
                <>
                  <Kpis current={data.current} previous={data.previous} />
                  <div className="section-grid overview-charts">
                    <TrendChart daily={data.daily} />
                    <Goals metrics={data.current} />
                  </div>
                  <div className="section-grid summary-grid">
                    <Panel
                      title="지점별 성과"
                      subtitle="각 공간의 성과를 같은 기준으로 비교합니다."
                      action={
                        <Link
                          className="text-button"
                          href={`/performance?${linkQuery}`}
                        >
                          상세 분석 <ArrowRight size={14} />
                        </Link>
                      }
                    >
                      <DataTable
                        model={model!}
                        params={params}
                        patch={patch}
                        onRow={(row) => setBranchDetail(String(row.id))}
                      />
                    </Panel>
                    <BranchMix data={data} />
                  </div>
                  <Brief data={data} />
                </>
              )}
              {screen === "performance" && (
                <>
                  <Kpis current={data.current} previous={data.previous} />
                  <div className="property-cards">
                    {data.branches.map((b, i) => (
                      <button
                        key={b.id}
                        onClick={() => patch({ branches: b.id, search: null })}
                        className="property-card"
                      >
                        <div className="property-card-top">
                          <span className="property-index">
                            0{data.config.findIndex((c) => c.id === b.id) + 1}
                          </span>
                          <MapPin size={16} />
                        </div>
                        <h3>
                          {b.name}
                          <ChevronRight size={17} />
                        </h3>
                        <p>{b.description}</p>
                        <div className="property-stats">
                          <span>
                            {b.rooms}
                            <small>객실</small>
                          </span>
                          <span>
                            {pct(b.occupancy)}
                            <small>점유율</small>
                          </span>
                        </div>
                        <div className="thin-progress">
                          <i
                            style={{
                              width: `${(b.occupancy ?? 0) * 100}%`,
                              background: COLORS[i],
                            }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                  <Panel
                    title="지점 성과 비교"
                    subtitle="지점명을 누르면 상세 지표를 확인할 수 있습니다."
                  >
                    <DataTable
                      model={model!}
                      params={params}
                      patch={patch}
                      onRow={(row) => setBranchDetail(String(row.id))}
                    />
                  </Panel>
                  <div className="section-grid">
                    <RoomTypeChart data={data} />
                    <FutureChart data={data} />
                  </div>
                  <Brief data={data} />
                </>
              )}
              {screen === "operations" && (
                <Operations
                  data={data}
                  params={params}
                  patch={patch}
                  onRoom={setRoom}
                  model={model!}
                />
              )}
              {screen === "profitability" && (
                <>
                  <div className="kpi-grid four">
                    <Metric
                      label="총매출"
                      value={compact(data.current.revenue)}
                      unit="원"
                      note="객실 + 부대매출"
                    />
                    <Metric
                      label="공헌이익"
                      value={compact(data.current.profit)}
                      unit="원"
                      note="고정비 차감 전"
                      accent
                    />
                    <Metric
                      label="공헌이익률"
                      value={pct(data.current.margin)}
                      note="총매출 대비"
                    />
                    <Metric
                      label="채널 수수료"
                      value={compact(data.current.commission)}
                      unit="원"
                      note="결제 수수료 별도"
                    />
                  </div>
                  <div className="section-grid">
                    <ProfitBridge metrics={data.current} />
                    <ChannelChart
                      data={data}
                      channel={params.get("channel") ?? "all"}
                    />
                  </div>
                  <Panel
                    title="예약 채널별 성과"
                    subtitle="총매출 구성비 · 수수료는 한 번만 차감합니다."
                    action={
                      <select
                        aria-label="예약 채널"
                        value={params.get("channel") ?? "all"}
                        onChange={(e) => patch({ channel: e.target.value })}
                      >
                        <option value="all">전체 채널</option>
                        {data.channels.map((c) => (
                          <option key={c.channel}>{c.channel}</option>
                        ))}
                      </select>
                    }
                  >
                    <DataTable model={model!} params={params} patch={patch} />
                    <p className="panel-footnote">
                      채널 필터는 위 채널 차트와 이 표·CSV에 적용됩니다. 전사
                      KPI와 공헌이익 구조는 전체 채널 기준입니다.
                    </p>
                  </Panel>
                  <Brief data={data} />
                </>
              )}
              {screen === "data-health" && (
                <Health
                  data={data}
                  params={params}
                  patch={patch}
                  model={model!}
                  onRefresh={() => setRefresh((n) => n + 1)}
                />
              )}
            </div>
          )}
          <footer className="page-footer">
            <span>
              UNRHYME STAY <i>Hospitality Intelligence</i>
            </span>
            <span>가상 지점 · 합성 데이터 · 읽기 전용</span>
          </footer>
        </main>
      </div>
      {help && (
        <Modal
          title="데이터로 만나는 네 개의 공간"
          onClose={() => setHelp(false)}
        >
          <span className="modal-eyebrow">WELCOME TO UNRHYME STAY</span>
          <p className="modal-intro">
            서울 4개 가상 지점, 150개 객실을 운영하는 숙박업 데모입니다. 모든
            숫자와 예약은 합성데이터입니다.
          </p>
          <ol className="guide-steps">
            <li>
              <strong>성과를 읽어보세요.</strong>
              <p>기간과 지점을 선택해 매출·점유율·객실단가를 비교합니다.</p>
            </li>
            <li>
              <strong>오늘의 공간을 살펴보세요.</strong>
              <p>
                객실 상태판에서 객실을 선택하면 투숙·청소·예약 정보를 볼 수
                있습니다. 운영일은 항상 한국의 오늘입니다.
              </p>
            </li>
            <li>
              <strong>다른 상황을 경험해보세요.</strong>
              <p>
                정상 운영·성수기·OTA 의존도 시나리오를 전환하고 수익 구조의
                차이를 확인합니다.
              </p>
            </li>
          </ol>
          <div className="modal-note">
            <Clock3 size={18} />
            <p>
              매시간 정각 기준으로 합성데이터를 만들고 화면은 60초마다 새
              데이터를 확인합니다. 마지막 갱신 시각은 데이터 상태에서 볼 수
              있습니다.
            </p>
          </div>
        </Modal>
      )}
      {room && (
        <Modal
          title={`${data?.config.find((b) => b.id === room.branchId)?.name} · ${room.number}호`}
          onClose={() => setRoom(null)}
        >
          <div className="room-modal-hero">
            <BedDouble size={40} strokeWidth={1} />
            <span>
              {ROOM_TYPES[room.type]}
              <small>조회 전용 객실 정보</small>
            </span>
            <StatusBadge value={room.status} />
          </div>
          <dl className="detail-list">
            <div>
              <dt>운영 상태</dt>
              <dd>{STATUS[room.status]}</dd>
            </div>
            <div>
              <dt>청소 상태</dt>
              <dd>{STATUS[room.cleaning]}</dd>
            </div>
            <div>
              <dt>현재 투숙 예약번호</dt>
              <dd>{room.reservationId ?? "현재 투숙 없음"}</dd>
            </div>
            <div>
              <dt>입실일 / 퇴실일</dt>
              <dd>
                {room.checkIn ?? "—"} / {room.checkOut ?? "—"}
              </dd>
            </div>
            <div>
              <dt>예약 채널</dt>
              <dd>{room.channel ?? "—"}</dd>
            </div>
          </dl>
          <p className="panel-footnote">
            객실 정보는 {time(data!.meta.asOf)} KST 기준입니다. 실제 고객 정보와
            연결되지 않습니다.
          </p>
        </Modal>
      )}
      {selectedBranch && (
        <Modal
          title={`${selectedBranch.name} 지점 상세`}
          onClose={() => setBranchDetail(null)}
        >
          <p className="modal-intro">
            {selectedBranch.description} · {selectedBranch.rooms}객실
          </p>
          <dl className="detail-list">
            {[
              ["총매출", `₩${won(selectedBranch.revenue)}`],
              [
                "판매 / 공급 객실박",
                `${won(selectedBranch.sold)} / ${won(selectedBranch.available)}`,
              ],
              ["객실점유율", pct(selectedBranch.occupancy)],
              ["ADR", `₩${won(selectedBranch.adr)}`],
              ["RevPAR", `₩${won(selectedBranch.revpar)}`],
              ["공헌이익", `₩${won(selectedBranch.profit)}`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <button
            className="button primary"
            onClick={() => {
              patch({ branches: selectedBranch.id, search: null });
              setBranchDetail(null);
            }}
          >
            이 지점으로 분석 범위 변경 <ArrowRight size={15} />
          </button>
        </Modal>
      )}
    </div>
  );
}

function FilterBar({
  filters,
  data,
  patch,
}: {
  filters: Filters;
  data: DashboardData | null;
  patch: Patch;
}) {
  const [from, setFrom] = useState(filters.from),
    [to, setTo] = useState(filters.to);
  const dateDetails = useRef<HTMLDetailsElement>(null);
  const today = kstDate(),
    isOps = filters.screen === "operations";
  const days =
    Math.round((Date.parse(filters.to) - Date.parse(filters.from)) / 86400000) +
    1;
  return (
    <div className="filter-bar">
      <div className="filter-left">
        {isOps ? (
          <span className="today-chip">
            <CalendarDays size={15} /> {today.replaceAll("-", ".")} <b>오늘</b>
          </span>
        ) : (
          <>
            <div className="period-buttons" aria-label="조회 기간">
              {[7, 30, 90, 180].map((d) => (
                <button
                  key={d}
                  className={days === d ? "selected" : ""}
                  onClick={() => {
                    const end = shiftDate(today, -1);
                    patch({ from: shiftDate(end, 1 - d), to: end });
                  }}
                >
                  {d}일
                </button>
              ))}
            </div>
            <details className="filter-details" ref={dateDetails}>
              <summary>
                <CalendarDays size={15} />
                <span>
                  {filters.from.replaceAll("-", ".")} —{" "}
                  {filters.to.replaceAll("-", ".")}
                </span>
                <ChevronDown size={13} />
              </summary>
              <form
                className="filter-popover date-popover"
                onSubmit={(e) => {
                  e.preventDefault();
                  patch({ from, to });
                  dateDetails.current?.removeAttribute("open");
                }}
              >
                <label>
                  시작일
                  <input
                    aria-label="시작일"
                    type="date"
                    required
                    min={shiftDate(today, -365)}
                    max={to}
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  종료일
                  <input
                    aria-label="종료일"
                    type="date"
                    required
                    min={from}
                    max={shiftDate(today, -1)}
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
                <button className="button primary" type="submit">
                  기간 적용
                </button>
              </form>
            </details>
          </>
        )}
        <details className="filter-details branch-filter">
          <summary>
            <Hotel size={15} />
            {filters.branches.length === 4
              ? "전사 · 모든 지점"
              : `${data?.config.find((b) => b.id === filters.branches[0])?.name ?? "선택 지점"}${filters.branches.length > 1 ? ` 외 ${filters.branches.length - 1}곳` : ""}`}
            <ChevronDown size={13} />
          </summary>
          <div className="filter-popover">
            <strong>지점 선택</strong>
            {(
              data?.config ??
              BRANCH_IDS.map((id, i) => ({
                id,
                name: ["명동", "홍대", "동대문 DDP", "경복궁/북촌"][i],
                rooms: [45, 40, 35, 30][i],
              }))
            ).map((b) => (
              <label key={b.id}>
                <input
                  key={`${b.id}:${filters.branches.includes(b.id)}`}
                  type="checkbox"
                  defaultChecked={filters.branches.includes(b.id)}
                  disabled={
                    filters.branches.length === 1 &&
                    filters.branches[0] === b.id
                  }
                  onChange={() =>
                    patch({
                      branches: (filters.branches.includes(b.id)
                        ? filters.branches.filter((id) => id !== b.id)
                        : [...filters.branches, b.id]
                      ).join(","),
                    })
                  }
                />
                <span>{b.name}</span>
                <small>{b.rooms}실</small>
              </label>
            ))}
            <button
              className="text-button"
              onClick={() => patch({ branches: BRANCH_IDS.join(",") })}
            >
              전 지점 선택
            </button>
          </div>
        </details>
      </div>
      <label className="scenario-filter">
        <Activity size={14} />
        <span className="sr-only">데모 시나리오</span>
        <select
          aria-label="데모 시나리오"
          value={filters.scenario}
          onChange={(e) => patch({ scenario: e.target.value })}
        >
          {Object.entries(SCENARIOS).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function Metric({
  label,
  value,
  unit,
  note,
  accent = false,
  comparison,
  definition,
}: {
  label: string;
  value: string;
  unit?: string;
  note?: string;
  accent?: boolean;
  comparison?: number | null;
  definition?: string;
}) {
  return (
    <article className={`metric ${accent ? "accent" : ""}`}>
      <div className="metric-label">
        {label}
        <details className="metric-definition">
          <summary aria-label={`${label} 정의`}>
            <CircleHelp size={13} />
          </summary>
          <p>{definition ?? note ?? label}</p>
        </details>
      </div>
      <div className="metric-value">
        {unit && <span className="currency">₩</span>}
        <strong>{value}</strong>
        {unit && <small>{unit}</small>}
      </div>
      <div className="metric-note">
        {comparison !== undefined && comparison !== null ? (
          <>
            <span className={comparison >= 0 ? "positive" : "negative"}>
              {comparison >= 0 ? (
                <ArrowUpRight size={13} />
              ) : (
                <ArrowDownRight size={13} />
              )}{" "}
              {Math.abs(comparison).toFixed(1)}
              {label === "객실점유율" ? "%p" : "%"}
            </span>
            <span>직전 기간 대비</span>
          </>
        ) : (
          <span>{note ?? "전기 비교 불가"}</span>
        )}
      </div>
    </article>
  );
}
function Kpis({
  current: m,
  previous: p,
}: {
  current: Metrics;
  previous: Metrics | null;
}) {
  const change = (key: keyof Metrics) =>
    !p || p[key] === null || p[key] === 0 || m[key] === null
      ? null
      : ((m[key]! - p[key]!) / Math.abs(p[key]!)) * 100;
  return (
    <div className="kpi-grid">
      <Metric
        label="총매출"
        value={compact(m.revenue)}
        unit="원"
        comparison={change("revenue")}
        definition="숙박일 기준 객실매출 + 조식·기타 부대매출. 부가세 제외."
      />
      <Metric
        label="객실점유율"
        value={pct(m.occupancy)}
        accent
        comparison={
          m.occupancy === null || !p || p.occupancy === null
            ? null
            : (m.occupancy - p.occupancy) * 100
        }
        definition="판매 객실박 ÷ 판매 가능 객실박. 정비 중지 객실은 공급에서 제외합니다."
      />
      <Metric
        label="ADR"
        value={compact(m.adr)}
        unit="원"
        comparison={change("adr")}
        definition="객실매출 ÷ 판매 객실박. OTA 수수료 차감 전 객실단가입니다."
      />
      <Metric
        label="RevPAR"
        value={compact(m.revpar)}
        unit="원"
        comparison={change("revpar")}
        definition="객실매출 ÷ 판매 가능 객실박. 부대매출은 포함하지 않습니다."
      />
      <Metric
        label="공헌이익"
        value={compact(m.profit)}
        unit="원"
        comparison={change("profit")}
        definition="총매출에서 채널·결제 수수료, 운영 변동비, 광고비를 차감. 고정비 차감 전입니다."
      />
      <Metric
        label="매출 목표 달성률"
        value={pct(m.achievement)}
        note={`목표 ₩${compact(m.target)}`}
        definition="총매출 ÷ 선택 기간의 합성 일별 매출 목표 합계."
      />
    </div>
  );
}

function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function ChartTable({ model }: { model: TableModel }) {
  return (
    <details className="chart-data">
      <summary>
        차트 원자료 표 보기 <ChevronDown size={12} />
      </summary>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {model.columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {model.rows.map((r, i) => (
              <tr key={i}>
                {model.columns.map((c) => (
                  <td key={c.key}>{displayCell(r[c.key], c.kind)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
function TrendChart({ daily }: { daily: DashboardData["daily"] }) {
  const [weekly, setWeekly] = useState(false);
  const grouped = weekly
    ? daily.reduce<DashboardData["daily"]>((rows, d, i) => {
        if (i % 7 === 0) rows.push({ ...d });
        else {
          rows[rows.length - 1].revenue += d.revenue;
          rows[rows.length - 1].profit += d.profit;
        }
        return rows;
      }, [])
    : daily;
  const model: TableModel = {
    columns: [
      { key: "date", label: "숙박일" },
      { key: "revenue", label: "총매출", kind: "money" },
      { key: "profit", label: "공헌이익", kind: "money" },
    ],
    rows: grouped.map((d) => ({ ...d })),
  };
  return (
    <Panel
      title="매출과 공헌이익의 흐름"
      subtitle="성장의 크기와 수익의 방향을 함께 확인하세요."
      action={
        <div className="segmented">
          <button
            className={!weekly ? "selected" : ""}
            onClick={() => setWeekly(false)}
          >
            일별
          </button>
          <button
            className={weekly ? "selected" : ""}
            onClick={() => setWeekly(true)}
          >
            7일 묶음
          </button>
        </div>
      }
    >
      <div className="chart-legend">
        <span>
          <i style={{ background: COLORS[0] }} />
          총매출
        </span>
        <span>
          <i style={{ background: COLORS[1] }} />
          공헌이익
        </span>
        <small>단위: 백만원</small>
      </div>
      <div className="chart-height">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={grouped}
            margin={{ left: -18, right: 8, top: 12, bottom: 0 }}
          >
            <defs>
              <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLORS[0]} stopOpacity={0.13} />
                <stop offset="100%" stopColor={COLORS[0]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              stroke="#eeeae6"
              strokeDasharray="3 4"
            />
            <XAxis
              dataKey="date"
              tickFormatter={(d) => String(d).slice(5).replace("-", ".")}
              axisLine={false}
              tickLine={false}
              minTickGap={28}
              tick={{ fontSize: 10, fill: "#90918a" }}
              dy={8}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickFormatter={(n) => `${Number(n) / 1000000}`}
              tick={{ fontSize: 10, fill: "#90918a" }}
            />
            <Tooltip
              formatter={(v, n) => [
                `₩${won(Number(v))}`,
                n === "revenue" ? "총매출" : "공헌이익",
              ]}
              contentStyle={{
                border: "1px solid #e6e2dc",
                borderRadius: 8,
                fontSize: 12,
              }}
              labelFormatter={(l) => `숙박일 ${l}`}
            />
            <Area
              isAnimationActive={false}
              type="monotone"
              dataKey="revenue"
              stroke={COLORS[0]}
              fill="url(#revenueGradient)"
              strokeWidth={2.5}
            />
            <Line
              isAnimationActive={false}
              type="monotone"
              dataKey="profit"
              stroke={COLORS[1]}
              strokeWidth={2}
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ChartTable model={model} />
    </Panel>
  );
}
function Goals({ metrics: m }: { metrics: Metrics }) {
  return (
    <Panel
      title="목표까지의 거리"
      subtitle="선택한 기간의 매출 목표 달성 현황"
      className="goals-panel"
    >
      <div className="goal-main">
        <span>매출 목표 달성</span>
        <strong>{pct(m.achievement)}</strong>
        <div className="progress">
          <i
            style={{ width: `${Math.min((m.achievement ?? 0) * 100, 100)}%` }}
          />
        </div>
        <div className="goal-values">
          <span>
            실적 <b>₩{compact(m.revenue)}</b>
          </span>
          <span>
            목표 <b>₩{compact(m.target)}</b>
          </span>
        </div>
      </div>
      <div className="goal-bottom">
        <span>
          {m.achievement !== null && m.achievement >= 1 ? (
            <CheckCircle2 size={16} />
          ) : (
            <TrendingUp size={16} />
          )}
        </span>
        <p>
          {m.achievement !== null && m.achievement >= 1
            ? "목표를 넘어 성장하고 있습니다."
            : `목표까지 ₩${compact(Math.max(0, m.target - m.revenue))} 남았습니다.`}
          <small>지점별 성과에서 다음 기회를 확인하세요.</small>
        </p>
      </div>
    </Panel>
  );
}
function BranchMix({ data }: { data: DashboardData }) {
  return (
    <Panel title="공간별 매출 구성" subtitle="선택 지점의 총매출 기준">
      <div className="donut-wrap">
        <ResponsiveContainer width="100%" height={160}>
          <PieChart>
            <Pie
              isAnimationActive={false}
              data={data.branches}
              dataKey="revenue"
              nameKey="name"
              innerRadius={49}
              outerRadius={69}
              paddingAngle={3}
              stroke="none"
            >
              {data.branches.map((b, i) => (
                <Cell key={b.id} fill={COLORS[i]} />
              ))}
            </Pie>
            <Tooltip formatter={(v) => `₩${won(Number(v))}`} />
          </PieChart>
        </ResponsiveContainer>
        <div className="donut-center">
          <strong>{data.branches.length}</strong>
          <small>PROPERTIES</small>
        </div>
      </div>
      <div className="mix-list">
        {data.branches.map((b, i) => (
          <div key={b.id}>
            <span>
              <i style={{ background: COLORS[i] }} />
              {b.name}
            </span>
            <strong>
              {pct(
                data.current.revenue ? b.revenue / data.current.revenue : null,
              )}
            </strong>
          </div>
        ))}
      </div>
    </Panel>
  );
}
function RoomTypeChart({ data }: { data: DashboardData }) {
  return (
    <Panel title="객실 유형별 생산성" subtitle="유형별 RevPAR · 수수료 차감 전">
      <div className="chart-height short">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data.roomTypes.map((t) => ({
              ...t,
              label: ROOM_TYPES[t.type],
            }))}
            margin={{ left: -8, right: 8 }}
          >
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 4"
              stroke="#eeeae6"
            />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11 }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${Number(v) / 10000}만`}
              tick={{ fontSize: 10 }}
            />
            <Tooltip formatter={(v) => `₩${won(Number(v))}`} />
            <Bar
              isAnimationActive={false}
              dataKey="revpar"
              name="RevPAR"
              fill={COLORS[0]}
              radius={[4, 4, 0, 0]}
              maxBarSize={45}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ChartTable
        model={{
          columns: [
            { key: "label", label: "유형" },
            { key: "revpar", label: "RevPAR", kind: "money" },
            { key: "occupancy", label: "점유율", kind: "percent" },
            { key: "revenue", label: "총매출", kind: "money" },
          ],
          rows: data.roomTypes.map((t) => ({
            ...t,
            label: ROOM_TYPES[t.type],
          })),
        }}
      />
    </Panel>
  );
}
function FutureChart({ data }: { data: DashboardData }) {
  return (
    <Panel
      title="앞으로 30일, 예약의 온도"
      subtitle="확정 예약 확보율 · 미래 예약이며 실적 매출에 포함하지 않습니다."
    >
      <div className="chart-height short">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.future} margin={{ left: -18, right: 10 }}>
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 4"
              stroke="#eeeae6"
            />
            <XAxis
              dataKey="date"
              tickFormatter={(v) => String(v).slice(5)}
              tick={{ fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              minTickGap={32}
            />
            <YAxis
              tickFormatter={(v) => `${Number(v) * 100}%`}
              tick={{ fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              domain={[0, 1]}
            />
            <Tooltip formatter={(v) => pct(Number(v))} />
            <Area
              isAnimationActive={false}
              dataKey="occupancy"
              name="예약 확보율"
              fill="#779286"
              fillOpacity={0.12}
              stroke="#779286"
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ChartTable
        model={{
          columns: [
            { key: "date", label: "숙박일" },
            { key: "booked", label: "예약 객실박", kind: "number" },
            { key: "available", label: "공급 객실박", kind: "number" },
            { key: "amount", label: "예약금액", kind: "money" },
            { key: "occupancy", label: "예약 확보율", kind: "percent" },
          ],
          rows: data.future.map((f) => ({ ...f })),
        }}
      />
    </Panel>
  );
}
function ProfitBridge({ metrics: m }: { metrics: Metrics }) {
  const parts = [
    { label: "총매출", amount: m.revenue, color: COLORS[0] },
    { label: "채널 수수료", amount: -m.commission, color: "#bdb2a6" },
    { label: "결제 수수료", amount: -m.payment, color: "#bdb2a6" },
    { label: "운영 변동비", amount: -m.variable, color: "#bdb2a6" },
    { label: "광고비", amount: -m.ads, color: "#bdb2a6" },
    { label: "공헌이익", amount: m.profit, color: COLORS[1] },
  ];
  return (
    <Panel
      title="매출에서 공헌이익까지"
      subtitle="고정비 차감 전 · 선택 지점의 비용을 모두 포함"
    >
      <div className="bridge">
        {parts.map((p, i) => (
          <div
            key={p.label}
            className={i === parts.length - 1 ? "bridge-total" : ""}
          >
            <span>{p.label}</span>
            <div>
              <i
                style={{
                  width: `${Math.max((Math.abs(p.amount) / Math.max(m.revenue, 1)) * 100, 2)}%`,
                  background: p.color,
                }}
              />
            </div>
            <strong>
              {p.amount < 0 ? "−" : ""}₩{compact(Math.abs(p.amount))}
            </strong>
          </div>
        ))}
      </div>
      <ChartTable
        model={{
          columns: [
            { key: "label", label: "항목" },
            { key: "amount", label: "금액", kind: "money" },
          ],
          rows: parts.map((p) => ({ label: p.label, amount: p.amount })),
        }}
      />
    </Panel>
  );
}
function ChannelChart({
  data,
  channel,
}: {
  data: DashboardData;
  channel: string;
}) {
  const rows = data.channels.filter(
    (c) => channel === "all" || c.channel === channel,
  );
  return (
    <Panel
      title="예약이 시작되는 곳"
      subtitle="채널별 총매출 · 모든 채널 수치는 합성값"
    >
      <div className="channel-bars">
        {rows.map((c) => (
          <div key={c.channel}>
            <div>
              <span>
                <i
                  style={{ background: COLORS[data.channels.indexOf(c) % 5] }}
                />
                {c.channel}
              </span>
              <strong>₩{compact(c.revenue)}</strong>
            </div>
            <div className="channel-track">
              <i
                style={{
                  width: `${(c.share ?? 0) * 100}%`,
                  background: COLORS[data.channels.indexOf(c) % 5],
                }}
              />
            </div>
            <small>
              {pct(c.share)} · {won(c.nights)} 객실박
            </small>
          </div>
        ))}
      </div>
      <ChartTable
        model={{
          columns: [
            { key: "channel", label: "채널" },
            { key: "revenue", label: "총매출", kind: "money" },
            { key: "share", label: "구성비", kind: "percent" },
          ],
          rows: rows.map((c) => ({ ...c })),
        }}
      />
    </Panel>
  );
}

function DataTable({
  model,
  params,
  patch,
  onRow,
}: {
  model: TableModel;
  params: URLSearchParams;
  patch: Patch;
  onRow?: (row: Record<string, string | number | null>) => void;
}) {
  const rows = visibleRows(model, params),
    sort = params.get("sort") ?? model.columns[0].key;
  return (
    <>
      <div className="table-toolbar">
        <div className="table-search">
          <Search size={14} />
          <input
            aria-label="표 검색"
            placeholder="표에서 검색"
            value={params.get("search") ?? ""}
            onChange={(e) => patch({ search: e.target.value || null })}
          />
          {params.get("search") && (
            <button
              className="icon-button"
              aria-label="검색 초기화"
              onClick={() => patch({ search: null })}
            >
              <X size={13} />
            </button>
          )}
        </div>
        <span>{rows.length}개 항목</span>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {model.columns.map((c, i) => (
                <th
                  key={c.key}
                  className={i === 0 ? "" : "numeric"}
                  aria-sort={
                    sort === c.key
                      ? params.get("desc") === "true"
                        ? "descending"
                        : "ascending"
                      : "none"
                  }
                >
                  <button
                    onClick={() =>
                      patch({
                        sort: c.key,
                        desc: String(
                          sort === c.key ? params.get("desc") !== "true" : true,
                        ),
                      })
                    }
                  >
                    {c.label}
                    <ArrowUpDown size={10} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={String(row.id ?? row.reservationId ?? row.channel ?? i)}>
                {model.columns.map((c, j) => (
                  <td key={c.key} className={j === 0 ? "" : "numeric"}>
                    {j === 0 && onRow ? (
                      <button
                        className="table-row-button"
                        onClick={() => onRow(row)}
                      >
                        {displayCell(row[c.key], c.kind)}
                        <ChevronRight size={12} />
                      </button>
                    ) : c.kind === "status" ? (
                      <StatusBadge value={String(row[c.key])} />
                    ) : (
                      displayCell(row[c.key], c.kind)
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <div className="empty-table">
            <Search size={23} />
            <p>조건에 맞는 항목이 없습니다.</p>
            <button
              className="text-button"
              onClick={() =>
                patch({ search: null, status: null, channel: null })
              }
            >
              검색과 필터 초기화
            </button>
          </div>
        )}
      </div>
    </>
  );
}
function StatusBadge({ value }: { value: string }) {
  return (
    <span className={`status-badge status-${value}`}>
      {{ success: "완료", failed: "실패", ...STATUS }[value] ?? value}
    </span>
  );
}
function Brief({ data }: { data: DashboardData }) {
  const direct = data.channels.find((c) => c.channel === "직접예약");
  const top = [...data.branches].sort(
    (a, b) => (b.revpar ?? 0) - (a.revpar ?? 0),
  )[0];
  const p = data.previous,
    m = data.current;
  const change = p && p.revenue ? (m.revenue / p.revenue - 1) * 100 : null;
  return (
    <section className="brief">
      <div className="brief-icon">
        <Sparkles size={20} strokeWidth={1.5} />
      </div>
      <div className="brief-content">
        <div className="brief-heading">
          <h2>숫자에서, 다음 의사결정으로.</h2>
          <span>규칙 기반 브리프</span>
        </div>
        <p>
          {change === null
            ? "선택 기간의 성과를 확인해보세요."
            : `총매출은 직전 기간보다 ${Math.abs(change).toFixed(1)}% ${change >= 0 ? "증가" : "감소"}했습니다.`}{" "}
          {top &&
            `${top.name}의 RevPAR가 ₩${won(top.revpar)}로 선택 지점 중 가장 높습니다.`}
        </p>
        <div className="brief-insights">
          <span>
            <Check size={13} />
            직접예약 매출 비중 <b>{pct(direct?.share ?? null)}</b>
          </span>
          <span>
            <Check size={13} />
            공헌이익률 <b>{pct(m.margin)}</b>
          </span>
          <span>
            <Check size={13} />
            객실점유율 <b>{pct(m.occupancy)}</b>
          </span>
        </div>
        <small>
          확인할 일:{" "}
          {(direct?.share ?? 1) < 0.2
            ? "OTA 의존도가 높습니다. 직접예약 전환과 채널별 수수료를 점검하세요."
            : (m.achievement ?? 1) < 1
              ? "목표 미달 지점의 객실단가와 예약 확보율을 함께 확인하세요."
              : "다가오는 30일의 예약 확보율과 판매 가능 객실을 점검하세요."}{" "}
          수치의 변화는 인과관계를 의미하지 않습니다.
        </small>
      </div>
    </section>
  );
}
function Operations({
  data,
  params,
  patch,
  onRoom,
  model,
}: {
  data: DashboardData;
  params: URLSearchParams;
  patch: Patch;
  onRoom: (r: Room) => void;
  model: TableModel;
}) {
  const rooms = data.operations.rooms,
    arrivals = data.operations.arrivals,
    departures = data.operations.departures;
  const filter = params.get("status") ?? "all",
    view = params.get("view") ?? "rooms";
  const names = Object.fromEntries(data.config.map((b) => [b.id, b.name]));
  const search = (params.get("search") ?? "").toLowerCase();
  const filteredRooms = rooms.filter(
    (r) =>
      (filter === "all" || r.status === filter || r.cleaning === filter) &&
      (!search ||
        [
          names[r.branchId],
          r.number,
          ROOM_TYPES[r.type],
          STATUS[r.status],
          STATUS[r.cleaning],
          r.reservationId,
        ].some((v) => v?.toLowerCase().includes(search))),
  );
  return (
    <>
      <div className="kpi-grid five">
        <Metric
          label="선택 지점 객실"
          value={won(rooms.length)}
          note={`전체 ${data.quality.totalRooms}객실 중`}
        />
        <Metric
          label="현재 투숙"
          value={won(rooms.filter((r) => r.status === "occupied").length)}
          note="기준 시각 실제 입실 완료"
          accent
        />
        <Metric
          label="오늘 체크인"
          value={won(arrivals.length)}
          note={`${arrivals.filter((a) => a.status === "completed").length}건 완료 · 노쇼 ${arrivals.filter((a) => a.status === "no_show").length}건`}
        />
        <Metric
          label="오늘 체크아웃"
          value={won(departures.length)}
          note={`${departures.filter((a) => a.status === "completed").length}건 완료`}
        />
        <Metric
          label="청소 · 정비 대기"
          value={won(rooms.filter((r) => r.cleaning !== "clean").length)}
          note="청소 대기·진행·정비 포함"
        />
      </div>
      <Panel
        title="객실 상태판"
        subtitle={`${data.operations.date} · ${time(data.meta.asOf)} KST 기준 · 객실을 선택하면 상세 정보를 확인합니다.`}
        action={
          <span className="readonly-label">
            <ShieldCheck size={12} />
            조회 전용
          </span>
        }
      >
        <div className="room-filters">
          {[
            ["all", "전체"],
            ["occupied", "투숙 중"],
            ["vacant", "공실"],
            ["dirty", "청소 대기"],
            ["cleaning", "청소 중"],
            ["maintenance", "정비 중"],
          ].map(([v, l]) => (
            <button
              key={v}
              className={filter === v ? "selected" : ""}
              onClick={() => patch({ status: v, view: "rooms" })}
            >
              <i className={`room-dot ${v}`} />
              {l}
              <span>
                {v === "all"
                  ? rooms.length
                  : rooms.filter((r) => r.status === v || r.cleaning === v)
                      .length}
              </span>
            </button>
          ))}
        </div>
        {data.config
          .filter((b) => rooms.some((r) => r.branchId === b.id))
          .map((b) => (
            <div key={b.id} className="room-group">
              <div className="room-group-title">
                <h3>{b.name}</h3>
                <span>{b.rooms}객실</span>
                <small>{b.description}</small>
              </div>
              <div className="room-grid">
                {filteredRooms
                  .filter((r) => r.branchId === b.id)
                  .map((r) => (
                    <button
                      key={r.id}
                      className={`room-tile ${r.status === "maintenance" ? "maintenance" : r.cleaning === "dirty" || r.cleaning === "cleaning" ? r.cleaning : r.status}`}
                      aria-label={`${b.name} ${r.number}호 ${STATUS[r.status]} ${STATUS[r.cleaning]}`}
                      onClick={() => onRoom(r)}
                    >
                      <span>{r.number}</span>
                      <BedDouble size={17} strokeWidth={1.4} />
                      <small>{ROOM_TYPES[r.type]}</small>
                      <i />
                    </button>
                  ))}
              </div>
              {!filteredRooms.some((r) => r.branchId === b.id) && (
                <p className="room-group-empty">조건에 맞는 객실이 없습니다.</p>
              )}
            </div>
          ))}
        <div className="room-key">
          <span>
            <i className="room-dot occupied" />
            투숙 중
          </span>
          <span>
            <i className="room-dot vacant" />
            공실 · 준비 완료
          </span>
          <span>
            <i className="room-dot dirty" />
            청소 대기
          </span>
          <span>
            <i className="room-dot cleaning" />
            청소 중
          </span>
          <span>
            <i className="room-dot maintenance" />
            정비 중
          </span>
        </div>
      </Panel>
      <Panel
        title="오늘의 객실과 입퇴실"
        subtitle="예정 시각은 합성 운영 스케줄이며, 한국의 오늘을 기준으로 표시합니다."
        action={
          <div className="segmented">
            <button
              className={view === "rooms" ? "selected" : ""}
              onClick={() =>
                patch({ view: "rooms", search: null, status: null, sort: null })
              }
            >
              객실
            </button>
            <button
              className={view === "arrivals" ? "selected" : ""}
              onClick={() =>
                patch({
                  view: "arrivals",
                  search: null,
                  status: null,
                  sort: null,
                })
              }
            >
              체크인
            </button>
            <button
              className={view === "departures" ? "selected" : ""}
              onClick={() =>
                patch({
                  view: "departures",
                  search: null,
                  status: null,
                  sort: null,
                })
              }
            >
              체크아웃
            </button>
          </div>
        }
      >
        <DataTable
          model={model}
          params={params}
          patch={patch}
          onRow={
            view === "rooms"
              ? (row) => {
                  const r = rooms.find((r) => r.id === row.id);
                  if (r) onRoom(r);
                }
              : undefined
          }
        />
      </Panel>
    </>
  );
}

const DICTIONARY = [
  ["총매출", "객실매출 + 조식·기타 부대매출. 숙박일 기준, 부가세 제외입니다."],
  [
    "객실점유율",
    "판매 객실박 ÷ 판매 가능 객실박. 판매 중지 정비 객실박은 공급에서 제외합니다.",
  ],
  [
    "ADR",
    "수수료 차감 전 객실매출 ÷ 판매 객실박. 객실당 평균 판매 단가입니다.",
  ],
  ["RevPAR", "객실매출 ÷ 판매 가능 객실박. 부대매출은 포함하지 않습니다."],
  [
    "공헌이익",
    "총매출 − 채널·결제 수수료 − 운영 변동비 − 광고비. 고정비 차감 전이며 영업이익과 구분합니다.",
  ],
  [
    "매출 목표 달성률",
    "선택 기간 총매출 ÷ 합성 일별 목표 합계. 목표는 실제 사업 계획이 아닙니다.",
  ],
  [
    "예약 확보율",
    "기준 시각까지 확정된 미래 예약 객실박 ÷ 미래 판매 가능 객실박. 확정 실적과 구분합니다.",
  ],
  [
    "전기 비교",
    "동일한 일수의 직전 기간과 비교합니다. 보유 데이터 범위를 벗어나면 계산하지 않습니다. 점유율은 %p로 비교합니다.",
  ],
];
function Health({
  data,
  params,
  patch,
  model,
  onRefresh,
}: {
  data: DashboardData;
  params: URLSearchParams;
  patch: Patch;
  model: TableModel;
  onRefresh: () => void;
}) {
  const q = data.quality;
  return (
    <>
      <div className={`health-banner ${data.meta.stale ? "delayed" : ""}`}>
        <span className="health-icon">
          <ShieldCheck size={27} strokeWidth={1.5} />
        </span>
        <div>
          <h2>
            {data.meta.stale
              ? "갱신이 지연되고 있습니다."
              : "데이터가 건강하게 연결되어 있습니다."}
          </h2>
          <p>
            {data.meta.source === "local"
              ? "개발용 내장 PostgreSQL · 서버 프로세스가 실행 중일 때 매시간 갱신"
              : "Supabase 연결 · 아래 생성 이력에서 선택한 시나리오의 갱신 시각과 결과를 확인하세요."}
          </p>
        </div>
        <button className="button" onClick={onRefresh}>
          <RefreshCw size={14} />
          상태 재조회
        </button>
      </div>
      <div className="health-cards">
        {[
          ["최근 성공 기준", stamp(data.meta.asOf), "Asia/Seoul"],
          [
            "다음 생성 예정",
            stamp(data.meta.nextRun),
            data.meta.source === "local"
              ? "로컬 서버 타이머"
              : "매시간 정각 기준",
          ],
          ["물리 객실 수", `${q.totalRooms}실`, "4개 지점 · 고정 재고"],
          ["원장 레코드", won(q.totalNights), "선택 시나리오 · 456일"],
        ].map(([l, v, n]) => (
          <div className="health-card" key={l}>
            <span>{l}</span>
            <strong>{v}</strong>
            <small>{n}</small>
          </div>
        ))}
      </div>
      <div className="section-grid">
        <Panel title="품질 점검" subtitle="원천 데이터의 구조와 재고 정합성">
          <div className="quality-list">
            {[
              [
                "객실 합계",
                q.totalRooms === 150 ? "150실 일치" : "불일치",
                q.totalRooms === 150,
              ],
              [
                "원장 완전성",
                q.totalNights === 68400 ? "68,400건 일치" : "불완전",
                q.totalNights === 68400,
              ],
              [
                "객실박 중복",
                `${q.duplicates}건 · 기본키 제약`,
                q.duplicates === 0,
              ],
              [
                "판매 중지 객실 예약",
                `${q.invalidInventory}건`,
                q.invalidInventory === 0,
              ],
              ["숙박일 오류", `${q.invalidStays}건`, q.invalidStays === 0],
            ].map(([l, v, ok]) => (
              <div key={String(l)}>
                <span>{l}</span>
                <strong className={ok ? "positive" : "negative"}>
                  {ok ? <CheckCircle2 size={14} /> : <Info size={14} />} {v}
                </strong>
              </div>
            ))}
          </div>
        </Panel>
        <Panel
          title="데모 데이터 계약"
          subtitle="보이는 모든 숫자는 가상의 운영을 바탕으로 합니다."
        >
          <div className="contract">
            <span className="tiny-label">
              UNRHYME-SYNTHETIC-v{data.meta.version}
            </span>
            <p>
              4개 지점 · 150객실 · 3개 시나리오
              <br />
              과거 365일 + 오늘 + 미래 90일
            </p>
            <div>
              <span>데이터 생성</span>
              <b>매시간 · 결정적 seed</b>
            </div>
            <div>
              <span>화면 확인</span>
              <b>60초마다</b>
            </div>
            <div>
              <span>금액 / 날짜</span>
              <b>KRW / Asia/Seoul</b>
            </div>
            <small>
              {data.meta.source === "local"
                ? "로컬 서버가 종료되면 자동 갱신이 중단됩니다."
                : "생성에 실패하면 마지막으로 성공한 데이터를 표시합니다. 기준 시각에서 90분이 지나면 지연 안내가 나타납니다."}
            </small>
          </div>
        </Panel>
      </div>
      <Panel
        title="최근 생성 이력"
        subtitle="선택 시나리오의 최근 12회 · 재조회는 새 데이터를 생성하지 않습니다."
      >
        <DataTable model={model} params={params} patch={patch} />
      </Panel>
      <Panel
        title="지표 사전"
        subtitle="같은 숫자를, 같은 의미로 읽기 위한 약속"
      >
        <div className="dictionary">
          {DICTIONARY.map(([t, d]) => (
            <details key={t}>
              <summary>
                {t}
                <ChevronDown size={15} />
              </summary>
              <p>{d}</p>
            </details>
          ))}
        </div>
      </Panel>
    </>
  );
}
function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-header">
        <h2>{title}</h2>
        <button className="icon-button" aria-label="닫기" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function LoadingSkeleton() {
  return (
    <div className="skeleton-wrap" role="status" aria-label="대시보드 로딩">
      <div className="kpi-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div className="skeleton skeleton-card" key={i} />
        ))}
      </div>
      <div className="section-grid overview-charts">
        <div className="skeleton skeleton-chart" />
        <div className="skeleton skeleton-chart" />
      </div>
      <p>
        150개 객실의 합성 운영 데이터를 준비하고 있습니다. 처음 연결할 때 잠시
        시간이 걸릴 수 있습니다.
      </p>
    </div>
  );
}
