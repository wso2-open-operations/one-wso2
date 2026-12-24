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

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider, type QueryKey } from "@tanstack/react-query";

// Every write succeeds; what's checked is which screens' copies each change marks stale.
vi.mock("@api/http", () => ({
  authedGet: vi.fn(),
  authedPost: vi.fn(async () => ({ results: [] })),
  authedPatch: vi.fn(async () => null),
  authedPut: vi.fn(async () => null),
  authedDelete: vi.fn(async () => null),
  defaultQueryRetry: false,
  HttpError: class extends Error {},
}));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@config/apiConfig", () => ({
  parBackendUrl: "https://par.example.com",
  parServiceUrls: new Proxy({}, { get: (_target, name) => (...args: unknown[]) => `/${String(name)}/${args.join("/")}` }),
}));
vi.mock("@features/my/util/digiopsHeaders", () => ({ digiopsHeaders: () => ({}) }));

const { useRequestReviewers, useOfferToReview, useSubmitReview } = await import("./usePar360");
const {
  useSaveParRating,
  useCreateParCycle,
  useUpdateParCycle,
  usePostAdminQuotaGroups,
  useRestoreRejectedReview,
  useSendLeadership360Requests,
  useSyncEmployee,
} = await import("./useParMutations");
const { useLeadRatingUpdate, useRefreshAfterRatingUpdates } = await import("./useLeadRatingUpdate");
const { useSubmitReviewForm } = await import("./useReview360");
const { useShareSelfReview } = await import("./useSelfReview");

// What each kind of change must refresh, written out here rather than taken from refreshParViews.ts: a screen's copy
// dropped from a list there then fails a test here.
const REQUEST_VIEWS = [
  "par-360-reviewers",
  "par-360-review-requests",
  "par-360-review",
  "par-review-form",
  "par-admin-rejected-reviews",
  "par-admin-l360-requests",
  "par-team-details",
  "par-additional-reports",
  "par-report-levels",
];
const PAR_VIEWS = [
  "par-teams",
  "par-team-details",
  "par-additional-reports",
  "par-report-levels",
  "par-admin-teams",
  "par-admin-all-ratings",
];
const CYCLE_VIEWS = [
  "par-admin-cycles",
  "par-cycles-open",
  "par-cycles-closed",
  "par-all-closed-cycles",
  "leadership360-current-survey",
  "leadership360-surveys",
];
const PARTICIPANT_VIEWS = ["par-admin-participants", "par-360-participants", "par-admin-l360-requests"];
const QUOTA_VIEWS = [
  "par-admin-special-rating-groups",
  "par-admin-quota-groups",
  "par-special-rating-allocations",
  "par-teams",
  "par-admin-teams",
];

const CYCLE = 7;
const OTHER_CYCLE = 8;
const ANA = "ana@example.com";
const CARA = "cara@example.com";
// Admin View's Employee PAR Summary: one employee's PAR in every cycle, so keyed by address alone.
const summaryOf = (who: string): QueryKey => ["par-admin-employee-summary", who];

const cycleScoped = [
  ...REQUEST_VIEWS,
  ...PAR_VIEWS,
  ...PARTICIPANT_VIEWS,
  ...QUOTA_VIEWS,
  "par-rating",
  "par-360-review",
  "par-review-form",
  "par-self-review",
  "par-admin-rejected-reviews",
];
// Copies no change here may refresh: the global settings, and the lead's AI summary suggestion (an AI call each time).
const untouched: QueryKey[] = [["par-admin-global-config"], ["par-lead-360-suggestion", CYCLE, ANA]];

let qc: QueryClient;
const key = (view: string, cycle: number, who = ANA): QueryKey => [view, cycle, who];
const stale = (k: QueryKey) => qc.getQueryState(k)?.isInvalidated ?? false;
const staleViews = (cycle: number) => cycleScoped.filter((view) => stale(key(view, cycle)));
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
const hook = <T,>(use: () => T) => renderHook(use, { wrapper }).result.current;

beforeEach(() => {
  qc = new QueryClient();
  for (const view of cycleScoped) {
    qc.setQueryData(key(view, CYCLE), {});
    qc.setQueryData(key(view, OTHER_CYCLE), {});
  }
  for (const view of CYCLE_VIEWS) qc.setQueryData([view, "any"], {});
  qc.setQueryData(["leadership360-my-feedback", 3], {});
  for (const k of untouched) qc.setQueryData(k, {});
  qc.setQueryData(summaryOf(ANA), []);
  qc.setQueryData(summaryOf(CARA), []);
});

const sorted = (list: readonly string[]) => [...new Set(list)].sort();

function expectOnlyThisCycle(expected: readonly string[]) {
  expect(sorted(staleViews(CYCLE))).toEqual(sorted(expected));
  expect(staleViews(OTHER_CYCLE)).toEqual([]);
  for (const k of untouched) expect(stale(k)).toBe(false);
}

