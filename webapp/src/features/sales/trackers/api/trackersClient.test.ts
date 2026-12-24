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
import type { Tracker } from "../types";

const get = vi.fn();
const post = vi.fn();
vi.mock("@api/http", () => ({
  authedGet: (...args: unknown[]) => get(...args),
  authedPost: (...args: unknown[]) => post(...args),
  authedPatch: vi.fn(),
  authedDelete: vi.fn(),
}));

import { echoServiceUrls } from "@config/apiConfig";
import { httpTrackersClient, normaliseTracker } from "./trackersClient";

// An older backend sends no scanPending.
const oldTracker = {
  id: 1,
  name: "Kong",
  type: "COMPETITOR",
  active: true,
  keywords: ["Kong"],
  exclusions: [],
  scope: "SHARED",
  mine: false,
  canEdit: false,
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
} as unknown as Tracker;

describe("trackers client", () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it("reads a missing scanPending as false and keeps a true one", () => {
    expect(normaliseTracker(oldTracker).scanPending).toBe(false);
    expect(normaliseTracker({ ...oldTracker, scanPending: true }).scanPending).toBe(true);
  });

  it("normalises the trackers of a call", async () => {
    const client = httpTrackersClient(async () => "token");
    get.mockResolvedValueOnce({
      meetingId: 7,
      trackers: [{ tracker: oldTracker, count: 1, keywords: [], mentions: [] }],
    });
    expect((await client.callTrackers(7)).trackers[0].tracker.scanPending).toBe(false);
  });

  it("normalises the list, a tracker's calls and a created tracker", async () => {
    const client = httpTrackersClient(async () => "token");
    get.mockResolvedValueOnce({ trackers: [oldTracker] });
    const list = await client.trackers();
    expect(list.trackers[0].scanPending).toBe(false);
    get.mockResolvedValueOnce({ tracker: { ...oldTracker, scanPending: true }, count: 0, calls: [] });
    const calls = await client.trackerCalls(1, { page: 0, pageSize: 10, owners: [], regions: [] });
    expect(calls.tracker.scanPending).toBe(true);
    post.mockResolvedValueOnce(oldTracker);
    const made = await client.create({ name: "Kong", type: "COMPETITOR", keywords: ["Kong"], scope: "SHARED" });
    expect(made.scanPending).toBe(false);
  });
});

describe("the URL of a tracker's calls", () => {
  const search = (params: { owners: string[]; regions: string[] }) => {
    const url = echoServiceUrls.trackerCalls(7, { page: 2, pageSize: 10, ...params });
    return new URL(url, "https://echo.example.com").searchParams;
  };

  it("holds the page and the size alone when no filter is picked", () => {
    const q = search({ owners: [], regions: [] });
    expect(q.get("page")).toBe("2");
    expect(q.get("pageSize")).toBe("10");
    expect(q.has("owner")).toBe(false);
    expect(q.has("region")).toBe(false);
  });

  it("repeats owner and region, once for each value", () => {
    const q = search({ owners: ["ann@example.com", "bob@example.com"], regions: ["EMEA", "APAC"] });
    expect(q.getAll("owner")).toEqual(["ann@example.com", "bob@example.com"]);
    expect(q.getAll("region")).toEqual(["EMEA", "APAC"]);
  });

  it("names the tracker in the path", () => {
    expect(echoServiceUrls.trackerCalls(7, { page: 0, pageSize: 10, owners: [], regions: [] })).toContain(
      "/trackers/7/calls?",
    );
  });
});
