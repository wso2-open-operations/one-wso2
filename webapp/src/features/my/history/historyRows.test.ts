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
import type { EmploymentPeriod, HistoryEvent, PromotionRecord } from "../api/types";
import {
  buildRows,
  countByCategory,
  fieldLabel,
  formatEventDate,
  linksToPrevious,
  newestFirst,
  visibleRows,
} from "./historyRows";

const period = (overrides: Partial<EmploymentPeriod> = {}): EmploymentPeriod => ({
  id: 1,
  employeeId: "LK0123",
  employmentType: "Permanent",
  startDate: "2020-01-06",
  endDate: null,
  workEmail: "jane@example.com",
  continuousServiceRecord: null,
  promotions: [],
  ...overrides,
});

const event = (overrides: Partial<HistoryEvent> = {}): HistoryEvent => ({
  employeePkId: 1,
  field: "designation_id",
  sourceTable: "employee_audit",
  previousValue: "Software Engineer",
  currentValue: "Senior Software Engineer",
  occurredOn: "2022-04-01 10:15:00",
  isSystem: false,
  ...overrides,
});

const promotion = (overrides: Partial<PromotionRecord> = {}): PromotionRecord => ({
  promotedDate: "2023-04-01",
  createdOn: "2023-02-15 09:00:00",
  currentJobBand: "5",
  nextJobBand: "6",
  jobRole: "Engineering",
  promotionType: "TIME_BASED",
  cycleName: "2023 Q1",
  businessUnit: "Engineering",
  department: null,
  team: null,
  subTeam: null,
  ...overrides,
});

describe("fieldLabel", () => {
  it("names a tracked audit column the way the profile does", () => {
    expect(fieldLabel("designation_id")).toBe("Designation");
    expect(fieldLabel("manager_email")).toBe("Reporting to");
    expect(fieldLabel("final_day_in_office")).toBe("Last Day in Office");
    expect(fieldLabel("business_unit_id")).toBe("Product Group");
  });

  it("turns a column it does not know into words rather than showing it raw", () => {
    expect(fieldLabel("badge_colour_code")).toBe("Badge Colour Code");
  });
});

describe("formatEventDate", () => {
  it("formats a SQL timestamp and a plain date as day, short month, year", () => {
    expect(formatEventDate("2026-03-01 10:15:00")).toBe("1 Mar 2026");
    expect(formatEventDate("2026-12-25")).toBe("25 Dec 2026");
  });

  it("shows a dash for no date, and leaves an unreadable one as it came", () => {
    expect(formatEventDate(null)).toBe("—");
    expect(formatEventDate("sometime")).toBe("sometime");
  });
});

