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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HttpError } from "@api/http";
import { useEnrichBackfill, useSaveIndustryPrefix } from "./useIsacAdmin";

const m = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), put: vi.fn(), del: vi.fn() }));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isIsacBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: m.post,
  authedGet: m.get,
  authedPut: m.put,
  authedDelete: m.del,
}));

let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
const OPTS = { entity: "leads" as const, sources: ["apollo"], count: 50 };
const isStart = (url: string) => url.endsWith("/enrichment-backfill/run");

beforeEach(() => {
  qc = new QueryClient();
  m.post.mockReset();
  m.get.mockReset();
});

async function run(untilDone: boolean, onBusy = vi.fn()) {
  const { result } = renderHook(() => useEnrichBackfill(onBusy), { wrapper });
  await act(async () => {
    await result.current.start({ ...OPTS, untilDone });
  });
  return result;
}

describe("the enrichment backfill", () => {
  it("runs one batch and stops, without starting another", async () => {
    m.post.mockResolvedValue({ status: "started", run_id: "r1", selected: 50 });
    m.get.mockResolvedValue({ status: "done", ok: 48, failed: 1, ineligible: 1, done: 50, total: 50 });
    const result = await run(false);
    expect(result.current.info).toContain("You can leave this page.");
    expect(m.post).toHaveBeenCalledTimes(1);
    expect(m.post).toHaveBeenCalledWith(expect.stringContaining("/enrichment-backfill/run"), "token", { entity: "leads", sources: ["apollo"], count: 50 });
    expect(result.current).toMatchObject({ running: false, batches: 1, tally: { ok: 48, failed: 1, ineligible: 1 }, error: null });
  });

  it("keeps going until ISAC has nothing left, adding up every batch", async () => {
    m.post
      .mockResolvedValueOnce({ status: "started", run_id: "r1", selected: 50 })
      .mockResolvedValueOnce({ status: "started", run_id: "r2", selected: 20 })
      .mockResolvedValueOnce({ status: "empty", selected: 0, message: "All done." });
    m.get.mockResolvedValueOnce({ status: "done", ok: 50 }).mockResolvedValueOnce({ status: "done", ok: 20 });
    const result = await run(true);
    expect(m.post.mock.calls.filter(([url]) => isStart(url))).toHaveLength(3);
    expect(result.current).toMatchObject({ running: false, batches: 2, tally: { ok: 70 }, info: "All done." });
  });

  it("stops the loop when a batch doesn't finish cleanly", async () => {
    m.post.mockResolvedValue({ status: "started", run_id: "r1", selected: 50 });
    m.get.mockResolvedValue({ status: "failed", error: "Apollo down" });
    const result = await run(true);
    expect(m.post).toHaveBeenCalledTimes(1);
    expect(result.current).toMatchObject({ running: false, batches: 1 });
  });

  it("watches a run already in progress instead of failing", async () => {
    m.post.mockRejectedValue(new HttpError("/run", 409, JSON.stringify({ detail: "running" })));
    const onBusy = vi.fn();
    const result = await run(false, onBusy);
    expect(onBusy).toHaveBeenCalled();
    expect(result.current.info).toBe("An enrichment run is already in progress. Watching it.");
    expect(result.current.error).toBeNull();
  });

  it("reports any other failure, with ISAC's reason, and never retries", async () => {
    m.post.mockRejectedValue(new HttpError("/run", 500, JSON.stringify({ detail: "Database unavailable" })));
    const result = await run(true);
    expect(m.post).toHaveBeenCalledTimes(1);
    expect(result.current.error).toContain("Database unavailable");
  });

  it("cancels a batch Stop caught while it was still being started", async () => {
    let accept: (v: unknown) => void = () => undefined;
    m.post.mockImplementation((url: string) => (isStart(url) ? new Promise((r) => (accept = r)) : Promise.resolve({})));
    m.get.mockResolvedValue({ status: "cancelled", ok: 2 });
    const { result } = renderHook(() => useEnrichBackfill(vi.fn()), { wrapper });
    let started: Promise<void> = Promise.resolve();
    act(() => {
      started = result.current.start({ ...OPTS, untilDone: true });
    });
    await act(async () => {
      await result.current.stop();
    });
    expect(m.post).toHaveBeenCalledTimes(1);
    await act(async () => {
      accept({ status: "started", run_id: "r9", selected: 50 });
      await started;
    });
    expect(m.post).toHaveBeenCalledWith(expect.stringContaining("/enrichment-backfill/r9/cancel"), "token", {});
    expect(m.post.mock.calls.filter(([url]) => isStart(url))).toHaveLength(1);
  });

  it("says when the cancel failed, starts no more, and lets Stop retry it", async () => {
    let finish: (v: unknown) => void = () => undefined;
    let cancels = 0;
    m.post.mockImplementation(async (url: string) => {
      if (isStart(url)) return { status: "started", run_id: "r1", selected: 50 };
      cancels += 1;
      if (cancels === 1) throw new HttpError(url, 502, JSON.stringify({ detail: "Gateway timeout" }));
      return {};
    });
    m.get.mockImplementation(() => new Promise((r) => (finish = r)));
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { result } = renderHook(() => useEnrichBackfill(vi.fn()), { wrapper });
    let started: Promise<void> = Promise.resolve();
    act(() => {
      started = result.current.start({ ...OPTS, untilDone: true });
    });
    await vi.waitFor(() => expect(m.get).toHaveBeenCalled());
    expect(result.current.info).toContain("Keep this page open");
    await act(async () => {
      await result.current.stop();
    });
    expect(result.current.cancelError).toContain("Gateway timeout");
    expect(errors).toHaveBeenCalled();
    await act(async () => {
      await result.current.stop();
    });
    expect(result.current.cancelError).toBeNull();
    await act(async () => {
      finish({ status: "done", ok: 50 });
      await started;
    });
    expect(m.post.mock.calls.filter(([url]) => isStart(url))).toHaveLength(1);
    expect(result.current.entity).toBe("leads");
    errors.mockRestore();
  });

  it("cancels the batch in flight when stopped, and starts no more", async () => {
    let finish: (v: unknown) => void = () => undefined;
    m.post.mockImplementation(async (url: string) => (isStart(url) ? { status: "started", run_id: "r1", selected: 50 } : {}));
    m.get.mockImplementation(() => new Promise((r) => (finish = r)));
    const { result } = renderHook(() => useEnrichBackfill(vi.fn()), { wrapper });
    let started: Promise<void> = Promise.resolve();
    act(() => {
      started = result.current.start({ ...OPTS, untilDone: true });
    });
    await vi.waitFor(() => expect(m.get).toHaveBeenCalled());
    await act(async () => {
      await result.current.stop();
    });
    expect(m.post).toHaveBeenCalledWith(expect.stringContaining("/enrichment-backfill/r1/cancel"), "token", {});
    await act(async () => {
      finish({ status: "done", ok: 10 });
      await started;
    });
    expect(m.post.mock.calls.filter(([url]) => isStart(url))).toHaveLength(1);
    expect(result.current.running).toBe(false);
  });
});

describe("saving an industry prefix", () => {
  it("PUTs the industry, DELETEs when unmapping, and refetches the mapping and search", async () => {
    m.put.mockResolvedValue(null);
    m.del.mockResolvedValue(undefined);
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const { result } = renderHook(() => useSaveIndustryPrefix(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ prefix: "3361", industry: "Automotive" });
    });
    expect(m.put).toHaveBeenCalledWith(expect.stringMatching(/\/prefixes\/3361$/), "token", { industry: "Automotive" });
    expect(m.del).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.mutateAsync({ prefix: "33", industry: null });
    });
    expect(m.del).toHaveBeenCalledWith(expect.stringMatching(/\/prefixes\/33$/), "token");
    expect(m.put).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["isac", "admin", "industry"] });
  });
});
