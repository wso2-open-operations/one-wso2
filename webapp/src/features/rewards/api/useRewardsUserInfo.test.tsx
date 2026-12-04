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
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { me } from "../testing/fixtures";

const authedGet = vi.fn();
const env = vi.hoisted(() => ({
  signedIn: true,
  configured: true,
  flag: true,
  sub: { status: "ready", sub: "user-1" } as
    | { status: "loading" }
    | { status: "ready"; sub: string }
    | { status: "error"; message: string },
}));

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedGet: (...args: unknown[]) => authedGet(...args) };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: env.signedIn }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "access-token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: env.sub, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => env.flag }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => env.configured,
  rewardsServiceUrls: { me: "https://rewards.example/v1/users/me" },
}));

const { useRewardsUserInfo } = await import("./useRewardsUserInfo");
const { useRewardsBasis } = await import("./rewardsBasis");

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  authedGet.mockReset().mockResolvedValue(me());
  env.signedIn = true;
  env.configured = true;
  env.flag = true;
  env.sub = { status: "ready", sub: "user-1" };
});

describe("useRewardsUserInfo", () => {
  it("asks GET /users/me with the access token and returns the caller", async () => {
    const { result } = renderHook(() => useRewardsUserInfo(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(authedGet).toHaveBeenCalledWith("https://rewards.example/v1/users/me", "access-token");
    expect(result.current.data).toEqual(me());
  });

  // The query function asks only after `await getToken()`, so a check made straight after
  // renderHook runs before any request could have been sent and proves nothing. Each case
  // lets pending work settle first, and also asserts the query itself never left idle.
  const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

  it("asks nothing while the preview flag is off", async () => {
    env.flag = false;
    const { result } = renderHook(() => useRewardsUserInfo(), { wrapper });
    await settle();
    expect(result.current.fetchStatus).toBe("idle");
    expect(authedGet).not.toHaveBeenCalled();
  });

  it("asks nothing while the backend isn't configured", async () => {
    env.configured = false;
    const { result } = renderHook(() => useRewardsUserInfo(), { wrapper });
    await settle();
    expect(result.current.fetchStatus).toBe("idle");
    expect(authedGet).not.toHaveBeenCalled();
  });

  it("asks nothing before the signed-in subject is known", async () => {
    env.sub = { status: "loading" };
    renderHook(() => useRewardsUserInfo(), { wrapper });
    await settle();
    expect(authedGet).not.toHaveBeenCalled();
  });

  it("asks nothing when signed out", async () => {
    env.signedIn = false;
    const { result } = renderHook(() => useRewardsUserInfo(), { wrapper });
    await settle();
    expect(result.current.fetchStatus).toBe("idle");
    expect(authedGet).not.toHaveBeenCalled();
  });
});

describe("useRewardsBasis", () => {
  it("scopes every cache key to the signed-in subject", () => {
    const { result } = renderHook(() => useRewardsBasis(), { wrapper });
    expect(result.current.ready).toBe(true);
    expect(result.current.key("me")).toEqual(["rewards", "user-1", "me"]);
    expect(result.current.key("claims", { status: "WAITING" })).toEqual([
      "rewards",
      "user-1",
      "claims",
      { status: "WAITING" },
    ]);
  });

  it("is not ready, and keys carry no subject, until the subject resolves", () => {
    env.sub = { status: "loading" };
    const { result } = renderHook(() => useRewardsBasis(), { wrapper });
    expect(result.current.ready).toBe(false);
    expect(result.current.sub).toBeUndefined();
    expect(result.current.key("me")).toEqual(["rewards", undefined, "me"]);
  });

  // Each condition alone must hold the backend back, with every other one satisfied.
  it("is not ready while the preview flag is off", () => {
    env.flag = false;
    const { result } = renderHook(() => useRewardsBasis(), { wrapper });
    expect(result.current.ready).toBe(false);
  });

  it("is not ready while the backend isn't configured", () => {
    env.configured = false;
    const { result } = renderHook(() => useRewardsBasis(), { wrapper });
    expect(result.current.ready).toBe(false);
  });

  it("is not ready when signed out", () => {
    env.signedIn = false;
    const { result } = renderHook(() => useRewardsBasis(), { wrapper });
    expect(result.current.ready).toBe(false);
  });
});
