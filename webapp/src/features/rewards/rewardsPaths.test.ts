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
import { rewardsPaths } from "./rewardsPaths";

describe("rewardsPaths", () => {
  it("names the fixed screens", () => {
    expect(rewardsPaths.root).toBe("/rewards");
    expect(rewardsPaths.activities).toBe("/rewards/activities");
  });

  it("opens the New claim form, prefilled when an activity is named", () => {
    expect(rewardsPaths.newClaim()).toBe("/rewards/claims/new");
    expect(rewardsPaths.newClaim("hackathon-win")).toBe("/rewards/claims/new?activity=hackathon-win");
  });

  it("encodes an activity id rather than trusting it", () => {
    expect(rewardsPaths.newClaim("a b&c")).toBe("/rewards/claims/new?activity=a+b%26c");
  });

  it("lists claims, with the status filter and the sent banner when asked for", () => {
    expect(rewardsPaths.claims()).toBe("/rewards/claims");
    expect(rewardsPaths.claims({})).toBe("/rewards/claims");
    expect(rewardsPaths.claims({ status: "waiting" })).toBe("/rewards/claims?status=waiting");
    expect(rewardsPaths.claims({ status: "waiting", sent: "RW-0012" })).toBe(
      "/rewards/claims?status=waiting&sent=RW-0012",
    );
    expect(rewardsPaths.claims({ sent: "RW-0012" })).toBe("/rewards/claims?sent=RW-0012");
  });

  it("leaves an empty filter out of the URL", () => {
    expect(rewardsPaths.claims({ status: "", sent: "" })).toBe("/rewards/claims");
  });

  it("opens one claim by its number", () => {
    expect(rewardsPaths.claim("RW-0012")).toBe("/rewards/claims/RW-0012");
    expect(rewardsPaths.claim("a/b")).toBe("/rewards/claims/a%2Fb");
  });
});
