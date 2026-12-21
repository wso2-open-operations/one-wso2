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
import type { Tracker } from "../types";
import { filterByScope, privateUsed, visibilityError } from "./trackerScope";

const tracker = (id: number, over: Partial<Tracker>): Tracker => ({
  id,
  name: `T${id}`,
  type: "TOPIC",
  active: true,
  keywords: ["word"],
  exclusions: [],
  scope: "SHARED",
  mine: false,
  canEdit: false,
  scanPending: false,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

const list = [
  tracker(1, {}),
  tracker(2, { scope: "PRIVATE", mine: true }),
  tracker(3, { mine: true }),
  tracker(4, { scope: "PRIVATE", mine: true }),
];

describe("filterByScope", () => {
  it("keeps everything for All", () => {
    expect(filterByScope(list, "ALL").map((t) => t.id)).toEqual([1, 2, 3, 4]);
  });
  it("keeps the shared trackers, mine or not", () => {
    expect(filterByScope(list, "SHARED").map((t) => t.id)).toEqual([1, 3]);
  });
  it("keeps only the private trackers the caller made for Mine", () => {
    expect(filterByScope(list, "MINE").map((t) => t.id)).toEqual([2, 4]);
  });
});

describe("privateUsed", () => {
  it("counts my private trackers only", () => {
    expect(privateUsed(list)).toBe(2);
  });
});

describe("visibilityError", () => {
  const base = { canShare: true, used: 1, limit: 3 };
  it("allows a private tracker under the limit", () => {
    expect(visibilityError({ ...base, chosen: "PRIVATE", current: undefined })).toBeNull();
  });
  it("holds a new private tracker at the limit", () => {
    expect(visibilityError({ ...base, used: 3, chosen: "PRIVATE", current: undefined })).toMatch(
      /already have 3 of 3 private trackers/,
    );
  });
  it("holds a shared tracker made private at the limit, but not a private one kept private", () => {
    expect(visibilityError({ ...base, used: 3, chosen: "PRIVATE", current: "SHARED" })).not.toBeNull();
    expect(visibilityError({ ...base, used: 3, chosen: "PRIVATE", current: "PRIVATE" })).toBeNull();
  });
  it("refuses a new shared tracker to someone who cannot share", () => {
    expect(visibilityError({ ...base, canShare: false, chosen: "SHARED", current: undefined })).toMatch(/cannot share/);
  });
  it("lets the creator keep a shared tracker shared without the right to share", () => {
    expect(visibilityError({ ...base, canShare: false, chosen: "SHARED", current: "SHARED" })).toBeNull();
  });
});
