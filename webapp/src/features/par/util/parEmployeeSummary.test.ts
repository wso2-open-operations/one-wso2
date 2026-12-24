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
import { completedOn, formatClockTime, formatSummaryDate, newestCycleFirst, sharedByEmail } from "./parEmployeeSummary";
import type { ParEmployeeSummary } from "../api/types";

const shared: ParEmployeeSummary = {
  parCycleId: 9,
  parCycleName: "2026 H1",
  parCycleStatus: "CLOSED",
  parCycleStartDate: "2026-01-01",
  parCycleEndDate: "2026-06-30",
  parEmployeeStatus: "SHARED",
  parLeadStatus: "SHARED",
  parLeadEmail: "lead@example.com",
  parSharedBy: "admin@example.com",
  parUpdatedOn: "2026-03-05 14:30:00.000000",
};

describe("completedOn", () => {
  it("is when a shared PAR last changed", () => {
    expect(completedOn(shared)).toBe("2026-03-05 14:30:00.000000");
  });

  it("is nothing for a PAR that isn't shared", () => {
    expect(completedOn({ ...shared, parLeadStatus: "DRAFT" })).toBeUndefined();
  });
});

describe("formatSummaryDate", () => {
  it("shows a date as Jun 16, 2025, the same day in every time zone", () => {
    expect(formatSummaryDate("2026-07-01")).toBe("Jul 1, 2026");
    expect(formatSummaryDate("2025-06-16")).toBe("Jun 16, 2025");
  });

  it("shows anything else as it is", () => {
    expect(formatSummaryDate("not a date")).toBe("not a date");
  });
});

describe("formatClockTime", () => {
  it("shows the database's clock time as it is, in every time zone", () => {
    expect(formatClockTime("2026-03-05 14:30:00.000000")).toBe("Mar 5, 2026, 02:30 PM");
    expect(formatClockTime("2026-11-18 05:55:21.341647")).toBe("Nov 18, 2026, 05:55 AM");
  });

  it("shows midnight and noon as 12", () => {
    expect(formatClockTime("2026-01-02 00:05:00")).toBe("Jan 2, 2026, 12:05 AM");
    expect(formatClockTime("2026-01-02 12:05:00")).toBe("Jan 2, 2026, 12:05 PM");
  });

  it("shows anything else as it is", () => {
    expect(formatClockTime("not a time")).toBe("not a time");
  });
});

describe("sharedByEmail", () => {
  it("is whoever shared the PAR", () => {
    expect(sharedByEmail(shared)).toBe("admin@example.com");
  });

  it("is the lead when the PAR doesn't say who shared it", () => {
    expect(sharedByEmail({ ...shared, parSharedBy: null })).toBe("lead@example.com");
  });
});

describe("newestCycleFirst", () => {
  it("puts the newest cycle first without changing the list it was given", () => {
    const given = [
      { ...shared, parCycleId: 3 },
      { ...shared, parCycleId: 9 },
      { ...shared, parCycleId: 5 },
    ];
    expect(newestCycleFirst(given).map((s) => s.parCycleId)).toEqual([9, 5, 3]);
    expect(given.map((s) => s.parCycleId)).toEqual([3, 9, 5]);
  });
});
