// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License.
// You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied.  See the License for the
// specific language governing permissions and limitations
// under the License.

import { describe, expect, it } from "vitest";
import type { HistoryItem, LedgerEntry } from "../api/amplifyTypes";
import type { MonthlyCoins } from "./coins";
import { monthKey, monthLineText, monthlyPointsMap } from "./monthLines";

const now = new Date("2026-12-20T10:00:00Z");
const rule = (over: Partial<MonthlyCoins> = {}): MonthlyCoins => ({
  threshold: 100,
  monthPoints: 60,
  toGo: 40,
  reached: false,
  coins: 0,
  convertsOn: "2027-01-05",
  conversionDay: 5,
  expiredPoints: 0,
  ...over,
});
const row = (reference: string, points: number, createdAt: string, extra: Partial<LedgerEntry> = {}): LedgerEntry => ({
  reference,
  employeeId: "e-1",
  sourceType: "ENGAGEMENT",
  action: "REPOST",
  points,
  createdAt,
  settlement: "HELD",
  reversedBy: null,
  ...extra,
});
const ctx = (monthly: MonthlyCoins | null, points: Record<string, number> = {}, complete = true) => ({
  monthlyPoints: monthlyPointsMap(Object.entries(points).map(([month, p]) => ({ month, points: p }))),
  monthly,
  now,
  complete,
});

describe("monthLineText", () => {
  it("keys by UTC month", () => {
    expect(monthKey("2026-11-30T23:30:00Z")).toBe("2026-11");
  });

  it("this month under the target: so far, and won't convert or carry over", () => {
    expect(monthLineText("2026-12", [], ctx(rule()))).toBe(
      "December · 60 of 100 so far · under 100 at month end, these points won't convert or carry over",
    );
  });

  it("this month at the target: when it converts", () => {
    expect(monthLineText("2026-12", [], ctx(rule({ monthPoints: 150, reached: true, toGo: 0 })))).toBe(
      "December · 150 points so far · will convert on Jan 5",
    );
  });

  it("uses the threshold from the data, not 100", () => {
    expect(monthLineText("2026-12", [], ctx(rule({ threshold: 80 })))).toContain("60 of 80 so far · under 80");
  });

  const conversion: HistoryItem = {
    kind: "COIN_CONVERSION",
    reference: "CNV-1",
    employeeId: "e-1",
    points: 150,
    coins: 15,
    createdAt: "2026-12-05T02:00:00Z",
    conversionStatus: "SENT",
  };

  it.each<[string, string, HistoryItem[], Record<string, number>, string]>([
    [
      "converted, with the Coins from its conversion row",
      "2026-11",
      [conversion, row("A", 150, "2026-11-10T10:00:00Z", { settlement: "PAID", coinReference: "CNV-1" })],
      { "2026-11": 150 },
      "November · 150 points · converted to 15 Coins",
    ],
    [
      "converted, its conversion row not loaded yet (paged history)",
      "2026-11",
      [row("A", 150, "2026-11-10T10:00:00Z", { settlement: "PAID", coinReference: "CNV-1" })],
      { "2026-11": 150 },
      "November · 150 points · converted to Coins",
    ],
    [
      "closed below the target",
      "2026-10",
      [row("B", 60, "2026-10-10T10:00:00Z", { settlement: "EXPIRED", coinReference: "EXP-2026-10" })],
      { "2026-10": 60 },
      "October · 60 points · not converted (under the monthly target); points don't carry over",
    ],
    [
      "exactly at the target, not decided yet",
      "2026-10",
      [row("B", 100, "2026-10-10T10:00:00Z")],
      { "2026-10": 100 },
      "October · 100 points · converts on the 5th",
    ],
    [
      "over the target, waiting for its conversion day",
      "2026-09",
      [row("C", 120, "2026-09-02T10:00:00Z")],
      {},
      "September · 120 points · converts on the 5th",
    ],
    [
      "under the target in another year",
      "2025-08",
      [row("D", 5, "2025-08-02T10:00:00Z")],
      {},
      "August 2025 · 5 points · under 100: won't convert, points don't carry over",
    ],
  ])("a closed month: %s", (_name, month, rows, points, text) => {
    expect(monthLineText(month, rows, ctx(rule(), points))).toBe(text);
  });

  it("a closed month that expired doesn't quote today's target, which an admin may have changed since", () => {
    const expired = [row("E", 80, "2026-10-10T10:00:00Z", { settlement: "EXPIRED", coinReference: "EXP-2026-10" })];
    const text = monthLineText("2026-10", expired, ctx(rule({ threshold: 50 }), { "2026-10": 80 }));
    expect(text).toBe("October · 80 points · not converted (under the monthly target); points don't carry over");
    expect(text).not.toContain("50");
  });

  it.each<[string, number]>([
    ["over the target", 150],
    ["under the target", 60],
  ])("a closed month with no settled row loaded and more history to load (%s): points only", (_name, p) => {
    // Its paid or expired rows may be on a page not loaded yet, so neither "converts on" nor "won't convert" is known.
    const rows = [conversion, row("G", p, "2026-11-30T10:00:00Z")];
    expect(monthLineText("2026-11", rows, ctx(rule(), { "2026-11": p }, false))).toBe(`November · ${p} points`);
  });

  it("a closed month with its converted rows loaded says so even with more history to load", () => {
    const rows = [conversion, row("A", 150, "2026-11-10T10:00:00Z", { settlement: "PAID", coinReference: "CNV-1" })];
    expect(monthLineText("2026-11", rows, ctx(rule(), { "2026-11": 150 }, false))).toBe("November · 150 points · converted to 15 Coins");
  });

  it.each<[string, Partial<MonthlyCoins>, string]>([
    ["no conversion date", { convertsOn: null }, "December · 150 points so far · will convert next month"],
    ["an invalid conversion date", { convertsOn: "soon" }, "December · 150 points so far · will convert next month"],
  ])("this month at the target with %s: next month", (_name, over, text) => {
    expect(monthLineText("2026-12", [], ctx(rule({ monthPoints: 150, reached: true, toGo: 0, ...over })))).toBe(text);
  });

  it("earlier points (the one-time catch-up), converted", () => {
    const paid = [row("E", 80, "2026-06-10T10:00:00Z", { settlement: "PAID", earlierPoints: true, coinReference: "CNV-EARLIER-1" })];
    expect(monthLineText("2026-06", paid, ctx(rule()))).toBe("June · 80 points · converted with the one-time catch-up");
  });

  it("earlier points (the one-time catch-up), under the target", () => {
    const expired = [row("G", 40, "2026-05-10T10:00:00Z", { settlement: "EXPIRED", earlierPoints: true, coinReference: "EXP-EARLIER" })];
    expect(monthLineText("2026-05", expired, ctx(rule()))).toBe("May · 40 points · earlier points under the target: not converted");
  });

  it("the block rule: points only", () => {
    expect(monthLineText("2026-11", [row("F", 7, "2026-11-01T10:00:00Z")], ctx(null))).toBe("November · 7 points");
  });
});
