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
import { searchFromState, stateForSearch } from "./librarySearchState";

describe("the search a history entry holds", () => {
  it("is the search that was put there", () => {
    expect(searchFromState(stateForSearch({ tags: ["AI", "AFRICA"], text: "" }))).toEqual({ tags: ["AI", "AFRICA"], text: "" });
    expect(searchFromState(stateForSearch({ tags: [], text: "decks" }))).toEqual({ tags: [], text: "decks" });
  });

  it("is nothing for an entry without one", () => {
    for (const state of [null, undefined, {}, "text", 4, [], { other: 1 }, { librarySearch: null }, { librarySearch: "x" }]) expect(searchFromState(state)).toBeNull();
  });

  it("is nothing when it hasn't the shape of a search", () => {
    for (const bad of [{ tags: "AI", text: "" }, { tags: [1], text: "" }, { tags: [], text: 5 }, { text: "x" }, { tags: [] }]) {
      expect(searchFromState({ librarySearch: bad })).toBeNull();
    }
  });

  it("is nothing for a search with nothing in it", () => {
    expect(searchFromState({ librarySearch: { tags: [], text: "  " } })).toBeNull();
    expect(searchFromState({ librarySearch: { tags: [" ", ""], text: "" } })).toBeNull();
  });

  it("tidies what it holds: spaces trimmed, blank tags dropped, and sizes kept within what search accepts", () => {
    expect(searchFromState({ librarySearch: { tags: [" AI ", "", "Sales"], text: "  hi " } })).toEqual({ tags: ["AI", "Sales"], text: "hi" });
    expect(searchFromState({ librarySearch: { tags: Array.from({ length: 30 }, (_, i) => `t${i}`), text: "a".repeat(500) } })?.tags).toHaveLength(20);
    expect(searchFromState({ librarySearch: { tags: [], text: "a".repeat(500) } })?.text).toHaveLength(300);
  });
});
