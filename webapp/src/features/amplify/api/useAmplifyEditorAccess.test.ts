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
import {
  AMPLIFY_ADMIN_ITEM_ID,
  AMPLIFY_PAST_LEADERBOARDS_ITEM_ID,
  AMPLIFY_CURRENT_POSTS_ITEM_ID,
  AMPLIFY_NEW_POST_ITEM_ID,
  AMPLIFY_POINTS_ITEM_ID,
  AMPLIFY_REVIEW_ITEM_ID,
} from "@constants/perspectives";
import { AMPLIFY_DASHBOARD_ITEM_IDS } from "@constants/perspectives";
import type { AmplifyMe } from "./amplifyTypes";
import { amplifyEditorVisibility, amplifyVisibility, hasAmplifyGrant } from "./useAmplifyEditorAccess";

const retry = () => undefined;

describe("amplifyEditorVisibility", () => {
  it("shows New Post and Current Posts to an editor", () => {
    const v = amplifyEditorVisibility({ hasAccess: true, isResolving: false, retry });
    expect(v.canSee(AMPLIFY_NEW_POST_ITEM_ID)).toBe(true);
    expect(v.canSee(AMPLIFY_CURRENT_POSTS_ITEM_ID)).toBe(true);
  });

  it("hides them from everyone else", () => {
    const v = amplifyEditorVisibility({ hasAccess: false, isResolving: false, retry });
    expect(v.canSee(AMPLIFY_NEW_POST_ITEM_ID)).toBe(false);
    expect(v.canSee(AMPLIFY_CURRENT_POSTS_ITEM_ID)).toBe(false);
  });

  it("fails closed while /me is loading", () => {
    const v = amplifyEditorVisibility({ hasAccess: true, isResolving: true, retry });
    expect(v.canSee(AMPLIFY_NEW_POST_ITEM_ID)).toBe(false);
    expect(v.resolving).toBe(true);
  });

  it("answers only for the rows it claims", () => {
    const v = amplifyEditorVisibility({ hasAccess: true, isResolving: false, retry });
    expect(v.canSee("amplify-celebrate")).toBe(false);
  });
});

describe("hasAmplifyGrant", () => {
  const me = (grants: AmplifyMe["grants"]): AmplifyMe => ({
    employee: { employeeId: "e-1", email: "e@wso2.com", displayName: "E" },
    roles: [],
    grants,
    capabilities: [],
    linkedin: { status: "NOT_CONNECTED" },
    config: { linkedinOrgUrn: "", privacyNoticeUrl: "", campaignLinkOrigins: [] },
  });

  it("answers from GET /me grants, not group names", () => {
    expect(hasAmplifyGrant(me(["EMPLOYEE", "CAN_CAMPAIGN"]), "CAN_CAMPAIGN")).toBe(true);
    expect(hasAmplifyGrant(me(["EMPLOYEE", "CAN_CAMPAIGN"]), "CAN_DASHBOARD")).toBe(false);
    expect(hasAmplifyGrant(me(["EMPLOYEE"]), "CAN_CAMPAIGN")).toBe(false);
  });

  it("fails closed with no answer yet", () => {
    expect(hasAmplifyGrant(undefined, "CAN_DASHBOARD")).toBe(false);
  });
});

