// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License. You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import { describe, expect, it } from "vitest";
import { formatDate, umtReleasedDate } from "./umtDates";

describe("umtReleasedDate", () => {
  it("is the release date, not the last update", () => {
    const update = { releasedDate: "2026-11-05T10:00:00Z", lastUpdatedTimestamp: "2026-12-01T10:00:00Z" };

    expect(umtReleasedDate(update)).toBe(formatDate("2026-11-05T10:00:00Z"));
  });

  it("is null for an update the backend sends no release for", () => {
    expect(umtReleasedDate({ releasedDate: null })).toBeNull();
    expect(umtReleasedDate({})).toBeNull();
  });
});
