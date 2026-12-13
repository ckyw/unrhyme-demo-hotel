import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { migrateLocal } from "../src/lib/database";
import type { DashboardData } from "../src/lib/types";

let db: PGlite;
const branches = ["myeongdong", "hongdae", "ddp", "bukchon"];
async function dashboard(
  ids = branches,
  scenario = "normal",
  from = "2026-11-13",
  to = "2026-12-12",
) {
  const r = await db.query<{ data: DashboardData }>(
    "select public.get_dashboard($1::date,$2::date,$3::text[],$4) data",
    [from, to, ids, scenario],
  );
  return r.rows[0].data;
}
beforeAll(async () => {
  db = new PGlite();
  // A new hosted database need not grant EXECUTE to PUBLIC by default.
  await db.exec(
    "alter default privileges revoke execute on functions from public",
  );
  await migrateLocal(db);
  await db.query("select private.refresh_demo('2026-12-13T09:00:00Z')");
});
afterAll(async () => {
  await db.close();
});

describe("PostgreSQL hospitality engine", () => {
  it("keeps 150 physical rooms, exact branch and type allocations, complete ledgers in every scenario", async () => {
    const r = await db.query<{
      branch_id: string;
      n: number;
      standard: number;
      twin: number;
      deluxe: number;
    }>(
      "select branch_id,count(*)::int n,count(*) filter(where room_type='standard')::int standard,count(*) filter(where room_type='twin')::int twin,count(*) filter(where room_type='deluxe')::int deluxe from public.rooms group by branch_id",
    );
    expect(r.rows.map((x) => x.n).sort((a, b) => a - b)).toEqual([
      30, 35, 40, 45,
    ]);
    for (const row of r.rows) {
      expect(row.standard).toBe(row.n * 0.4);
      expect(row.twin).toBe(row.n * 0.4);
      expect(row.deluxe).toBe(row.n * 0.2);
    }
    for (const s of ["normal", "peak", "ota"]) {
      const d = await dashboard(branches, s);
      expect(d.quality.passed).toBe(true);
      expect(d.quality.totalNights).toBe(68400);
      expect(d.operations.rooms).toHaveLength(150);
    }
  });
  it("weights company metrics and reconciles revenue, cost, branch, daily, type and channel totals", async () => {
    const d = await dashboard(),
      m = d.current;
    for (const rows of [d.branches, d.daily, d.roomTypes]) {
      expect(rows.reduce((s, r) => s + r.revenue, 0)).toBe(m.revenue);
      expect(rows.reduce((s, r) => s + r.sold, 0)).toBe(m.sold);
    }
    expect(d.channels.reduce((s, r) => s + r.revenue, 0)).toBe(m.revenue);
    expect(d.channels.reduce((s, r) => s + r.commission, 0)).toBe(m.commission);
    expect(m.profit).toBe(
      m.revenue - m.commission - m.payment - m.variable - m.ads,
    );
    expect(m.occupancy).toBeCloseTo(m.sold / m.available, 10);
    expect(m.adr).toBeCloseTo(m.roomRevenue / m.sold, 8);
    expect(m.revpar).toBeCloseTo(m.roomRevenue / m.available, 8);
    expect(m.revpar).toBeCloseTo(m.adr! * m.occupancy!, 8);
    const sub = await dashboard(["bukchon"]);
    expect(sub.operations.rooms).toHaveLength(30);
    expect(sub.current.revenue).toBe(
      d.branches.find((b) => b.id === "bukchon")!.revenue,
    );
  });
  it("has non-overlapping stays and excludes checkout, cancellations, no-shows and future bookings from realized revenue", async () => {
    const overlap = await db.query<{ n: number }>(
      `select count(*)::int n from public.reservations a join public.reservations b on a.scenario=b.scenario and a.room_id=b.room_id and a.id<b.id and a.check_in<b.check_out and b.check_in<a.check_out`,
    );
    expect(overlap.rows[0].n).toBe(0);
    const violations = await db.query<{ n: number }>(
      `select count(*)::int n from public.night_facts f left join public.reservations b on b.scenario=f.scenario and b.id=f.reservation_id where (f.sold=1 and (not f.available or b.id is null or f.stay_date<b.check_in or f.stay_date>=b.check_out or b.no_show or b.canceled_at is not null)) or (not f.closed and f.room_revenue<>0)`,
    );
    expect(violations.rows[0].n).toBe(0);
    const observed = await db.query<{ n: number }>(
      "select count(*)::int n from public.reservations where no_show or canceled_at is not null or check_out-check_in>1",
    );
    expect(observed.rows[0].n).toBeGreaterThan(100);
  });
  it("separates maintenance supply from housekeeping and matches occupied room details to active reservations", async () => {
    const d = await dashboard();
    expect(
      d.operations.rooms.every(
        (r) => r.reservationId === null || r.status === "occupied",
      ),
    ).toBe(true);
    const n = await db.query<{ n: number }>(
      "select count(*)::int n from public.room_nights where scenario='normal' and stay_date='2026-12-13' and available",
    );
    expect(n.rows[0].n).toBe(
      150 - d.operations.rooms.filter((r) => r.status === "maintenance").length,
    );
    expect(
      d.future.every((f) => f.booked <= f.available && f.booked >= 0),
    ).toBe(true);
  });
  it("isolates scenarios and models lower direct-booking share under OTA dependency", async () => {
    const [normal, ota, peak] = await Promise.all([
      dashboard(),
      dashboard(branches, "ota"),
      dashboard(branches, "peak"),
    ]);
    expect(
      ota.channels.find((c) => c.channel === "직접예약")!.share!,
    ).toBeLessThan(
      normal.channels.find((c) => c.channel === "직접예약")!.share!,
    );
    expect(peak.current.adr!).toBeGreaterThan(normal.current.adr!);
    expect(ota.current.commission / ota.current.revenue).toBeGreaterThan(
      normal.current.commission / normal.current.revenue,
    );
  });
  it("is idempotent, retains the prior snapshot on failure and catches up missed hours without reshuffling stays", async () => {
    const before = await dashboard();
    await db.query("select private.refresh_demo('2026-12-13T09:30:00Z')");
    expect((await dashboard()).meta.asOf).toBe(before.meta.asOf);
    await db.query("select private.refresh_demo('2026-12-13T10:00:00Z',true)");
    expect((await dashboard()).meta.asOf).toBe(before.meta.asOf);
    expect((await dashboard()).runs[0].status).toBe("failed");
    await db.query("select private.refresh_demo('2026-12-13T14:00:00Z')");
    const after = await dashboard();
    expect(new Date(after.meta.asOf).getUTCHours()).toBe(14);
    expect(after.current).toEqual(before.current);
    expect(after.quality.totalNights).toBe(68400);
    const r = await db.query<{ n: number }>(
      "select count(*)::int n from public.generation_runs where scenario='normal' and hour='2026-12-13T09:00:00Z'",
    );
    expect(r.rows[0].n).toBe(1);
  });
  it("extends the rolling window across Korean midnight and preserves historical dates", async () => {
    const before = await dashboard();
    await db.query("select private.refresh_demo('2026-12-13T15:00:00Z')");
    const after = await dashboard();
    expect(after.operations.date).toBe("2026-12-14");
    expect(after.current).toEqual(before.current);
    expect(after.quality.passed).toBe(true);
    const dates = await db.query<{ first: string; last: string }>(
      "select min(stay_date)::text first,max(stay_date)::text last from public.room_nights where scenario='normal'",
    );
    expect(dates.rows[0]).toEqual({ first: "2025-12-14", last: "2027-03-14" });
  });
  it("handles year-end, month boundaries and insufficient comparison history", async () => {
    const db2 = new PGlite();
    try {
      await migrateLocal(db2);
      await db2.query("select private.refresh_demo('2027-01-01T00:00:00Z')");
      const r = await db2.query<{ data: DashboardData }>(
        "select public.get_dashboard('2026-12-01','2026-12-31',array['myeongdong'],'normal') data",
      );
      expect(r.rows[0].data.daily).toHaveLength(31);
      expect(r.rows[0].data.operations.date).toBe("2027-01-01");
      expect(
        r.rows[0].data.operations.rooms.every(
          (room) => !room.reservationId || room.status === "occupied",
        ),
      ).toBe(true);
      const old = await db2.query<{ data: DashboardData }>(
        "select public.get_dashboard('2026-01-01','2026-12-31',array['myeongdong'],'normal') data",
      );
      expect(old.rows[0].data.previous).toBeNull();
      const ratio = await db2.query<{ value: Record<string, unknown> }>(
        "select public.metric_json(0,0,0,0,0,0,0,0,0) value",
      );
      expect(ratio.rows[0].value.adr).toBeNull();
      expect(ratio.rows[0].value.occupancy).toBeNull();
    } finally {
      await db2.close();
    }
  });
  it.each(["anon", "authenticated"])(
    "permits %s reads while denying writes and generator execution",
    async (role) => {
      await db.exec(`set role ${role}`);
      try {
        expect((await dashboard()).config).toHaveLength(4);
        await expect(
          db.exec("select nextval('public.generation_runs_id_seq')"),
        ).rejects.toThrow(/permission denied/);
        await expect(
          db.exec("update public.rooms set number='999' where id='hongdae-1'"),
        ).rejects.toThrow(/permission denied/);
        await expect(
          db.exec("insert into public.branches values('x','x',1,'x',1)"),
        ).rejects.toThrow(/permission denied/);
        await expect(db.exec("select private.refresh_demo()")).rejects.toThrow(
          /permission denied/,
        );
      } finally {
        await db.exec("reset role");
      }
    },
  );
});
