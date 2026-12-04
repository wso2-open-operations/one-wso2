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
import { formatDate } from "./civilDate";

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
