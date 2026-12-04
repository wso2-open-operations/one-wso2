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

import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The gate decides only while the Engagement App backend URL is set; set it before the app code loads, as config.js does.
// NetSuite and CSM are each restricted to one group, as other-apps.js may set it.
vi.hoisted(() => {
  window.config = {
    ...(window.config ?? {}),
    ONE_WSO2_ENGAGEMENT_APP_BACKEND_URL: "https://engagement.example.test",
    ONE_WSO2_OTHER_APP_GROUPS: { netsuite: ["finance-team"], csm: ["cs-team"] },
  } as Window["config"];
});

// The person's token groups.
const identity = vi.hoisted(() => ({
  current: { ready: true, groups: [] as string[], error: undefined as string | undefined, retry: () => undefined },
}));
vi.mock("@hooks/useAsgardeoGroups", () => ({ useAsgardeoGroups: () => identity.current }));

const userInfo = vi.hoisted(() => ({
  calls: [] as boolean[],
  result: { data: undefined, isError: false } as { data: unknown; isError: boolean },
}));
vi.mock("@features/finance/engagement-app/api/useEngagementUserInfo", () => ({
  useEngagementUserInfo: (enabled: boolean) => {
    userInfo.calls.push(enabled);
    return userInfo.result;
  },
}));

import { ENGAGEMENT_ITEM } from "@constants/engagementApps";
import { CSM_DIRECTORY_ENTRY_ID } from "./directoryCatalog";
import { useSearchScreenGate } from "./useSearchScreenGate";

// What /user-info answers for someone who may open Engagements (Allocations privilege 3, ALLOC.CUSTOMER_LIST).
const allowed = { email: "finance@example.test", allocations: { privileges: [3] }, travel: { privileges: [] } };

describe("useSearchScreenGate", () => {
  beforeEach(() => {
    userInfo.calls = [];
    userInfo.result = { data: undefined, isError: false };
    identity.current = { ready: true, groups: [], error: undefined, retry: () => undefined };
  });

  it("keeps Engagement App screens out until /user-info answers, then follows the answer", () => {
    const { result, rerender } = renderHook(() => useSearchScreenGate(true));
    expect(result.current(ENGAGEMENT_ITEM.engagements)).toBe(false);
    userInfo.result = { data: allowed, isError: false };
    rerender();
    expect(result.current(ENGAGEMENT_ITEM.engagements)).toBe(true);
  });

  it("keeps them out when /user-info failed", () => {
    userInfo.result = { data: allowed, isError: true };
    const { result } = renderHook(() => useSearchScreenGate(true));
    expect(result.current(ENGAGEMENT_ITEM.engagements)).toBe(false);
  });

  it("does not ask /user-info while there is nothing to search", () => {
    renderHook(() => useSearchScreenGate(false));
    expect(userInfo.calls.every((enabled) => !enabled)).toBe(true);
  });

  it("leaves every other screen to the usual rules", () => {
    const { result } = renderHook(() => useSearchScreenGate(true));
    expect(result.current("finance-cc-new")).toBeUndefined();
  });

  it("shows a linked app restricted to some groups only to their members", () => {
    identity.current = { ...identity.current, groups: ["everyone"] };
    const { result, rerender } = renderHook(() => useSearchScreenGate(true));
    expect(result.current("other-app-netsuite")).toBe(false);
    identity.current = { ...identity.current, groups: ["everyone", "finance-team"] };
    rerender();
    expect(result.current("other-app-netsuite")).toBe(true);
  });

  it("keeps a restricted linked app out while the groups are read, and when they can't be", () => {
    identity.current = { ...identity.current, ready: false, groups: ["finance-team"] };
    const { result, rerender } = renderHook(() => useSearchScreenGate(true));
    expect(result.current("other-app-netsuite")).toBe(false);
    identity.current = { ...identity.current, ready: true, error: "Couldn't read your group memberships." };
    rerender();
    expect(result.current("other-app-netsuite")).toBe(false);
  });

  it("gives CSM's own search entry the csm app's groups", () => {
    const { result, rerender } = renderHook(() => useSearchScreenGate(true));
    expect(result.current(CSM_DIRECTORY_ENTRY_ID)).toBe(false);
    identity.current = { ...identity.current, groups: ["cs-team"] };
    rerender();
    expect(result.current(CSM_DIRECTORY_ENTRY_ID)).toBe(true);
  });

  it("leaves a linked app with no groups to the usual rules", () => {
    const { result } = renderHook(() => useSearchScreenGate(true));
    expect(result.current("other-app-salesforce")).toBeUndefined();
  });
});
