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
import { DEFAULT_EXPIRY_HOURS, EXPIRY_HOURS, formatExpiry } from "./shareExpiry";

describe("shareExpiry", () => {
  it("offers 24, 36 and 48 hours only, 24 by default", () => {
    expect(EXPIRY_HOURS).toEqual([24, 36, 48]);
    expect(DEFAULT_EXPIRY_HOURS).toBe(24);
  });

  it("shows the expiry with its time, not only the day", () => {
    const shown = formatExpiry(new Date(2026, 11, 9, 14, 30));
    expect(shown).toMatch(/2026/);
    expect(shown).toMatch(/14:30|2:30/);
  });
});
