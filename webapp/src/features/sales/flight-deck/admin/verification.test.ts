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
import { VERIFY_AFTER_DAYS, verificationOf } from "./verification";

const at = (iso: string) => new Date(iso).getTime();
const iso = (ms: number) => new Date(ms).toISOString();
const DAY = 86_400_000;

describe("30 days", () => {
  it("is thirty", () => {
    expect(VERIFY_AFTER_DAYS).toBe(30);
  });

  it("is up to date for thirty days after it was verified, to the moment", () => {
    expect(verificationOf("2026-11-01 10:00:00", at("2026-11-01T12:00:00Z")).kind).toBe("fresh");
    expect(verificationOf("2026-11-01 10:00:00", at("2026-11-30T10:00:00Z")).kind).toBe("fresh");
    expect(verificationOf("2026-11-01 10:00:00", at("2026-12-01T10:00:00Z")).kind).toBe("fresh");
  });

  it("is overdue from the moment after the due moment, and not on it", () => {
    expect(verificationOf("2026-11-01 10:00:00", at("2026-12-01T10:00:01Z")).kind).toBe("overdue");
    expect(verificationOf("2026-11-01 10:00:00", at("2026-12-01T10:00:00Z")).kind).toBe("fresh");
    expect(verificationOf("2026-11-01 10:00:00", at("2027-03-01T00:00:00Z")).kind).toBe("overdue");
  });

  it("counts days, not months: a month's length makes no difference", () => {
    // 1 Feb 2026 plus 30 days is 3 Mar (February is 28 days), 1 Jan plus 30 days is 31 Jan, 1 Mar plus 30 days is 31 Mar.
    for (const [from, due] of [["2026-02-01", "2026-03-03"], ["2026-01-01", "2026-01-31"], ["2026-03-01", "2026-03-31"], ["2028-02-01", "2028-03-02"], ["2026-12-15", "2027-01-14"]]) {
      const v = verificationOf(`${from} 09:00:00`, at(`${from}T12:00:00Z`));
      if (v.kind === "never") throw new Error("unexpected");
      expect(iso(v.dueOn)).toBe(`${due}T09:00:00.000Z`);
    }
  });

  it("gives the dates it worked from: when it was verified and when it is or was due", () => {
    const v = verificationOf("2026-10-20 09:00:00.000000", at("2026-11-26T12:00:00Z"));
    expect(v.kind).toBe("overdue");
    if (v.kind === "never") throw new Error("unexpected");
    expect(iso(v.verifiedOn)).toBe("2026-10-20T09:00:00.000Z");
    expect(iso(v.dueOn)).toBe("2026-11-19T09:00:00.000Z");
  });

  it("gives the same answer as the backend's test, verified before now minus 30 days", () => {
    const last = at("2026-10-05T08:15:00Z");
    for (const offset of [-2 * DAY, -1000, 0, 1000, 29 * DAY, 30 * DAY - 1, 30 * DAY, 30 * DAY + 1, 31 * DAY, 100 * DAY]) {
      const now = last + offset;
      const backendSaysDue = last < now - 30 * DAY;
      expect(verificationOf("2026-10-05 08:15:00", now).kind === "overdue").toBe(backendSaysDue);
    }
  });

  it("says never when there is no date, or it can't be read", () => {
    expect(verificationOf(null, Date.now())).toEqual({ kind: "never" });
    expect(verificationOf(undefined, Date.now())).toEqual({ kind: "never" });
    expect(verificationOf("not a date", Date.now())).toEqual({ kind: "never" });
  });
});