describe("amplifyVisibility", () => {
  const yes = { hasAccess: true, isResolving: false, retry };
  const no = { hasAccess: false, isResolving: false, retry };
  const resolving = { hasAccess: true, isResolving: true, retry };
  const noPo = { review: no, points: no, admin: no };

  it("shows the Dashboarding boards to a dashboard role and not New Post to an SLT", () => {
    const v = amplifyVisibility(no, yes, noPo);
    for (const id of AMPLIFY_DASHBOARD_ITEM_IDS) expect(v.canSee(id)).toBe(true);
    expect(v.canSee(AMPLIFY_NEW_POST_ITEM_ID)).toBe(false);
  });

  it("hides every board from a plain employee", () => {
    const v = amplifyVisibility(no, no, noPo);
    for (const id of AMPLIFY_DASHBOARD_ITEM_IDS) expect(v.canSee(id)).toBe(false);
  });

  it("keeps the editor rows on their own gate", () => {
    const v = amplifyVisibility(yes, no, noPo);
    expect(v.canSee(AMPLIFY_NEW_POST_ITEM_ID)).toBe(true);
    for (const id of AMPLIFY_DASHBOARD_ITEM_IDS) expect(v.canSee(id)).toBe(false);
  });

  it("fails closed while /me is loading", () => {
    const v = amplifyVisibility(resolving, resolving, noPo);
    for (const id of AMPLIFY_DASHBOARD_ITEM_IDS) expect(v.canSee(id)).toBe(false);
    expect(v.resolving).toBe(true);
  });

  it("shows each PO screen only to its own grant", () => {
    const reviewer = amplifyVisibility(no, no, { review: yes, points: no, admin: no });
    expect(reviewer.canSee(AMPLIFY_REVIEW_ITEM_ID)).toBe(true);
    expect(reviewer.canSee(AMPLIFY_POINTS_ITEM_ID)).toBe(false);
    expect(reviewer.canSee(AMPLIFY_ADMIN_ITEM_ID)).toBe(false);

    const corrector = amplifyVisibility(no, no, { review: no, points: yes, admin: no });
    expect(corrector.canSee(AMPLIFY_POINTS_ITEM_ID)).toBe(true);
    expect(corrector.canSee(AMPLIFY_REVIEW_ITEM_ID)).toBe(false);

    const admin = amplifyVisibility(no, no, { review: no, points: no, admin: yes });
    expect(admin.canSee(AMPLIFY_ADMIN_ITEM_ID)).toBe(true);
    expect(admin.canSee(AMPLIFY_REVIEW_ITEM_ID)).toBe(false);
  });

  it("hides every PO screen from a plain employee", () => {
    const v = amplifyVisibility(no, no, noPo);
    for (const id of [AMPLIFY_REVIEW_ITEM_ID, AMPLIFY_POINTS_ITEM_ID, AMPLIFY_ADMIN_ITEM_ID]) {
      expect(v.canSee(id)).toBe(false);
    }
  });

  it("holds the PO screens back, and reports resolving, while /me loads", () => {
    const v = amplifyVisibility(no, no, { review: resolving, points: resolving, admin: resolving });
    expect(v.canSee(AMPLIFY_REVIEW_ITEM_ID)).toBe(false);
    expect(v.canSee(AMPLIFY_POINTS_ITEM_ID)).toBe(false);
    expect(v.canSee(AMPLIFY_ADMIN_ITEM_ID)).toBe(false);
    expect(v.resolving).toBe(true);
  });

  it("doesn't let a PO grant open the editor or dashboard rows", () => {
    const v = amplifyVisibility(no, no, { review: yes, points: yes, admin: yes });
    expect(v.canSee(AMPLIFY_NEW_POST_ITEM_ID)).toBe(false);
    for (const id of AMPLIFY_DASHBOARD_ITEM_IDS) expect(v.canSee(id)).toBe(false);
  });
});

describe("amplifyVisibility, Past Leaderboards", () => {
  const none = { hasAccess: false, isResolving: false, retry };
  const yes = { hasAccess: true, isResolving: false, retry };
  const nonePo = { review: none, points: none, admin: none };
  const allPo = { review: yes, points: yes, admin: yes };

  it("shows Past Leaderboards to a CAN_ADMIN holder only", () => {
    expect(amplifyVisibility(none, none, nonePo, yes).canSee(AMPLIFY_PAST_LEADERBOARDS_ITEM_ID)).toBe(true);
    expect(amplifyVisibility(yes, yes, allPo, none).canSee(AMPLIFY_PAST_LEADERBOARDS_ITEM_ID)).toBe(false);
    expect(amplifyVisibility(yes, yes, allPo).canSee(AMPLIFY_PAST_LEADERBOARDS_ITEM_ID)).toBe(false);
  });

  it("fails closed while the CAN_ADMIN check is resolving", () => {
    const v = amplifyVisibility(none, none, nonePo, { hasAccess: true, isResolving: true, retry });
    expect(v.canSee(AMPLIFY_PAST_LEADERBOARDS_ITEM_ID)).toBe(false);
    expect(v.resolving).toBe(true);
  });

  it("doesn't open the other Amplify rows to a CAN_ADMIN holder without those grants", () => {
    const v = amplifyVisibility(none, none, nonePo, yes);
    for (const id of AMPLIFY_DASHBOARD_ITEM_IDS) expect(v.canSee(id)).toBe(false);
    expect(v.canSee(AMPLIFY_ADMIN_ITEM_ID)).toBe(false);
  });
});
