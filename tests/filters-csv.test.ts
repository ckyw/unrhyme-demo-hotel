import { describe, it, expect } from "vitest";
import { parseFilters } from "../src/lib/filters";
import { defaultDates, kstDate, shiftDate } from "../src/lib/format";
import { exportCsv, visibleRows, type TableModel } from "../src/lib/tables";
describe("API inputs and exports", () => {
  it("defaults to yesterday and 30 inclusive dates, validates real calendar dates and rejects unsupported dimensions", () => {
    const f = parseFilters(new URLSearchParams());
    expect(f).toMatchObject({
      ...defaultDates(),
      screen: "overview",
      scenario: "normal",
    });
    expect(f.to).toBe(shiftDate(kstDate(), -1));
    for (const query of [
      "from=2026-02-30",
      "branches=unknown",
      "branches=",
      "scenario=bad",
      "screen=bad",
      `to=${kstDate()}`,
    ])
      expect(() => parseFilters(new URLSearchParams(query))).toThrow();
  });
  it("shares search, channel, status and numeric sort rules between table and CSV", () => {
    const model: TableModel = {
      columns: [
        { key: "channel", label: "채널" },
        { key: "amount", label: "매출", kind: "money" },
        { key: "status", label: "상태", kind: "status" },
      ],
      rows: [
        { channel: "직접예약", amount: 120, status: "completed" },
        { channel: "OTA", amount: 20, status: "scheduled" },
        { channel: "OTA", amount: 300, status: "completed" },
      ],
    };
    const p = new URLSearchParams(
      "channel=OTA&status=completed&sort=amount&desc=true",
    );
    expect(visibleRows(model, p)).toHaveLength(1);
    const csv = exportCsv(model, p);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("₩300");
    expect(csv).not.toContain("직접예약");
    expect(csv).not.toContain("₩20");
    expect(visibleRows(model, new URLSearchParams("search=예정"))).toHaveLength(
      1,
    );
  });
  it("escapes CSV quotes, line breaks and spreadsheet formulas", () => {
    const model: TableModel = {
      columns: [{ key: "value", label: "값" }],
      rows: [{ value: "=SUM(A1:A2)" }, { value: 'a,"b"\nc' }],
    };
    const csv = exportCsv(model, new URLSearchParams());
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain('"a,""b""\nc"');
  });
});