describe("buildRows", () => {
  it("keeps only the employment changes recorded against this period", () => {
    const rows = buildRows(
      period({ id: 1 }),
      [event({ employeePkId: 1, field: "team_id" }), event({ employeePkId: 2, field: "unit_id" })],
      [period({ id: 1 })],
    );

    expect(rows.map((r) => r.field)).toEqual(["team_id", "Joined"]);
  });

  // The backend stamps a personal change with an arbitrary employment id; it
  // belongs to the employment it happened during.
  it("files a personal-info change under the period it happened in, whatever id it carries", () => {
    const later = period({ id: 2, startDate: "2024-01-01", endDate: null });
    const earlier = period({ id: 1, startDate: "2020-01-06", endDate: "2023-12-31" });
    const change = event({
      employeePkId: 2,
      sourceTable: "personal_info_audit",
      field: "city",
      occurredOn: "2021-06-01 08:00:00",
    });

    expect(buildRows(earlier, [change], [later, earlier]).map((r) => r.field)).toEqual(["city", "Joined"]);
    expect(buildRows(later, [change], [later, earlier]).map((r) => r.field)).toEqual(["Joined"]);
  });

  it("counts a personal change made on a period's last day as part of that period", () => {
    const later = period({ id: 2, startDate: "2024-01-01", endDate: null });
    const earlier = period({ id: 1, startDate: "2020-01-06", endDate: "2023-12-31" });
    const change = event({
      sourceTable: "personal_info_audit",
      field: "city",
      occurredOn: "2023-12-31 17:30:00",
    });

    expect(buildRows(earlier, [change], [later, earlier]).map((r) => r.field)).toEqual(["city", "Joined"]);
  });

  it("files a personal change outside every period under the most recent one, never dropping it", () => {
    const latest = period({ id: 2, startDate: "2024-01-01", endDate: "2025-06-30" });
    const earlier = period({ id: 1, startDate: "2020-01-06", endDate: "2023-12-31" });
    const change = event({
      sourceTable: "personal_info_audit",
      field: "city",
      occurredOn: "2025-09-01 08:00:00",
    });

    expect(buildRows(latest, [change], [latest, earlier]).map((r) => r.field)).toEqual(["city", "Joined"]);
    expect(buildRows(earlier, [change], [latest, earlier]).map((r) => r.field)).toEqual(["Joined"]);
  });

  it("puts the newest first, with the joining row always last", () => {
    const rows = buildRows(
      period(),
      [
        event({ field: "team_id", occurredOn: "2021-01-01 09:00:00" }),
        event({ field: "unit_id", occurredOn: "2024-05-01 09:00:00" }),
      ],
      [period()],
    );

    expect(rows.map((r) => r.field)).toEqual(["unit_id", "team_id", "Joined"]);
  });

  // HRIS often has no promoted date, so a promotion is placed by when it was
  // requested — and still shows its promoted date where it has one.
  it("places a promotion by when it was requested, not by its promoted date", () => {
    const rows = buildRows(
      period({ promotions: [promotion({ createdOn: "2022-02-01 09:00:00", promotedDate: "2025-01-01" })] }),
      [event({ field: "team_id", occurredOn: "2023-01-01 09:00:00" })],
      [period()],
    );

    expect(rows.map((r) => r.field)).toEqual(["team_id", "Promotion", "Joined"]);
    expect(rows[1]).toMatchObject({ date: "2025-01-01", previousValue: "5", currentValue: "6", isPromo: true });
  });

  it("starts each period with a row for joining, as the type of employment", () => {
    const rows = buildRows(period({ startDate: "2020-01-06", employmentType: "Internship" }), [], [period()]);

    expect(rows).toEqual([
      expect.objectContaining({ field: "Joined", date: "2020-01-06", currentValue: "Internship", isJoin: true }),
    ]);
  });

  it("sorts rows into employment, personal info and promotions", () => {
    const rows = buildRows(
      period({ promotions: [promotion()] }),
      [
        event({ field: "team_id", sourceTable: "employee_audit" }),
        event({ field: "additional_manager", sourceTable: "employee_additional_managers_audit" }),
        event({ field: "city", sourceTable: "personal_info_audit" }),
      ],
      [period()],
    );
    const categoryOf = (field: string) => rows.find((r) => r.field === field)?.category;

    expect(categoryOf("team_id")).toBe("employment");
    expect(categoryOf("additional_manager")).toBe("employment");
    expect(categoryOf("city")).toBe("personal");
    expect(categoryOf("Promotion")).toBe("promotion");
    expect(categoryOf("Joined")).toBeNull();
  });
});

describe("visibleRows", () => {
  const rows = buildRows(
    period({ promotions: [promotion()] }),
    [
      event({ field: "team_id" }),
      event({ field: "city", sourceTable: "personal_info_audit" }),
      event({ field: "unit_id", isSystem: true }),
    ],
    [period()],
  );

  it("hides system runs from every view", () => {
    expect(visibleRows(rows, "all").map((r) => r.field)).not.toContain("unit_id");
  });

  it("keeps the joining row under any filter, so a filtered period keeps its anchor", () => {
    expect(visibleRows(rows, "personal").map((r) => r.field)).toEqual(["city", "Joined"]);
    expect(visibleRows(rows, "promotion").map((r) => r.field)).toEqual(["Promotion", "Joined"]);
  });
});

describe("countByCategory", () => {
  it("counts each category's rows, leaving out system runs", () => {
    const counts = countByCategory({
      periods: [period({ promotions: [promotion(), promotion()] }), period({ id: 2, promotions: [promotion()] })],
      events: [
        event({ field: "team_id" }),
        event({ field: "unit_id", isSystem: true }),
        event({ field: "city", sourceTable: "personal_info_audit" }),
        event({ field: "country", sourceTable: "personal_info_audit" }),
      ],
      promotionsUnavailable: false,
    });

    expect(counts).toEqual({ employment: 1, personal: 2, promotion: 3 });
  });
});

describe("newestFirst", () => {
  it("orders periods by start date, latest first", () => {
    const sorted = newestFirst([
      period({ id: 1, startDate: "2015-01-01" }),
      period({ id: 3, startDate: "2024-01-01" }),
      period({ id: 2, startDate: "2019-01-01" }),
    ]);

    expect(sorted.map((p) => p.id)).toEqual([3, 2, 1]);
  });
});

describe("linksToPrevious", () => {
  const before = period({ id: 1, employeeId: "LK0050" });

  it("links a relocated period to the one it relocated from, when that one sits directly below", () => {
    expect(linksToPrevious(period({ id: 2, continuousServiceRecord: "LK0050" }), before)).toBe(true);
  });

  it("draws no link without a relocation, or when the period below is a different one", () => {
    expect(linksToPrevious(period({ id: 2, continuousServiceRecord: null }), before)).toBe(false);
    expect(linksToPrevious(period({ id: 2, continuousServiceRecord: "LK0999" }), before)).toBe(false);
    expect(linksToPrevious(period({ id: 2, continuousServiceRecord: "LK0050" }), undefined)).toBe(false);
  });
});
