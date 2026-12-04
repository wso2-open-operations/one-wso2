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

import { afterEach, describe, expect, it, vi } from "vitest";
import { addDays, browserToday, dateBounds, formatDate, formatInstant, instantDate, yearOf } from "./civilDate";

describe("formatDate", () => {
  it("writes a civil date as day, short month and year", () => {
    expect(formatDate("2027-03-02")).toBe("2 Mar 2027");
    expect(formatDate("2026-12-01")).toBe("1 Dec 2026");
    expect(formatDate("2026-12-31")).toBe("31 Dec 2026");
  });

  it("spells every month the same way in every locale", () => {
    const months = Array.from({ length: 12 }, (_, i) => formatDate(`2026-${String(i + 1).padStart(2, "0")}-15`));
    expect(months).toEqual([
      "15 Jan 2026",
      "15 Feb 2026",
      "15 Mar 2026",
      "15 Apr 2026",
      "15 May 2026",
      "15 Jun 2026",
      "15 Jul 2026",
      "15 Aug 2026",
      "15 Sep 2026",
      "15 Oct 2026",
      "15 Nov 2026",
      "15 Dec 2026",
    ]);
  });

  it("does not move with the viewer's timezone", () => {
    expect(formatDate("2026-01-01")).toBe("1 Jan 2026");
  });

  it("hands back what is not a real date", () => {
    expect(formatDate("2026-13-40")).toBe("2026-13-40");
    expect(formatDate("2026-02-30")).toBe("2026-02-30");
    expect(formatDate("soon")).toBe("soon");
    expect(formatDate("")).toBe("");
  });
});

describe("browserToday", () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
    vi.useRealTimers();
  });

  // 23:30 UTC on 1 March is already the 2nd in Sri Lanka and still the 1st in New York.
  const instant = new Date("2027-03-01T23:30:00Z");

  it.each([
    ["Asia/Colombo", "2027-03-02"],
    ["America/New_York", "2027-03-01"],
    ["Pacific/Kiritimati", "2027-03-02"],
    ["Pacific/Pago_Pago", "2027-03-01"],
    ["UTC", "2027-03-01"],
  ])("is the date on the wall in %s", (tz, expected) => {
    process.env.TZ = tz;
    expect(browserToday(instant)).toBe(expected);
  });

  it("reads the clock when it is given no instant", () => {
    process.env.TZ = "Asia/Colombo";
    vi.useFakeTimers();
    vi.setSystemTime(instant);
    expect(browserToday()).toBe("2027-03-02");
  });

  it("pads a single-digit month and day", () => {
    process.env.TZ = "UTC";
    expect(browserToday(new Date("2027-01-05T12:00:00Z"))).toBe("2027-01-05");
  });
});

describe("instantDate", () => {
  const originalTz = process.env.TZ;
  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  // 23:30 UTC on 1 March is already the 2nd in Sri Lanka and still the 1st in New York.
  it.each([
    ["Asia/Colombo", "2027-03-02"],
    ["America/New_York", "2027-03-01"],
    ["UTC", "2027-03-01"],
  ])("is the date on the viewer's wall at that moment in %s", (tz, expected) => {
    process.env.TZ = tz;
    expect(instantDate("2027-03-01T23:30:00Z")).toBe(expected);
  });

  it("reads a timestamp with an offset or fractional seconds", () => {
    process.env.TZ = "UTC";
    expect(instantDate("2027-03-01T12:00:00.123456Z")).toBe("2027-03-01");
    expect(instantDate("2027-03-01T23:30:00-05:00")).toBe("2027-03-02");
  });

  it("hands back what is not a timestamp", () => {
    expect(instantDate("")).toBe("");
    expect(instantDate("soon")).toBe("soon");
  });
});

describe("addDays", () => {
  it("moves a civil date by whole days", () => {
    expect(addDays("2027-03-02", 1)).toBe("2027-03-03");
    expect(addDays("2027-03-02", -2)).toBe("2027-02-28");
    expect(addDays("2027-03-02", 0)).toBe("2027-03-02");
  });

  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2027-03-02", -90)).toBe("2026-12-02");
  });

  it("knows leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("is not moved by the viewer's timezone", () => {
    const originalTz = process.env.TZ;
    try {
      for (const tz of ["Asia/Colombo", "America/New_York", "Pacific/Kiritimati"]) {
        process.env.TZ = tz;
        expect(addDays("2027-03-28", 1)).toBe("2027-03-29");
        expect(addDays("2027-11-01", -1)).toBe("2027-10-31");
      }
    } finally {
      if (originalTz === undefined) delete process.env.TZ;
      else process.env.TZ = originalTz;
    }
  });

  it("hands back what is not a real date", () => {
    expect(addDays("soon", 1)).toBe("soon");
    expect(addDays("2027-02-30", 1)).toBe("2027-02-30");
  });
});

describe("yearOf", () => {
  it("is the calendar year of the date, so the last day of December is still that year", () => {
    expect(yearOf("2026-12-31")).toBe(2026);
    expect(yearOf("2027-01-01")).toBe(2027);
    expect(yearOf("2027-06-15")).toBe(2027);
  });

  it("is NaN for what is not a real date", () => {
    expect(yearOf("")).toBeNaN();
    expect(yearOf("soon")).toBeNaN();
    expect(yearOf("2027-13-01")).toBeNaN();
  });
});

describe("dateBounds", () => {
  it("stops at today and starts at launch when there is no window", () => {
    expect(dateBounds("2026-12-01", 0, "2027-03-02")).toEqual({ min: "2026-12-01", max: "2027-03-02" });
  });

  it("counts a window back from today, once it is later than launch", () => {
    expect(dateBounds("2026-12-01", 30, "2027-03-02")).toEqual({ min: "2027-01-31", max: "2027-03-02" });
  });

  it("keeps launch as the floor while the window reaches past it", () => {
    expect(dateBounds("2026-12-01", 90, "2026-12-20")).toEqual({ min: "2026-12-01", max: "2026-12-20" });
    // 2027-03-01 less 90 days is 2026-12-01, the launch day itself.
    expect(dateBounds("2026-12-01", 90, "2027-03-01")).toEqual({ min: "2026-12-01", max: "2027-03-01" });
  });

  it("takes the later of launch and the window floor", () => {
    expect(dateBounds("2026-12-01", 90, "2027-03-02").min).toBe("2026-12-02");
  });

  it("treats a negative window as no window", () => {
    expect(dateBounds("2026-12-01", -5, "2027-03-02").min).toBe("2026-12-01");
  });
});

describe("formatInstant", () => {
  it("writes a timestamp as the date and the time on the viewer's own clock", () => {
    expect(formatInstant(new Date(2027, 0, 29, 10, 12).toISOString())).toBe("29 Jan 2027, 10:12");
    expect(formatInstant(new Date(2027, 1, 6, 16, 40).toISOString())).toBe("6 Feb 2027, 16:40");
  });

  it("pads the hour and the minute, and counts midnight as 00:00", () => {
    expect(formatInstant(new Date(2027, 2, 3, 9, 5).toISOString())).toBe("3 Mar 2027, 09:05");
    expect(formatInstant(new Date(2027, 2, 3, 0, 0).toISOString())).toBe("3 Mar 2027, 00:00");
  });

  it("hands back what is not a timestamp", () => {
    expect(formatInstant("soon")).toBe("soon");
    expect(formatInstant("")).toBe("");
  });
});
