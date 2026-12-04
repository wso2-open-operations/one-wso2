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
import type { PastLeaderboard } from "../api/amplifyTypes";
import { closedMonths, csvCell, monthTitle, pastLeaderboardCsv } from "./pastLeaderboard";

describe("closedMonths", () => {
  it("starts at last month, never offers the current month and stops at October 2026", () => {
    expect(closedMonths(new Date("2026-12-04T10:00:00Z"))).toEqual(["2026-11", "2026-10"]);
  });

  it("offers nothing before any month has closed", () => {
    expect(closedMonths(new Date("2026-10-15T00:00:00Z"))).toEqual([]);
  });

  it("offers at most twelve months", () => {
    const months = closedMonths(new Date("2028-06-10T00:00:00Z"));
    expect(months).toHaveLength(12);
    expect(months[0]).toBe("2028-05");
    expect(months[11]).toBe("2027-06");
  });

  it("crosses the year boundary in January", () => {
    expect(closedMonths(new Date("2027-01-01T00:00:00Z"), 3)).toEqual(["2026-12", "2026-11", "2026-10"]);
  });

  it("uses UTC months, so late on the 30th in a western zone is still that month", () => {
    expect(closedMonths(new Date("2026-12-01T00:30:00Z"), 1)).toEqual(["2026-11"]);
    expect(closedMonths(new Date("2026-11-30T23:30:00Z"), 1)).toEqual(["2026-10"]);
  });
});

describe("monthTitle", () => {
  it("names the month", () => {
    expect(monthTitle("2026-11")).toBe("November 2026");
  });

  it("leaves anything else as it is", () => {
    expect(monthTitle("Nov")).toBe("Nov");
  });
});

describe("csvCell", () => {
  it("quotes commas, quotes and line breaks", () => {
    expect(csvCell("Lovelace, Ada")).toBe('"Lovelace, Ada"');
    expect(csvCell('Ada "The Countess"')).toBe('"Ada ""The Countess"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });

  it("keeps a spreadsheet from reading a name as a formula", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@sum")).toBe("'@sum");
  });

  it("writes null as empty and numbers as they are", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(120)).toBe("120");
  });
});

describe("pastLeaderboardCsv", () => {
  it("writes a header and one row per person in rank order", () => {
    const board: PastLeaderboard = {
      month: "2026-11",
      monthStart: "2026-11-01T00:00:00Z",
      monthEnd: "2026-12-01T00:00:00Z",
      generatedAt: "2026-12-04T00:00:00Z",
      people: 2,
      entries: [
        { rank: 1, displayName: "Lovelace, Ada", email: "ada@example.com", points: 120, reachedAt: "2026-11-20T08:00:00Z" },
        { rank: 2, displayName: "Former participant", email: null, points: 80, reachedAt: null },
      ],
    };
    expect(pastLeaderboardCsv(board)).toBe(
      "rank,name,email,points,reachedAt\r\n" +
        '1,"Lovelace, Ada",ada@example.com,120,2026-11-20T08:00:00Z\r\n' +
        "2,Former participant,,80,\r\n",
    );
  });
});
