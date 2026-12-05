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
import { clipText } from "./clipText";

describe("clipText", () => {
  it("cuts to the length, and leaves shorter text alone", () => {
    expect(clipText("abcdef", 3)).toBe("abc");
    expect(clipText("abc", 3)).toBe("abc");
    expect(clipText("", 3)).toBe("");
  });

  it("never leaves half of a pair at the end", () => {
    expect(clipText("a😀b", 2)).toBe("a");
    expect(clipText("a😀b", 3)).toBe("a😀");
    expect(() => encodeURIComponent(clipText("a".repeat(299) + "😀", 300))).not.toThrow();
  });

  it("copes with a length of nothing", () => {
    expect(clipText("abc", 0)).toBe("");
  });
});
