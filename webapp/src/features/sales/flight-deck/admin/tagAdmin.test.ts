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
import { readTagInput, TAG_MAX_LENGTH, uniqueTags } from "./tagAdmin";

const existing = ["APIM", "Banking", "Case Studies"];

describe("readTagInput", () => {
  it("uses an existing tag, whatever the case or spacing it was typed in", () => {
    expect(readTagInput("APIM", existing)).toEqual({ kind: "existing", name: "APIM" });
    expect(readTagInput("apim", existing)).toEqual({ kind: "existing", name: "APIM" });
    expect(readTagInput("  banking ", existing)).toEqual({ kind: "existing", name: "Banking" });
    expect(readTagInput("case   studies", existing)).toEqual({ kind: "existing", name: "Case Studies" });
  });
  it("makes a new tag of any other name, tidied", () => {
    expect(readTagInput("  Open   Banking ", existing)).toEqual({ kind: "new", name: "Open Banking" });
    expect(readTagInput("Q&A (2026)", existing)).toEqual({ kind: "new", name: "Q&A (2026)" });
  });
  it("refuses an empty name, and one that is too long", () => {
    expect(readTagInput("   ", existing)).toMatchObject({ kind: "invalid", message: "A tag needs a name." });
    expect(readTagInput("x".repeat(TAG_MAX_LENGTH + 1), existing)).toMatchObject({ kind: "invalid" });
    expect(readTagInput("x".repeat(TAG_MAX_LENGTH), existing)).toMatchObject({ kind: "new" });
  });
  it("refuses a name that would split a content's tags or break an address", () => {
    for (const bad of ["a,b", "a/b", "a\\b", "a?b", "a#b", "100%"]) expect(readTagInput(bad, existing)).toMatchObject({ kind: "invalid", message: expect.stringMatching(/can't have a comma/) });
  });
  it("matches an existing tag even if its own name has an odd character, except a comma, which would split it in two", () => {
    expect(readTagInput("a/b", ["a/b"])).toEqual({ kind: "existing", name: "a/b" });
    expect(readTagInput("100%", ["100%"])).toEqual({ kind: "existing", name: "100%" });
    expect(readTagInput("a,b", ["a,b"])).toMatchObject({ kind: "invalid", message: expect.stringMatching(/can't have a comma/) });
  });
});

describe("uniqueTags", () => {
  it("drops repeats, whatever the case, keeping the first spelling and the order", () => {
    expect(uniqueTags(["APIM", "apim", "Banking", "APIM", "banking"])).toEqual(["APIM", "Banking"]);
    expect(uniqueTags([])).toEqual([]);
  });
});
