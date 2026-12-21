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
import type { DashboardCampaignMember } from "../api/amplifyTypes";
import { campaignMembersCsv, campaignMembersCsvName } from "./campaignMembersCsv";

const member = (over: Partial<DashboardCampaignMember> = {}): DashboardCampaignMember => ({
  employeeId: "m1",
  displayName: "Ann",
  email: "ann@example.com",
  action: "REPOST_COMMENTARY",
  withComments: true,
  reacted: true,
  commented: false,
  linkedinUrl: "https://www.linkedin.com/feed/update/urn:li:ugcPost:1",
  ...over,
});

describe("campaignMembersCsv", () => {
  it("writes a header and one row per person, blank LinkedIn counts when not measured", () => {
    const csv = campaignMembersCsv([
      {
        member: member({ shareMetrics: { reactions: 1, comments: 0, reshares: 0, impressions: 64, membersReached: 31, measuredOn: "2026-12-20" } }),
        name: "Ann",
      },
      { member: member({ action: null, withComments: false, linkedinUrl: null, email: null }), name: "Bob" },
    ]).split("\r\n");
    expect(csv[0]).toBe(
      "name,email,reposted,withComments,reacted,commented,likesOnRepost,commentsOnRepost,resharesOfRepost,impressionsOfRepost,membersReached,measuredOn,repostUrl",
    );
    expect(csv[1]).toBe("Ann,ann@example.com,yes,yes,yes,no,1,0,0,64,31,2026-12-20,https://www.linkedin.com/feed/update/urn:li:ugcPost:1");
    expect(csv[2]).toBe("Bob,,no,,yes,no,,,,,,,");
  });

  it("neutralises spreadsheet formulas in names", () => {
    expect(campaignMembersCsv([{ member: member(), name: "=HYPERLINK(1)" }])).toContain("'=HYPERLINK(1)");
    expect(campaignMembersCsv([{ member: member(), name: "@sum" }])).toContain("'@sum");
  });

  it("names the file after the post and the day", () => {
    expect(campaignMembersCsvName("Choreo Labs was on the Nasdaq Tower!", new Date("2026-12-20T10:00:00Z"))).toBe(
      "amplify-post-choreo-labs-was-on-the-nasdaq-tower-2026-12-20.csv",
    );
    expect(campaignMembersCsvName("—", new Date("2026-12-20T10:00:00Z"))).toBe("amplify-post-post-2026-12-20.csv");
  });
});
