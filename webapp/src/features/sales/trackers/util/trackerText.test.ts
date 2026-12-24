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
import type { TrackerMention } from "../types";
import { countBySide, filterByKeyword, filterBySide, markKeywords } from "./trackerText";

const mention = (over: Partial<TrackerMention>): TrackerMention => ({
  transcriptName: "t1",
  line: 1,
  speaker: "Jane",
  authorRole: "CUSTOMER",
  text: "",
  offsetSeconds: 0,
  keywords: [],
  ...over,
});

describe("markKeywords", () => {
  it("marks keywords in any case and the pieces join back to the line", () => {
    const text = "We use KONG, and kong again.";
    const parts = markKeywords(text, ["Kong"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["KONG", "kong"]);
    expect(parts.map((p) => p.text).join("")).toBe(text);
  });

  it("marks the longest keyword as one stretch", () => {
    const parts = markKeywords("Is Kong Gateway priced per node?", ["Kong", "Kong Gateway"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["Kong Gateway"]);
  });

  it("leaves a keyword inside a longer word plain, as the backend does not match it", () => {
    const parts = markKeywords("Kongsberg is a town.", ["Kong"]);
    expect(parts).toEqual([{ text: "Kongsberg is a town.", match: false }]);
  });

  it("marks the plural of a single-word keyword", () => {
    const parts = markKeywords("Our APIs and the API gateways, plus boxes.", ["API", "box"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["APIs", "API", "boxes"]);
  });

  it("does not mark an occurrence inside an exclusion phrase", () => {
    const text = "Hong Kong office, but Kong is the rival.";
    const parts = markKeywords(text, ["Kong"], ["Hong Kong"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["Kong"]);
    expect(parts.map((p) => p.text).join("")).toBe(text);
    expect(parts.find((p) => p.match)?.text).toBe("Kong");
    expect(parts.slice(0, 1)[0]).toEqual({ text: "Hong Kong office, but ", match: false });
  });

  it("marks keywords that overlap without one holding the other, as one stretch", () => {
    const text = "We run WSO2 API Manager today";
    const parts = markKeywords(text, ["WSO2 API", "API Manager"]);
    expect(parts).toEqual([
      { text: "We run ", match: false },
      { text: "WSO2 API Manager", match: true },
      { text: " today", match: false },
    ]);
  });

  it("merges an overlap outside an exclusion, and drops a keyword inside one", () => {
    const text = "Hong Kong, then Kong Gateway Pro";
    const parts = markKeywords(text, ["Kong", "Kong Gateway", "Gateway Pro"], ["Hong Kong"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["Kong Gateway Pro"]);
    expect(parts.map((p) => p.text).join("")).toBe(text);
    const inside = markKeywords("Hong Kong Gateway", ["Kong Gateway"], ["Hong Kong Gateway"]);
    expect(inside).toEqual([{ text: "Hong Kong Gateway", match: false }]);
  });

  it("keeps keywords that only sit side by side as separate stretches", () => {
    const parts = markKeywords("C++ C++", ["C++"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["C++", "C++"]);
  });

  it("takes a letter with an accent as part of a word, on either side", () => {
    const marked = (text: string) => markKeywords(text, ["café"]).filter((p) => p.match).map((p) => p.text);
    expect(marked("un café, s'il vous plaît")).toEqual(["café"]);
    expect(marked("écaféz")).toEqual([]);
    expect(marked("caféine")).toEqual([]);
  });

  it("finds exclusion phrases that overlap, and marks only the keyword outside them", () => {
    const parts = markKeywords("New York City; City.", ["City"], ["New York", "York City"]);
    expect(parts.filter((p) => p.match)).toHaveLength(1);
    expect(parts.map((p) => p.text).join("")).toBe("New York City; City.");
    // The one that is marked is the last, which no exclusion covers.
    expect(parts.at(-2)).toEqual({ text: "City", match: true });
  });

  it("marks a keyword that begins or ends with a symbol", () => {
    const parts = markKeywords("We write C++ and Node.js.", ["C++", "Node.js"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["C++", "Node.js"]);
  });

  it("takes regular expression characters as the characters they are", () => {
    const parts = markKeywords("price (usd) is high", ["(usd)"]);
    expect(parts.filter((p) => p.match).map((p) => p.text)).toEqual(["(usd)"]);
  });

  it("returns the whole line when there is nothing to mark", () => {
    expect(markKeywords("Hello there", [])).toEqual([{ text: "Hello there", match: false }]);
    expect(markKeywords("", ["Kong"])).toEqual([{ text: "", match: false }]);
  });
});

describe("filters", () => {
  const list = [
    mention({ line: 1, authorRole: "CUSTOMER", keywords: ["Kong"] }),
    mention({ line: 2, authorRole: "WSO2", keywords: ["Kong Gateway"] }),
    mention({ line: 3, authorRole: "UNKNOWN", keywords: ["Kong"] }),
  ];

  it("by side keeps one side, or everyone", () => {
    expect(filterBySide(list, "ALL")).toHaveLength(3);
    expect(filterBySide(list, "CUSTOMER").map((m) => m.line)).toEqual([1]);
    expect(filterBySide(list, "WSO2").map((m) => m.line)).toEqual([2]);
  });

  it("by side keeps the mentions whose side is unknown", () => {
    expect(filterBySide(list, "UNKNOWN").map((m) => m.line)).toEqual([3]);
  });

  it("counts each side, the total being their sum", () => {
    const counts = countBySide([...list, mention({ line: 4, authorRole: "UNKNOWN" })]);
    expect(counts).toEqual({ ALL: 4, CUSTOMER: 1, WSO2: 1, UNKNOWN: 2 });
    expect(counts.CUSTOMER + counts.WSO2 + counts.UNKNOWN).toBe(counts.ALL);
  });

  it("by keyword keeps the lines that hold it, or all when none is picked", () => {
    expect(filterByKeyword(list, null)).toHaveLength(3);
    expect(filterByKeyword(list, "Kong").map((m) => m.line)).toEqual([1, 3]);
    expect(filterByKeyword(list, "Nope")).toEqual([]);
  });
});
