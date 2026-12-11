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
import { isSnowSeason } from "./snowSeason";

describe("isSnowSeason", () => {
  it.each([
    ["1 December", new Date(2026, 11, 1, 0, 0)],
    ["Christmas Day", new Date(2026, 11, 25, 12, 0)],
    ["the last minute of 31 December", new Date(2026, 11, 31, 23, 59)],
  ])("snows on %s", (_, date) => {
    expect(isSnowSeason(date)).toBe(true);
  });

  it.each([
    ["30 November", new Date(2026, 10, 30, 23, 59)],
    ["the first minute of 1 January", new Date(2027, 0, 1, 0, 0)],
    ["2 January", new Date(2027, 0, 2, 0, 0)],
    ["midsummer", new Date(2026, 6, 15)],
  ])("does not snow on %s", (_, date) => {
    expect(isSnowSeason(date)).toBe(false);
  });
});