describe("a change to 360° requests refreshes every screen's copy of the cycle's requests", () => {
  const requestViews = REQUEST_VIEWS;

  it("after a lead or employee asks reviewers", async () => {
    await hook(() => useRequestReviewers(CYCLE, ANA)).mutateAsync({ reviewerEmails: ["ben@example.com"] } as never);
    expectOnlyThisCycle(requestViews);
  });

  it("after a reviewer offers feedback", async () => {
    await hook(() => useOfferToReview(CYCLE, "ben@example.com")).mutateAsync({ employeeEmail: ANA });
    expectOnlyThisCycle(requestViews);
  });

  it("after a PAR admin restores a declined request", async () => {
    await hook(() => useRestoreRejectedReview(CYCLE)).mutateAsync({ employeeEmail: ANA, reviewerEmail: "ben@example.com" });
    expectOnlyThisCycle([...requestViews, "par-admin-rejected-reviews"]);
  });

  it("after a PAR admin sends Leadership 360° requests", async () => {
    await hook(() => useSendLeadership360Requests(CYCLE)).mutateAsync([{ leaderEmail: ANA, reviewerEmails: [] }]);
    expectOnlyThisCycle(requestViews);
  });

  it("after a reviewer submits or declines a review, with their Leadership 360° drafts", async () => {
    await hook(() => useSubmitReview(CYCLE)).mutateAsync({
      employeeWorkEmail: ANA,
      payload: {} as never,
    });
    expect(sorted(staleViews(CYCLE))).toEqual(sorted([...requestViews, "par-360-review"]));
    // A reviewer's request lists in every cycle, as before: the side menu keeps its copy under cycle 0 while the 360°
    // window is closed, and the reviewer's email isn't among this change's details.
    expect(staleViews(OTHER_CYCLE)).toEqual(["par-360-review-requests"]);
    expect(stale(["leadership360-my-feedback", 3])).toBe(true);
    for (const k of untouched) expect(stale(k)).toBe(false);
  });

  it("after a reviewer submits a PAR 2.0 360° form", async () => {
    await hook(() => useSubmitReviewForm(CYCLE, ANA)).mutateAsync({});
    expectOnlyThisCycle([...requestViews, "par-review-form"]);
  });
});

describe("a change to PARs refreshes the employee's PAR and every screen's copy of the cycle's PARs", () => {
  const parViews = [...PAR_VIEWS, "par-rating"];

  it("after a lead or PAR admin updates a PAR", async () => {
    await hook(() => useLeadRatingUpdate(CYCLE)).mutateAsync({ employeeEmail: ANA, parRatingId: 1, payload: {} });
    expectOnlyThisCycle(parViews);
  });

  it("including that employee's Employee PAR Summary, and no one else's", async () => {
    await hook(() => useLeadRatingUpdate(CYCLE)).mutateAsync({ employeeEmail: ANA, parRatingId: 1, payload: {} });
    expect(stale(summaryOf(ANA))).toBe(true);
    expect(stale(summaryOf(CARA))).toBe(false);
  });

  it("not yet when a bulk update asks to refresh once at the end, then for everyone it updated", async () => {
    await hook(() => useLeadRatingUpdate(CYCLE)).mutateAsync({
      employeeEmail: ANA,
      parRatingId: 1,
      payload: {},
      refreshLater: true,
    });
    expectOnlyThisCycle([]);
    await hook(() => useRefreshAfterRatingUpdates(CYCLE))([ANA, "ben@example.com"]);
    expectOnlyThisCycle(parViews);
    expect(stale(key("par-rating", CYCLE, "ben@example.com"))).toBe(false); // not cached, so nothing to mark
  });

  it("after a save on a PAR, such as a lead's F2F status", async () => {
    await hook(() => useSaveParRating(CYCLE, ANA)).mutateAsync({ parRatingId: 1 });
    expectOnlyThisCycle(parViews);
  });

  it("after an employee shares their self-review", async () => {
    await hook(() => useShareSelfReview(CYCLE, ANA)).mutateAsync();
    expectOnlyThisCycle([...parViews, "par-self-review"]);
  });
});

describe("other changes", () => {
  it("a synced employee refreshes the cycle's PARs, their own, and who is in the cycle", async () => {
    await hook(() => useSyncEmployee(CYCLE)).mutateAsync(ANA);
    expectOnlyThisCycle([...PAR_VIEWS, ...PARTICIPANT_VIEWS, "par-rating"]);
    expect(stale(summaryOf(ANA))).toBe(true);
    expect(stale(summaryOf(CARA))).toBe(false);
  });

  it("new quota groups refresh the groups, each lead's quotas and the slots left", async () => {
    await hook(() => usePostAdminQuotaGroups(CYCLE)).mutateAsync({ parSpecialRatingGroups: [], specialRatingQuotas: [] });
    expectOnlyThisCycle(QUOTA_VIEWS);
  });

  it.each([
    ["created", () => hook(() => useCreateParCycle()).mutateAsync({} as never)],
    ["changed", () => hook(() => useUpdateParCycle(CYCLE)).mutateAsync({} as never)],
  ])("a cycle %s refreshes the cycles and, in every cycle, the PARs and who is in it", async (_what, change) => {
    await change();
    for (const view of CYCLE_VIEWS) expect(stale([view, "any"])).toBe(true);
    const everyCycle = sorted([...PAR_VIEWS, ...PARTICIPANT_VIEWS, "par-rating"]);
    expect(sorted(staleViews(CYCLE))).toEqual(everyCycle);
    expect(sorted(staleViews(OTHER_CYCLE))).toEqual(everyCycle);
    // Every summary shows the cycles' names, dates and status.
    expect(stale(summaryOf(ANA))).toBe(true);
    expect(stale(summaryOf(CARA))).toBe(true);
    for (const k of untouched) expect(stale(k)).toBe(false);
  });
});
