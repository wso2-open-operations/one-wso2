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
import { onlineManager, QueryClient, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { RewardsApprovalClaim, RewardsApproveBody, RewardsRejectBody } from "@features/rewards/api/rewardsTypes";
import { approvalClaim } from "@features/rewards/testing/fixtures";

const authedPost = vi.fn();
const token = vi.hoisted(() => ({ get: vi.fn<() => Promise<string>>() }));

vi.mock("@api/http", async () => {
  const actual = await vi.importActual<typeof import("@api/http")>("@api/http");
  return { ...actual, authedPost: (...args: unknown[]) => authedPost(...args) };
});
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => token.get }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-1" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));

const { HttpError, RequestTimeoutError } = await import("@api/http");
const { RequestNotSentError, isLostAnswer } = await import("../util/decisionRules");
const { rewardsServiceUrls } = await import("@config/apiConfig");
const { useApproveClaim, useRejectClaim } = await import("./useDecisionMutations");

const URL = rewardsServiceUrls.approvalRejection("RW-0012");
const CLAIM_KEY = ["rewards", "user-1", "approvals", "claim", "RW-0012"];
const LIST_KEYS = [
  ["rewards", "user-1", "approvals", "mine", "", ""],
  ["rewards", "user-1", "approvals", "mine", "learning", ""],
  ["rewards", "user-1", "approvals", "waiting", "", ""],
  ["rewards", "user-1", "approvals", "decided", "", ""],
];

const body: RewardsRejectBody = { version: 1, reason: "Not job-related" };
const waiting = approvalClaim({ claimNo: "RW-0012" });
const rejected: RewardsApprovalClaim = {
  ...waiting,
  status: "REJECTED",
  canDecide: false,
  decision: { outcome: "REJECTED", reason: "Not job-related", byName: "Nimal Perera", at: "2027-02-06T12:00:00Z" },
};

/** A client with the claim and every list cached, kept fresh for a minute. */
function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
  client.setQueryData(CLAIM_KEY, waiting);
  for (const key of LIST_KEYS) client.setQueryData(key, { pages: [], pageParams: [] });
  return client;
}

