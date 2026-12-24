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

import type { DashboardCampaignMember } from "../api/amplifyTypes";
import { csvCell } from "./pastLeaderboard";

const yesNo = (v: boolean) => (v ? "yes" : "no");

/**
 * Post detail's people as CSV, in the order shown: who reposted (and with comments), reacted and commented on the
 * post, and LinkedIn's counts on their own repost (blank when not measured). Spreadsheet formulas are neutralised.
 */
export function campaignMembersCsv(rows: readonly { member: DashboardCampaignMember; name: string }[]): string {
  const lines = [
    [
      "name",
      "email",
      "reposted",
      "withComments",
      "reacted",
      "commented",
      "likesOnRepost",
      "commentsOnRepost",
      "resharesOfRepost",
      "impressionsOfRepost",
      "membersReached",
      "measuredOn",
      "repostUrl",
    ].join(","),
  ];
  for (const { member: m, name } of rows) {
    const p = m.shareMetrics ?? null;
    lines.push(
      [
        name,
        m.email ?? "",
        yesNo(m.action != null),
        m.action ? yesNo(m.withComments) : "",
        yesNo(m.reacted),
        yesNo(m.commented),
        p?.reactions,
        p?.comments,
        p?.reshares,
        p?.impressions,
        p?.membersReached,
        p?.measuredOn,
        m.linkedinUrl ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

/** "amplify-post-choreo-labs-on-the-nasdaq-tower-2026-12-20.csv": the post's title as a slug, and the day. */
export function campaignMembersCsvName(title: string, on: Date): string {
  const slug =
    title
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60)
      .replace(/-+$/, "") || "post";
  return `amplify-post-${slug}-${on.toISOString().slice(0, 10)}.csv`;
}
