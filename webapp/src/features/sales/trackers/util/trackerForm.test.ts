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
import { parseKeywords, trackerErrors } from "./trackerForm";

describe("parseKeywords", () => {
  it("splits on lines, commas and semicolons, trims, and drops repeats in any case", () => {
    expect(parseKeywords("Kong\n kong ,Kong  Gateway;Konnect\n\n")).toEqual(["Kong", "Kong Gateway", "Konnect"]);
  });
  it("is empty for nothing", () => {
    expect(parseKeywords("  \n , ")).toEqual([]);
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
    expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: "a" }).exclusions).toMatch(/"a" is not an exclusion/);
    const many = Array.from({ length: 11 }, (_, i) => `phrase ${i}`).join("\n");
    expect(trackerErrors({ name: "x", keywords: "Kong", exclusions: many }).exclusions).toMatch(/at most 10/);
  });
  it("accepts a keyword with a symbol among letters", () => {
    expect(trackerErrors({ name: "x", keywords: "C++" })).toEqual({});
  });
});
