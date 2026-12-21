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
import { actionLabel, clampCount, fallbackFor, featureLabel, formatDuration, isNewUser, percentChange, resolveIndustry, sinceDate, skippedText, trendPoints } from "./adminFormat";
import type { ActivitySummary, IndustryMapping } from "./adminTypes";

const NOW = Date.UTC(2026, 11, 3, 12);

describe("admin formatting", () => {
  it("reads durations, never as 1h 60m", () => {
    expect([formatDuration(0), formatDuration(30), formatDuration(45 * 60), formatDuration(3599), formatDuration(8100)]).toEqual(["0m", "<1m", "45m", "1h 0m", "2h 15m"]);
  });

  it("compares with the previous period only when there was one", () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(50, 100)).toBe(-50);
    expect(percentChange(5, 0)).toBeNull();
  });

  it("names ISAC's features and actions, keeping unknown tags", () => {
    expect([featureLabel("nl-query"), featureLabel("new-thing"), featureLabel(null)]).toEqual(["Ask AI", "new-thing", "—"]);
    expect([actionLabel("query"), actionLabel(null)]).toEqual(["Ask AI", "—"]);
  });

  it("dates the period and spots people new to it", () => {
    expect(sinceDate(30, NOW)).toBe("2026-11-03");
    expect(isNewUser("2026-11-20T00:00:00Z", 30, NOW)).toBe(true);
    expect(isNewUser("2026-10-01T00:00:00Z", 30, NOW)).toBe(false);
    expect(isNewUser(null, 30, NOW)).toBe(false);
  });

  it("charts by day for two weeks or less, else by week", () => {
    const base = { daily_usage: [{ date: "2026-12-01", count: 4, users: 2 }], weekly: [{ week_start: "2026-11-30", requests: 9, active_users: 3, new_users: 1 }] };
    expect(trendPoints({ ...base, period_days: 7 } as ActivitySummary)).toEqual([expect.objectContaining({ actions: 4, users: 2 })]);
    const weekly = trendPoints({ ...base, period_days: 30 } as ActivitySummary);
    expect(weekly).toEqual([expect.objectContaining({ actions: 9, users: 3, newUsers: 1 })]);
    expect(weekly[0].label).toMatch(/^w\/c /);
  });

  it("says why leads were skipped", () => {
    expect(skippedText({ already_synced: 1200, nothing_to_send: 3, other_reason: 0 })).toBe("1,200 already synced, 3 nothing to send");
    expect(skippedText(undefined)).toBe("none");
  });

  it("keeps a typed batch size within ISAC's range", () => {
    expect([clampCount(0, 500), clampCount(9000, 500), clampCount(12.7, 500), clampCount(Number.NaN, 500)]).toEqual([1, 500, 12, 1]);
  });
});

const row = (name: string, active: boolean | null, ...prefixes: string[]) => ({
  name,
  active,
  prefixes: prefixes.map((prefix) => ({ prefix, title: null, industry: name, updated_by: null, updated_at: null })),
});
const MAPPING: IndustryMapping = {
  picklist_available: true,
  restricted: false,
  industries: [row("A", true, "33"), row("B", true, "336"), row("C", false, "54"), row("D", true, "5415")],
};

describe("industry resolution", () => {
  it("takes the longest mapped prefix, the code itself included", () => {
    expect(resolveIndustry(MAPPING, "336111")).toEqual({ industry: "B", via: "336", active: true });
    expect(resolveIndustry(MAPPING, "336")).toEqual({ industry: "B", via: "336", active: true });
    expect(resolveIndustry(MAPPING, "111")).toBeNull();
  });

  it("falls back to the longest shorter prefix, never the code itself", () => {
    expect(fallbackFor(MAPPING, "3361")).toEqual({ industry: "B", via: "336", active: true });
    expect(fallbackFor(MAPPING, "336")).toEqual({ industry: "A", via: "33", active: true });
    expect(fallbackFor(MAPPING, "33")).toBeNull();
  });

  it("marks an inactive fallback, which ISAC never sends", () => {
    expect(fallbackFor(MAPPING, "5415")).toEqual({ industry: "C", via: "54", active: false });
  });
});