function providerFor(client: QueryClient) {
  return function Provider({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

const isStale = (client: QueryClient, key: readonly unknown[]) => client.getQueryState(key)?.isInvalidated === true;

/** The claim as an open drawer holds it: an observer that asks the backend again when the claim is marked stale. */
function watchClaim(client: QueryClient, answer: () => Promise<unknown>) {
  const fetchClaim = vi.fn(answer);
  const observer = new QueryObserver(client, { queryKey: CLAIM_KEY, queryFn: fetchClaim, staleTime: 60_000 });
  const stop = observer.subscribe(() => {});
  return { fetchClaim, stop };
}

const refusal = (status: number, errorCode?: string, message = "words the server chose") =>
  new HttpError(URL, status, JSON.stringify({ message, errorCode }));

const reject = async (client: QueryClient) => {
  const { result } = renderHook(() => useRejectClaim("RW-0012"), { wrapper: providerFor(client) });
  await act(async () => {
    await result.current.mutateAsync(body).catch(() => undefined);
  });
  return result;
};

beforeEach(() => {
  token.get.mockReset().mockResolvedValue("access-token");
  authedPost.mockReset().mockResolvedValue(rejected);
});

/** What the access-token function can fail with, none of it before-send-proof by its looks. */
const TOKEN_FAILURES: readonly [string, () => unknown][] = [
  ["a missing token", () => new Error("No access_token available from Asgardeo")],
  ["an Asgardeo exception that is no Error", () => ({ name: "AsgardeoAuthException" })],
  ["a refresh that could not reach the identity provider", () => new TypeError("Failed to fetch")],
];

describe("useRejectClaim", () => {
  it("POSTs the version and the reason to the claim's rejection, and gives the claim back", async () => {
    const { result } = renderHook(() => useRejectClaim("RW-0012"), { wrapper: providerFor(seededClient()) });
    let answer: unknown;
    await act(async () => {
      answer = await result.current.mutateAsync({ version: 1, reason: "Not job-related" });
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/approvals\/claims\/RW-0012\/rejection$/),
      "access-token",
      { version: 1, reason: "Not job-related" },
    );
    expect(authedPost.mock.calls[0][0]).toBe(URL);
    expect(answer).toBe(rejected);
  });

  describe("when the claim was rejected", () => {
    it("seeds the claim's detail with the answer, which is the whole claim with its decision", async () => {
      const client = seededClient();
      await reject(client);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(rejected);
      // The answer stands for a read, so the claim is not asked for again.
      expect(isStale(client, CLAIM_KEY)).toBe(false);
    });

    it("seeds a detail that was not cached yet", async () => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
      await reject(client);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(rejected);
    });

    it("marks the three lists stale, whatever their filters", async () => {
      const client = seededClient();
      await reject(client);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
    });

    it("leaves what a rejection does not change alone", async () => {
      const client = seededClient();
      client.setQueryData(["rewards", "user-1", "catalog"], { launchDate: "2026-12-01" });
      client.setQueryData(["rewards", "user-1", "claims", "all"], { pages: [], pageParams: [] });
      await reject(client);
      expect(isStale(client, ["rewards", "user-1", "catalog"])).toBe(false);
      expect(isStale(client, ["rewards", "user-1", "claims", "all"])).toBe(false);
    });

    it("is not undone by a read of the claim that was already on its way with the claim as it was", async () => {
      const client = seededClient();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      // The drawer reads the claim again (the window got focus) before the rejection commits, and the read is slow.
      const { fetchClaim, stop } = watchClaim(client, async () => {
        await gate;
        return waiting;
      });
      void client.invalidateQueries({ queryKey: CLAIM_KEY });
      await waitFor(() => expect(fetchClaim).toHaveBeenCalledTimes(1));

      await reject(client);
      release();
      await act(async () => {
        await gate;
      });
      expect(client.getQueryData(CLAIM_KEY)).toEqual(rejected);
      stop();
    });

    it("asks again for the claim when the answer names none, so the drawer never keeps a Reject button", async () => {
      authedPost.mockReset().mockResolvedValue(null);
      const client = seededClient();
      await reject(client);
      expect(isStale(client, CLAIM_KEY)).toBe(true);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
    });

    it("settles only after the claim's own read, when the answer names none", async () => {
      authedPost.mockReset().mockResolvedValue(null);
      const client = seededClient();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const { fetchClaim, stop } = watchClaim(client, async () => {
        await gate;
        return rejected;
      });
      const { result } = renderHook(() => useRejectClaim("RW-0012"), { wrapper: providerFor(client) });
      let settled = false;
      act(() => {
        void result.current.mutateAsync(body).then(() => (settled = true));
      });
      await waitFor(() => expect(fetchClaim).toHaveBeenCalledTimes(1));
      expect(settled).toBe(false);
      expect(result.current.isPending).toBe(true);

      await act(async () => release());
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(client.getQueryData(CLAIM_KEY)).toEqual(rejected);
      stop();
    });
  });

  describe.each([
    ["409 already_decided", () => refusal(409, "already_decided", "This claim was already approved by Nimal Perera.")],
    ["409 claim_withdrawn", () => refusal(409, "claim_withdrawn")],
    ["409 state_conflict", () => refusal(409, "state_conflict")],
    ["404", () => new HttpError(URL, 404, JSON.stringify({ message: "The requested resource was not found!" }))],
  ])("when the claim is not what the reader opened (%s)", (_name, failure) => {
    it("marks the claim and the three lists stale, and does not seed anything", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededClient();
      const result = await reject(client);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(isStale(client, CLAIM_KEY)).toBe(true);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(waiting);
    });

    it("settles only after the claim is read again, so the drawer never keeps a stale Reject button", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededClient();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const { fetchClaim, stop } = watchClaim(client, async () => {
        await gate;
        return rejected;
      });
      const { result } = renderHook(() => useRejectClaim("RW-0012"), { wrapper: providerFor(client) });
      act(() => {
        void result.current.mutateAsync(body).catch(() => undefined);
      });
      // The claim is asked for, and the mutation waits for the answer.
      await waitFor(() => expect(fetchClaim).toHaveBeenCalledTimes(1));
      expect(result.current.isPending).toBe(true);
      expect(result.current.isError).toBe(false);

      await act(async () => release());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(client.getQueryData(CLAIM_KEY)).toEqual(rejected);
      stop();
    });
  });

  describe.each([
    ["400 reason_too_long", () => refusal(400, "reason_too_long")],
    ["400 reason_required", () => refusal(400, "reason_required")],
    ["403 own_claim", () => refusal(403, "own_claim")],
    ["409 with another code", () => refusal(409, "limit_reached")],
    ["503", () => new HttpError(URL, 503, "{}")],
    ["a lost connection", () => new TypeError("Failed to fetch")],
  ])("when it failed for another reason (%s)", (_name, failure) => {
    it("marks nothing stale and changes nothing", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededClient();
      const result = await reject(client);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(isStale(client, CLAIM_KEY)).toBe(false);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(false);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(waiting);
    });
  });

  it("does not retry a failed rejection", async () => {
    authedPost.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
    await reject(seededClient());
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("does not retry a refused one", async () => {
    authedPost.mockReset().mockRejectedValue(refusal(503));
    await reject(seededClient());
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("goes out at once when the browser is offline, and fails, instead of waiting for a connection", async () => {
    // A paused rejection keeps the dialog on "Rejecting…", which nothing can close, until the connection is back.
    onlineManager.setOnline(false);
    try {
      authedPost.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
      const { result } = renderHook(() => useRejectClaim("RW-0012"), { wrapper: providerFor(seededClient()) });
      act(() => result.current.mutate(body));
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.isPaused).toBe(false);
      expect(authedPost).toHaveBeenCalledTimes(1);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  describe.each(TOKEN_FAILURES)("when the access token could not be had (%s)", (_name, failure) => {
    it("sends nothing, and keeps the failure as one before the request was sent", async () => {
      token.get.mockRejectedValue(failure());
      const result = await reject(seededClient());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(authedPost).not.toHaveBeenCalled();
      expect(result.current.error).toBeInstanceOf(RequestNotSentError);
      expect(isLostAnswer(result.current.error)).toBe(false);
    });

    it("marks nothing stale and changes nothing", async () => {
      token.get.mockRejectedValue(failure());
      const client = seededClient();
      await reject(client);
      expect(isStale(client, CLAIM_KEY)).toBe(false);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(false);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(waiting);
    });
  });
});

describe("useApproveClaim", () => {
  const APPROVE_URL = rewardsServiceUrls.approvalApproval("RW-0012");
  const PAYOUT_KEYS = [
    ["rewards", "user-1", "admin", "payments", "all", ""],
    ["rewards", "user-1", "admin", "payments", "failed", "RW-0012"],
    ["rewards", "user-1", "admin", "treasury"],
  ];
  const approveBody: RewardsApproveBody = { version: 1 };
  const approvedNow: RewardsApprovalClaim = {
    ...waiting,
    status: "APPROVED",
    canDecide: false,
    version: 2,
    decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: "2027-02-06T12:00:00Z" },
    payment: { status: "PENDING", paidAt: null },
  };

  const approveRefusal = (status: number, errorCode?: string, message = "words the server chose") =>
    new HttpError(APPROVE_URL, status, JSON.stringify({ message, errorCode }));

  /** A client as `seededClient` makes one, with the payments' and the treasury's queries cached too. */
  function seededWithPayout(): QueryClient {
    const client = seededClient();
    for (const key of PAYOUT_KEYS) client.setQueryData(key, { items: [] });
    return client;
  }

  const approve = async (client: QueryClient) => {
    const { result } = renderHook(() => useApproveClaim("RW-0012"), { wrapper: providerFor(client) });
    await act(async () => {
      await result.current.mutateAsync(approveBody).catch(() => undefined);
    });
    return result;
  };

  beforeEach(() => {
    authedPost.mockReset().mockResolvedValue(approvedNow);
  });

  it("POSTs the version to the claim's approval, and gives the claim back", async () => {
    const { result } = renderHook(() => useApproveClaim("RW-0012"), { wrapper: providerFor(seededClient()) });
    let answer: unknown;
    await act(async () => {
      answer = await result.current.mutateAsync({ version: 1 });
    });
    expect(authedPost).toHaveBeenCalledTimes(1);
    expect(authedPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/approvals\/claims\/RW-0012\/approval$/),
      "access-token",
      { version: 1 },
    );
    expect(authedPost.mock.calls[0][0]).toBe(APPROVE_URL);
    expect(answer).toBe(approvedNow);
  });

  it("gives the call no timeout of its own: the browser's wait, the gateway's and the server's apply", async () => {
    await approve(seededClient());
    // `authedPost(url, token, body)`: no extra headers and no `timeoutMs`.
    expect(authedPost.mock.calls[0]).toHaveLength(3);
  });

  describe("when the claim was approved", () => {
    it("seeds the claim's detail with the answer, which is the whole claim with its decision and payment", async () => {
      const client = seededClient();
      await approve(client);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(approvedNow);
      // The answer stands for a read, so the claim is not asked for again.
      expect(isStale(client, CLAIM_KEY)).toBe(false);
    });

    it("seeds a detail that was not cached yet", async () => {
      const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } });
      await approve(client);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(approvedNow);
    });

    it("marks the three lists, the payments and the treasury stale", async () => {
      const client = seededWithPayout();
      await approve(client);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
      for (const key of PAYOUT_KEYS) expect(isStale(client, key)).toBe(true);
    });

    it("leaves what an approval does not change alone", async () => {
      const client = seededClient();
      client.setQueryData(["rewards", "user-1", "catalog"], { launchDate: "2026-12-01" });
      client.setQueryData(["rewards", "user-1", "claims", "all"], { pages: [], pageParams: [] });
      client.setQueryData(["rewards", "user-1", "admin", "catalog"], { categories: [] });
      await approve(client);
      expect(isStale(client, ["rewards", "user-1", "catalog"])).toBe(false);
      expect(isStale(client, ["rewards", "user-1", "claims", "all"])).toBe(false);
      expect(isStale(client, ["rewards", "user-1", "admin", "catalog"])).toBe(false);
    });

    it("is not undone by a read of the claim that was already on its way with the claim as it was", async () => {
      const client = seededClient();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      // The approval takes a while, and the drawer reads the claim again (the window got focus) while it does.
      const { fetchClaim, stop } = watchClaim(client, async () => {
        await gate;
        return waiting;
      });
      void client.invalidateQueries({ queryKey: CLAIM_KEY });
      await waitFor(() => expect(fetchClaim).toHaveBeenCalledTimes(1));

      await approve(client);
      release();
      await act(async () => {
        await gate;
      });
      expect(client.getQueryData(CLAIM_KEY)).toEqual(approvedNow);
      stop();
    });

    it("asks again for the claim when the answer names none, and settles after that read", async () => {
      authedPost.mockReset().mockResolvedValue(null);
      const client = seededClient();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const { fetchClaim, stop } = watchClaim(client, async () => {
        await gate;
        return approvedNow;
      });
      const { result } = renderHook(() => useApproveClaim("RW-0012"), { wrapper: providerFor(client) });
      let settled = false;
      act(() => {
        void result.current.mutateAsync(approveBody).then(() => (settled = true));
      });
      await waitFor(() => expect(fetchClaim).toHaveBeenCalledTimes(1));
      expect(settled).toBe(false);
      expect(result.current.isPending).toBe(true);

      await act(async () => release());
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(client.getQueryData(CLAIM_KEY)).toEqual(approvedNow);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
      stop();
    });
  });

  describe.each([
    [
      "409 already_decided",
      () => approveRefusal(409, "already_decided", "This claim was already rejected by Nimal Perera."),
    ],
    ["409 claim_withdrawn", () => approveRefusal(409, "claim_withdrawn")],
    ["409 state_conflict", () => approveRefusal(409, "state_conflict")],
    ["409 claimant_left (the backend rejected it: the employee has left)", () => approveRefusal(409, "claimant_left")],
    [
      "404",
      () => new HttpError(APPROVE_URL, 404, JSON.stringify({ message: "The requested resource was not found!" })),
    ],
  ])("when the claim is not what the reader opened (%s)", (_name, failure) => {
    it("marks the claim and the three lists stale, and does not seed anything", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededClient();
      const result = await approve(client);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(isStale(client, CLAIM_KEY)).toBe(true);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(waiting);
    });

    it("settles only after the claim is read again, so the drawer never keeps a stale Approve button", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededClient();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const { fetchClaim, stop } = watchClaim(client, async () => {
        await gate;
        return rejected;
      });
      const { result } = renderHook(() => useApproveClaim("RW-0012"), { wrapper: providerFor(client) });
      act(() => {
        void result.current.mutateAsync(approveBody).catch(() => undefined);
      });
      await waitFor(() => expect(fetchClaim).toHaveBeenCalledTimes(1));
      expect(result.current.isPending).toBe(true);
      expect(result.current.isError).toBe(false);

      await act(async () => release());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(client.getQueryData(CLAIM_KEY)).toEqual(rejected);
      stop();
    });
  });

  describe.each([
    ["a lost connection", () => new TypeError("Failed to fetch")],
    ["a request that gave up", () => new RequestTimeoutError(APPROVE_URL, 45_000)],
    ["a gateway timeout (504)", () => new HttpError(APPROVE_URL, 504, "<html>Gateway Timeout</html>")],
    ["a bad gateway (502)", () => new HttpError(APPROVE_URL, 502, "")],
    ["a connection reset at the gateway (503)", () => new HttpError(APPROVE_URL, 503, "upstream connect error")],
    ["a request timeout (408)", () => new HttpError(APPROVE_URL, 408, "")],
    ["a success the browser could not read (200)", () => new HttpError(APPROVE_URL, 200, "not json")],
  ])("when the answer never came, or could not be read (%s)", (_name, failure) => {
    it("may have been stored, so it marks the claim, the lists, the payments and the treasury stale", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededWithPayout();
      const result = await approve(client);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(isStale(client, CLAIM_KEY)).toBe(true);
      for (const key of LIST_KEYS) expect(isStale(client, key)).toBe(true);
      for (const key of PAYOUT_KEYS) expect(isStale(client, key)).toBe(true);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(waiting);
    });

    it("settles only after the claim is read again, so the drawer shows what became of it", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededClient();
      let release: () => void = () => {};
      const gate = new Promise<void>((resolve) => (release = resolve));
      const { fetchClaim, stop } = watchClaim(client, async () => {
        await gate;
        return approvedNow;
      });
      const { result } = renderHook(() => useApproveClaim("RW-0012"), { wrapper: providerFor(client) });
      act(() => {
        void result.current.mutateAsync(approveBody).catch(() => undefined);
      });
      await waitFor(() => expect(fetchClaim).toHaveBeenCalledTimes(1));
      expect(result.current.isPending).toBe(true);
      expect(result.current.isError).toBe(false);

      await act(async () => release());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(client.getQueryData(CLAIM_KEY)).toEqual(approvedNow);
      stop();
    });
  });

  describe.each([
    ["400", () => approveRefusal(400)],
    ["403 own_claim", () => approveRefusal(403, "own_claim")],
    ["409 with another code", () => approveRefusal(409, "limit_reached")],
    ["409 claimant_not_found (HR has no record of the employee)", () => approveRefusal(409, "claimant_not_found")],
    ["503 hr_unavailable (the backend's own, while HR is down)", () => approveRefusal(503, "hr_unavailable")],
    ["429", () => approveRefusal(429, "rate_limited")],
    ["500", () => approveRefusal(500)],
  ])("when it was refused for another reason (%s)", (_name, failure) => {
    it("marks nothing stale and changes nothing: no approval was stored", async () => {
      authedPost.mockReset().mockRejectedValue(failure());
      const client = seededWithPayout();
      const result = await approve(client);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(isStale(client, CLAIM_KEY)).toBe(false);
      for (const key of [...LIST_KEYS, ...PAYOUT_KEYS]) expect(isStale(client, key)).toBe(false);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(waiting);
    });
  });

  it("does not retry an approval that got no answer", async () => {
    authedPost.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
    await approve(seededClient());
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("does not retry a refused one", async () => {
    authedPost.mockReset().mockRejectedValue(approveRefusal(500));
    await approve(seededClient());
    expect(authedPost).toHaveBeenCalledTimes(1);
  });

  it("goes out at once when the browser is offline, and fails, instead of waiting for a connection", async () => {
    // A paused approval keeps the dialog on "Approving…", which nothing can close, until the connection is back.
    onlineManager.setOnline(false);
    try {
      authedPost.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
      const { result } = renderHook(() => useApproveClaim("RW-0012"), { wrapper: providerFor(seededClient()) });
      act(() => result.current.mutate(approveBody));
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.isPaused).toBe(false);
      expect(authedPost).toHaveBeenCalledTimes(1);
    } finally {
      onlineManager.setOnline(true);
    }
  });

  describe.each(TOKEN_FAILURES)("when the access token could not be had (%s)", (_name, failure) => {
    it("sends nothing, and is no lost answer: it is the ordinary failure, to be tried again", async () => {
      token.get.mockRejectedValue(failure());
      const result = await approve(seededWithPayout());
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(authedPost).not.toHaveBeenCalled();
      expect(result.current.error).toBeInstanceOf(RequestNotSentError);
      expect(isLostAnswer(result.current.error)).toBe(false);
    });

    it("marks nothing stale: no approval can have been stored", async () => {
      token.get.mockRejectedValue(failure());
      const client = seededWithPayout();
      const result = await approve(client);
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(isStale(client, CLAIM_KEY)).toBe(false);
      for (const key of [...LIST_KEYS, ...PAYOUT_KEYS]) expect(isStale(client, key)).toBe(false);
      expect(client.getQueryData(CLAIM_KEY)).toEqual(waiting);
    });
  });
});
