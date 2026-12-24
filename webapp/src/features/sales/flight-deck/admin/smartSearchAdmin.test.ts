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
import { describeRetryOutcome, indexEverythingMessage, positiveCount, previewWindow, STATUS_META, STATUS_ORDER, type IndexFailure, type IndexStatusPage } from "./smartSearchAdmin";

const failure = (contentId: number, updatedOn: string, errorMessage = "Couldn't read it"): IndexFailure => ({ contentId, description: `C${contentId}`, contentLink: "https://example.com", routePath: "/p", errorMessage, updatedOn, contentHidden: false, pageHidden: false });

describe("describeRetryOutcome", () => {
  it("says no failure so far when the content isn't in the list, which is an answer", () => {
    expect(describeRetryOutcome([failure(2, "2026-11-30 10:00:00")], 1, "2026-11-30 09:00:00")).toEqual({ message: "No failure so far - this content is indexed or still being indexed. If it fails, it will show up here.", resolved: true });
  });
  it("says it failed again, with why, when its failure has a new time", () => {
    expect(describeRetryOutcome([failure(1, "2026-11-30 10:05:00", "Not shared")], 1, "2026-11-30 10:00:00")).toEqual({ message: "This still failed to index: Not shared", resolved: true });
  });
  it("is not an answer yet when the old failure is still the one listed", () => {
    expect(describeRetryOutcome([failure(1, "2026-11-30 10:00:00")], 1, "2026-11-30 10:00:00")).toEqual({ message: "", resolved: false });
  });
  it("treats a failure with no earlier time as new", () => {
    expect(describeRetryOutcome([failure(1, "2026-11-30 10:00:00")], 1, undefined).resolved).toBe(true);
  });
});

describe("previewWindow", () => {
  const page = (over: Partial<IndexStatusPage> = {}): IndexStatusPage => ({
    items: Array.from({ length: 20 }, (_, i) => ({ contentId: i + 1, description: `C${i + 1}`, contentType: "slides", contentSubtype: null, contentLink: "", routePath: "", contentHidden: false, pageHidden: false, status: "not_started", failureReason: null })),
    page: 1,
    totalPages: 5,
    totalCount: 100,
    countIsApproximate: false,
    running: false,
    ...over,
  });
  it("cuts the totals to the maximum", () => {
    const w = previewWindow(page(), 30, 20);
    expect(w.totalCount).toBe(30);
    expect(w.totalPages).toBe(2);
    expect(w.items).toHaveLength(20);
  });
  it("cuts the last page to what is left of the maximum", () => {
    const w = previewWindow(page({ page: 2 }), 30, 20);
    expect(w.page).toBe(2);
    expect(w.items).toHaveLength(10);
  });
  it("brings a page beyond the end back to the last one, and never cuts below zero items", () => {
    const w = previewWindow(page({ page: 5 }), 30, 20);
    expect(w.page).toBe(2);
    expect(previewWindow(page({ items: [] }), 5, 20).items).toEqual([]);
  });
  it("keeps everything when the maximum is bigger than what there is", () => {
    const all = page();
    const w = previewWindow({ ...all, items: all.items.slice(0, 12), totalCount: 12, totalPages: 1 }, 50, 20);
    expect(w.totalCount).toBe(12);
    expect(w.items).toHaveLength(12);
  });
  it("keeps the other facts about the list", () => {
    expect(previewWindow(page({ countIsApproximate: true, running: true }), 30, 20)).toMatchObject({ countIsApproximate: true, running: true });
  });
});

describe("positiveCount", () => {
  it("is empty for nothing or a non-number, and at least 1 otherwise, whole", () => {
    expect(positiveCount("")).toBe("");
    expect(positiveCount("  ")).toBe("");
    expect(positiveCount("abc")).toBe("");
    expect(positiveCount("0")).toBe("1");
    expect(positiveCount("-5")).toBe("1");
    expect(positiveCount("Infinity")).toBe("");
    expect(positiveCount("-Infinity")).toBe("");
    expect(positiveCount("1e999")).toBe("");
    expect(positiveCount("1e21")).toBe(String(Number.MAX_SAFE_INTEGER));
    expect(positiveCount("7")).toBe("7");
    expect(positiveCount("7.9")).toBe("7");
  });
});

describe("indexEverythingMessage", () => {
  it("says what was started, for indexing and for retrying, with and without a maximum", () => {
    expect(indexEverythingMessage(true, false, "")).toMatch(/^Started! We'll index everything matching these filters/);
    expect(indexEverythingMessage(true, false, "25")).toMatch(/index up to 25 items/);
    expect(indexEverythingMessage(true, true, "")).toMatch(/retry every failed item/);
    expect(indexEverythingMessage(true, true, "25")).toMatch(/retry up to 25 failed items/);
  });
  it("says a run is already going when none was started", () => {
    expect(indexEverythingMessage(false, false, "")).toMatch(/already in progress/);
  });
});

describe("the statuses", () => {
  it("names and colours every one, in order", () => {
    expect(STATUS_ORDER).toEqual(["not_started", "queued", "in_progress", "indexed", "failed"]);
    expect(STATUS_ORDER.map((s) => STATUS_META[s].label)).toEqual(["Not started", "Queued", "In progress", "Indexed", "Failed"]);
  });
});
