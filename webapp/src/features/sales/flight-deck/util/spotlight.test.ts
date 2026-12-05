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
import { initialsOf, siteOf } from "./spotlight";

describe("initialsOf", () => {
  it("takes up to three capitals from a name", () => {
    expect(initialsOf("Harbourline Bank")).toBe("HB");
    expect(initialsOf("Cobalt Retail Group")).toBe("CRG");
    expect(initialsOf("one two three four")).toBe("OTT");
    expect(initialsOf("  Lumen   Telecom ")).toBe("LT");
  });

  it("works for one word and for a name that starts with an emoji or accent", () => {
    expect(initialsOf("Acme")).toBe("A");
    expect(initialsOf("Élan Group")).toBe("ÉG");
    expect(initialsOf("🚀 Rocket")).toBe("🚀R");
    expect(initialsOf("🚀 🌟 Labs")).toBe("🚀🌟L");
    expect(initialsOf("🚀 🌟 🌍 Labs")).toBe("🚀🌟🌍");
    expect(initialsOf("🚀 🌟 Labs", 2)).toBe("🚀🌟");
    expect(initialsOf("Ada Lovelace Byron", 2)).toBe("AL");
  });

  it("is empty for a blank name", () => {
    expect(initialsOf("   ")).toBe("");
  });
});

describe("siteOf", () => {
  it("returns an https address and nothing else", () => {
    expect(siteOf({ websiteUrl: "https://example.com/stories" })).toBe("https://example.com/stories");
    expect(siteOf({ websiteUrl: "http://example.com" })).toBeNull();
    expect(siteOf({ websiteUrl: "javascript:alert(1)" })).toBeNull();
    expect(siteOf({ websiteUrl: "example.com" })).toBeNull();
    expect(siteOf({ websiteUrl: "" })).toBeNull();
  });
});
