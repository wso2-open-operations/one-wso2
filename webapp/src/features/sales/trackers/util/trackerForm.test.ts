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
import {
  MAX_EXCLUSIONS,
  MAX_KEYWORD_LENGTH,
  MAX_KEYWORDS,
  MAX_NAME_LENGTH,
  parseKeywords,
  trackerErrors,
} from "./trackerForm";

describe("parseKeywords", () => {
  it("splits on lines, trims, and drops repeats in any case", () => {
    expect(parseKeywords("Kong\n kong \nKong  Gateway\nKonnect\n\n")).toEqual(["Kong", "Kong Gateway", "Konnect"]);
  });
  it("keeps a comma or a semicolon inside a phrase", () => {
    expect(parseKeywords("Acme, Inc.\nR;D")).toEqual(["Acme, Inc.", "R;D"]);
  });
  it("gives back what it was opened with: join then parse is lossless", () => {
    const phrases = ["Acme, Inc.", "Kong Gateway", "Konnect"];
    expect(parseKeywords(phrases.join("\n"))).toEqual(phrases);
  });
  it("is empty for nothing", () => {
    expect(parseKeywords("  \n \n ")).toEqual([]);
  });
});

describe("trackerErrors", () => {
  it("passes a good draft", () => {
    expect(trackerErrors({ name: "Kong", keywords: "Kong\nKong Gateway" })).toEqual({});
  });
  it("wants a name and a keyword", () => {
    expect(trackerErrors({ name: "  ", keywords: "" })).toEqual({
      name: "Give it a name.",
      keywords: "Add at least one keyword.",
    });
  });
  it("refuses too many keywords, a too short one and one with no letter or digit", () => {
    const many = Array.from({ length: 21 }, (_, i) => `word${i}`).join("\n");
    expect(trackerErrors({ name: "x", keywords: many }).keywords).toMatch(/at most 20/);
    expect(trackerErrors({ name: "x", keywords: "a" }).keywords).toMatch(/"a" is not a keyword/);
    expect(trackerErrors({ name: "x", keywords: "--" }).keywords).toMatch(/"--" is not a keyword/);
  });
  it("holds exclusions to the same length and to ten", () => {
    expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: "Hong Kong" })).toEqual({});
    expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: "a" }).exclusions).toMatch(
      /"a" is not an exclusion/,
    );
    const many = Array.from({ length: 11 }, (_, i) => `phrase ${i}`).join("\n");
    expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: many }).exclusions).toMatch(/at most 10/);
  });
  it("accepts a keyword with a symbol among letters", () => {
    expect(trackerErrors({ name: "x", keywords: "C++" })).toEqual({});
  });

  describe("at each limit", () => {
    const lines = (n: number, make: (i: number) => string) => Array.from({ length: n }, (_, i) => make(i)).join("\n");

    it("takes a name of the longest length and refuses one character more", () => {
      expect(trackerErrors({ name: "n".repeat(MAX_NAME_LENGTH), keywords: "Kong" }).name).toBeUndefined();
      expect(trackerErrors({ name: "n".repeat(MAX_NAME_LENGTH + 1), keywords: "Kong" }).name).toMatch(/at most 80/);
    });
    it("measures the name after the spaces around it are trimmed", () => {
      const padded = ` ${"n".repeat(MAX_NAME_LENGTH)}`;
      expect(padded.length).toBe(MAX_NAME_LENGTH + 1);
      expect(trackerErrors({ name: padded, keywords: "Kong" }).name).toBeUndefined();
    });
    it("takes the most keywords and refuses one more", () => {
      const keywords = (n: number) => lines(n, (i) => `word${i}`);
      expect(trackerErrors({ name: "x", keywords: keywords(MAX_KEYWORDS) }).keywords).toBeUndefined();
      expect(trackerErrors({ name: "x", keywords: keywords(MAX_KEYWORDS + 1) }).keywords).toMatch(/at most 20/);
    });
    it("takes a keyword of the longest length and refuses one character more", () => {
      expect(trackerErrors({ name: "x", keywords: "k".repeat(MAX_KEYWORD_LENGTH) }).keywords).toBeUndefined();
      expect(trackerErrors({ name: "x", keywords: "k".repeat(MAX_KEYWORD_LENGTH + 1) }).keywords).toMatch(
        /is not a keyword/,
      );
    });
    it("takes the most exclusions and refuses one more", () => {
      const exclusions = (n: number) => lines(n, (i) => `phrase ${i}`);
      expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: exclusions(MAX_EXCLUSIONS) }).exclusions)
        .toBeUndefined();
      expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: exclusions(MAX_EXCLUSIONS + 1) }).exclusions)
        .toMatch(/at most 10/);
    });
    it("takes an exclusion of the longest length and refuses one character more", () => {
      const phrase = (n: number) => "p".repeat(n);
      expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: phrase(MAX_KEYWORD_LENGTH) }).exclusions)
        .toBeUndefined();
      expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: phrase(MAX_KEYWORD_LENGTH + 1) }).exclusions)
        .toMatch(/is not an exclusion/);
    });
  });
});
