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
import type { ApproverGroup, ApproverRole } from "@features/sales/cado2/admin/approvers/api/useApproverDirectory";
import { gaps, regionsWith, shownGroups } from "./directoryModel";

const group = (region: string | null, approvers: string[], status: ApproverGroup["status"] = "FOUND"): ApproverGroup => ({
  region,
  status,
  approvers,
});
const role = (roleLabel: string, regional: boolean, groups: ApproverGroup[]): ApproverRole => ({
  role: roleLabel.toUpperCase(),
  roleLabel,
  regional,
  groups,
});
const regions = ["NA", "EU", "AFRICA"];

describe("shownGroups (D209)", () => {
  it("gives a regional role one group per region, nobody where the answer has none", () => {
    const rd = role("Regional Director", true, [group("NA", ["rd.na@example.com"]), group("EU", [], "UNAVAILABLE")]);
    expect(shownGroups(rd, regions, null)).toEqual([
      group("NA", ["rd.na@example.com"]),
      group("EU", [], "UNAVAILABLE"),
      group("AFRICA", [], "NONE"),
    ]);
  });

  it("narrows a regional role to the filtered region, nobody when it isn't there", () => {
    const rd = role("Regional Director", true, [group("NA", ["rd.na@example.com"])]);
    expect(shownGroups(rd, regions, "NA")).toEqual([group("NA", ["rd.na@example.com"])]);
    expect(shownGroups(rd, regions, "AFRICA")).toEqual([group("AFRICA", [], "NONE")]);
  });

  it("treats a lookup that found no one as nobody", () => {
    const gm = role("Area GM", true, [group("NA", [])]);
    expect(shownGroups(gm, regions, "NA")).toEqual([group("NA", [], "NONE")]);
    expect(shownGroups(role("CRO", false, [group(null, [])]), regions, null)).toEqual([group(null, [], "NONE")]);
  });

  it("never gives a role no group", () => {
    expect(shownGroups(role("CFO", false, []), regions, null)).toEqual([group(null, [], "NONE")]);
    expect(shownGroups(role("CFO", false, []), regions, "NA")).toEqual([group(null, [], "NONE")]);
    expect(shownGroups(role("Area GM", true, []), [], null)).toEqual([group(null, [], "NONE")]);
  });

  it("shows a role that's the same everywhere once, whatever the filter", () => {
    const cro = role("CRO", false, [group(null, ["cro@example.com"])]);
    expect(shownGroups(cro, regions, "EU")).toEqual([group(null, ["cro@example.com"])]);
  });
});

describe("regionsWith", () => {
  it("names the regions whose groups ended so", () => {
    const groups = [group("NA", [], "NONE"), group("EU", ["x@example.com"]), group("AFRICA", [], "NONE"), group(null, [], "NONE")];
    expect(regionsWith(groups, "NONE")).toEqual(["NA", "AFRICA"]);
  });
});

describe("gaps", () => {
  const roles = [
    role("Regional Director", true, [group("NA", ["rd.na@example.com"]), group("EU", ["rd.eu@example.com"])]),
    role("Area GM", true, [group("NA", [], "NONE"), group("EU", ["gm.eu@example.com"]), group("AFRICA", [])]),
    role("Engineering", false, [group(null, [], "NONE")]),
    role("CRO", false, [group(null, [], "UNAVAILABLE")]),
  ];

  it("lists the roles nobody holds, by region for a regional role", () => {
    expect(gaps(roles, regions, null)).toEqual([
      "Regional Director in AFRICA",
      "Area GM in NA, AFRICA",
      "Engineering",
    ]);
  });

  it("keeps to the filtered region; a role that's the same everywhere always counts", () => {
    expect(gaps(roles, regions, "EU")).toEqual(["Engineering"]);
    expect(gaps(roles, regions, "NA")).toEqual(["Area GM in NA", "Engineering"]);
  });
});
