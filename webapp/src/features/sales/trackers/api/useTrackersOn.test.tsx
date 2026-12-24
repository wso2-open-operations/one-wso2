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

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setSalesPreviewMembership } from "@config/salesPreview";

vi.mock("@config/apiConfig", () => ({ isEchoBackendConfigured: () => true }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-under-test" }, retry: vi.fn() }),
  foldIdentityError: () => null,
}));

import { callTrackersRefetchInterval, CALL_PENDING_REFETCH_MS, useTrackersOn } from "./useTrackers";
import type { CallTrackers } from "../types";

describe("callTrackersRefetchInterval", () => {
  const call = (pending: boolean[]): CallTrackers => ({
    meetingId: 7,
    trackers: pending.map((scanPending, i) => ({
      tracker: { id: i + 1, scanPending } as CallTrackers["trackers"][number]["tracker"],
      count: 0,
      keywords: [],
      mentions: [],
    })),
  });

  it("looks again every few seconds while any tracker is still being checked", () => {
    expect(callTrackersRefetchInterval(call([false, true]))).toBe(CALL_PENDING_REFETCH_MS);
  });

  it("stops when none is, or when there is no answer yet", () => {
    expect(callTrackersRefetchInterval(call([false]))).toBe(false);
    expect(callTrackersRefetchInterval(call([]))).toBe(false);
    expect(callTrackersRefetchInterval(undefined)).toBe(false);
  });
});

describe("useTrackersOn", () => {
  const saved = window.config;
  const setFlag = (value: boolean | "preview" | undefined) => {
    window.config = { ...(saved ?? {}), ONE_WSO2_PREVIEW_FEATURES: { smartTrackers: value } } as Window["config"];
  };
  beforeEach(() => setSalesPreviewMembership(null));
  afterEach(() => {
    window.config = saved;
    setSalesPreviewMembership(null);
  });

  it("is on for everyone when the flag is true", () => {
    setFlag(true);
    setSalesPreviewMembership({ sub: "user-under-test", member: false });
    expect(renderHook(() => useTrackersOn()).result.current).toBe(true);
  });

  it("is off when the flag is off or unset", () => {
    setFlag(false);
    expect(renderHook(() => useTrackersOn()).result.current).toBe(false);
    setFlag(undefined);
    expect(renderHook(() => useTrackersOn()).result.current).toBe(false);
  });

  it("with preview, is on for a member only, and follows the membership once it is known", () => {
    setFlag("preview");
    const { result } = renderHook(() => useTrackersOn());
    expect(result.current).toBe(false);
    act(() => setSalesPreviewMembership({ sub: "user-under-test", member: true }));
    expect(result.current).toBe(true);
    act(() => setSalesPreviewMembership({ sub: "user-under-test", member: false }));
    expect(result.current).toBe(false);
  });
});
