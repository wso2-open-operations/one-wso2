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
import { oldPageTarget, oldScreenTarget } from "./oldAddresses";

describe("old Pitstop screens", () => {
  it("go to the same screen in Flight Deck", () => {
    expect(oldScreenTarget("/my-board", "")).toBe("/sales/flight-deck/board");
    expect(oldScreenTarget("/search", "?query=ai")).toBe("/sales/flight-deck/library");
    expect(oldScreenTarget("/analytics-dashboard", "")).toBe("/sales/admin-panel/insights");
    expect(oldScreenTarget("/report", "")).toBe("/sales/admin-panel/flight-deck-editor");
    expect(oldScreenTarget("/smart-search-unindexed", "")).toBe("/sales/admin-panel/smart-search-index");
    expect(oldScreenTarget("/smart-search-backfill", "")).toBe("/sales/admin-panel/smart-search-index");
  });

  it("ignore a trailing slash and the letter case", () => {
    expect(oldScreenTarget("/My-Board/", "")).toBe("/sales/flight-deck/board");
    expect(oldScreenTarget("/SEARCH", "")).toBe("/sales/flight-deck/library");
  });

  it("send a quiz link into My Board without the quiz", () => {
    expect(oldScreenTarget("/my-board", "?quizId=3")).toBe("/sales/flight-deck/board");
  });

  it("send Ask Sales on with its question, trimmed to what it accepts", () => {
    expect(oldScreenTarget("/smart-search", "?q=pricing%20terms")).toBe("/sales/flight-deck/search?q=pricing%20terms");
    expect(oldScreenTarget("/smart-search-poc", "")).toBe("/sales/flight-deck/search");
    expect(oldScreenTarget("/sales/library", "?q=pricing")).toBe("/sales/flight-deck/search?q=pricing");
    expect(oldScreenTarget("/smart-search", `?q=${"a".repeat(400)}`)).toBe(`/sales/flight-deck/search?q=${"a".repeat(300)}`);
    // 299 letters and an emoji: cutting at 300 would leave half the emoji, which can't be put in an address.
    expect(oldScreenTarget("/smart-search", `?q=${"a".repeat(299)}${encodeURIComponent("😀")}`)).toBe(`/sales/flight-deck/search?q=${"a".repeat(299)}`);
    expect(oldScreenTarget("/smart-search", `?q=${"a".repeat(298)}${encodeURIComponent("😀")}`)).toBe(`/sales/flight-deck/search?q=${"a".repeat(298)}${encodeURIComponent("😀")}`);
  });

  it("leave alone what has no equivalent, and what isn't an old screen", () => {
    for (const path of ["/quiz-admin", "/vertical/a/b", "/products", "/", "/sales/flight-deck", "/my-board-extra"]) expect(oldScreenTarget(path, "")).toBeNull();
  });
});

describe("old Pitstop pages", () => {
  it("go to that page in Flight Deck", () => {
    expect(oldPageTarget("/products/api", "")).toBe("/sales/flight-deck/library/page?path=%2Fproducts%2Fapi");
  });

  it("keep the item an email names, in its section", () => {
    expect(oldPageTarget("/sales-plays/eqsp/ai-qsp", "?sectionId=321&contentId=891")).toBe("/sales/flight-deck/library/page?path=%2Fsales-plays%2Feqsp%2Fai-qsp&contentId=891&sectionId=321");
  });

  it("keep an item with no section, as a tile has none", () => {
    expect(oldPageTarget("/products", "?contentId=7")).toBe("/sales/flight-deck/library/page?path=%2Fproducts&contentId=7");
    expect(oldPageTarget("/products", "?sectionId=&contentId=7")).toBe("/sales/flight-deck/library/page?path=%2Fproducts&contentId=7");
  });

  it("drop ids that aren't ids, rather than pass them on", () => {
    expect(oldPageTarget("/products", "?sectionId=x&contentId=-4")).toBe("/sales/flight-deck/library/page?path=%2Fproducts");
    expect(oldPageTarget("/products", "?sectionId=12")).toBe("/sales/flight-deck/library/page?path=%2Fproducts");
    expect(oldPageTarget("/products", "?contentId=7&sectionId=abc")).toBe("/sales/flight-deck/library/page?path=%2Fproducts&contentId=7");
  });
});
