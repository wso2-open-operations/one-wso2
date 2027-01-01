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

import { describe, expect, it, vi } from "vitest";
import { dayStartSeconds, describeRetryOutcome, durationText, indexedAtText, localDateText, indexEverythingMessage, positiveCount, previewWindow, reindexFinishedMessage, reindexStartedMessage, STATUS_META, STATUS_ORDER, type IndexFailure, type IndexStatusPage } from "./smartSearchAdmin";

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
    items: Array.from({ length: 20 }, (_, i) => ({ contentId: i + 1, description: `C${i + 1}`, contentType: "slides", contentSubtype: null, contentLink: "", routePath: "", contentHidden: false, pageHidden: false, status: "not_started", failureReason: null, indexedAt: null })),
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

describe("durationText", () => {
  it("says minutes under an hour, and hours with the minutes left over", () => {
    expect(durationText(1)).toBe("1 minute");
    expect(durationText(45)).toBe("45 minutes");
    expect(durationText(60)).toBe("1 hour");
    expect(durationText(150)).toBe("2 hours 30 minutes");
    expect(durationText(61)).toBe("1 hour 1 minute");
  });

  it("never says less than a minute, and rounds a fraction", () => {
    expect(durationText(0)).toBe("1 minute");
    expect(durationText(0.2)).toBe("1 minute");
    expect(durationText(89.6)).toBe("1 hour 30 minutes");
  });
});

describe("what the admin is told about indexing everything again", () => {
  it("says how many items were started", () => {
    expect(reindexStartedMessage(1)).toMatch(/^Started! 1 item is being indexed in the background/);
    expect(reindexStartedMessage(40)).toMatch(/^Started! 40 items are being indexed in the background/);
  });

  it("says how it ended, and what to do about what failed", () => {
    expect(reindexFinishedMessage({ total: 40, done: 40, failed: 0, stopping: false })).toBe("Finished indexing everything again: 40 of 40 done.");
    expect(reindexFinishedMessage({ total: 40, done: 37, failed: 3, stopping: false })).toMatch(/^Finished indexing everything again: 37 of 40 done, 3 could not be finished\. .*taken out of search.*Unindexed Content.*Retry/);
    expect(reindexFinishedMessage({ total: 40, done: 37, failed: 3, stopping: false })).not.toMatch(/not reached/);
  });

  it("says how many were never reached, and that starting again does everything again", () => {
    expect(reindexFinishedMessage({ total: 40, done: 12, failed: 0, stopping: true })).toBe("Stopped indexing everything again: 12 of 40 done, 28 not reached. Starting it again indexes everything again.");
    expect(reindexFinishedMessage({ total: 40, done: 30, failed: 2, stopping: false })).toMatch(/30 of 40 done, 2 could not be finished, 8 not reached\..*Unindexed Content.*stopped early.*indexes everything again/);
  });
});

describe("the indexed date", () => {
  it("reads as a date and a time, in the viewer's own zone", () => {
    const text = indexedAtText(new Date(2027, 0, 2, 14, 5).getTime() / 1000);
    expect(text).toMatch(/2027/);
    expect(text).toMatch(/Jan/);
    expect(text).toMatch(/14|2/);
  });

  it("turns a typed day into the start of that day, and nothing into nothing", () => {
    expect(dayStartSeconds("2027-01-02")).toBe(new Date(2027, 0, 2).getTime() / 1000);
    expect(dayStartSeconds("2027-12-31")).toBe(new Date(2027, 11, 31).getTime() / 1000);
    expect(dayStartSeconds("")).toBeNull();
    expect(dayStartSeconds("2027-1-2")).toBeNull();
    expect(dayStartSeconds("nonsense")).toBeNull();
  });

  it("does not take a day that does not exist for the next month's", () => {
    expect(dayStartSeconds("2027-02-31")).toBeNull();
    expect(dayStartSeconds("2027-13-01")).toBeNull();
    expect(dayStartSeconds("2027-00-10")).toBeNull();
    expect(dayStartSeconds("2028-02-29")).not.toBeNull();
    expect(dayStartSeconds("2027-02-29")).toBeNull();
  });

  it("gives today and yesterday as the date box wants them", () => {
    // A fixed clock, so a run that crosses midnight cannot make it disagree with itself
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2027, 2, 1, 12, 0, 0));
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    expect(localDateText(0)).toBe(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
    const before = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    expect(localDateText(1)).toBe(`${before.getFullYear()}-${pad(before.getMonth() + 1)}-${pad(before.getDate())}`);
    expect(dayStartSeconds(localDateText(0))).toBeGreaterThan(dayStartSeconds(localDateText(1)) as number);
    vi.useRealTimers();
  });
});
