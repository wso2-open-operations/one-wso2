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
import { countryLabel, namedCountry } from "./countryLabel";

const countries = [
  { code: "LK", name: "Sri Lanka" },
  { code: "US", name: "US" },
  { code: "UAE", name: "uae" },
];

describe("countryLabel", () => {
  it("names a hiring country, with its code", () => {
    expect(countryLabel("LK", countries)).toBe("Sri Lanka (LK)");
  });

  it("shows only the code when the location is named by its code", () => {
    expect(countryLabel("US", countries)).toBe("US");
    expect(countryLabel("UAE", countries)).toBe("UAE");
  });

  it("shows only the code for a country that isn't a hiring location", () => {
    expect(countryLabel("PL", countries)).toBe("PL");
  });

  it("shows only the code until the countries are known", () => {
    expect(countryLabel("LK", undefined)).toBe("LK");
  });
});

describe("namedCountry", () => {
  it("shows a country's name with its code", () => {
    expect(namedCountry("LK", " Sri Lanka ")).toBe("Sri Lanka (LK)");
  });

  it("shows only the code when there is no name, or the name is the code", () => {
    expect(namedCountry("AR", null)).toBe("AR");
    expect(namedCountry("AR", undefined)).toBe("AR");
    expect(namedCountry("AR", "  ")).toBe("AR");
    expect(namedCountry("US", "us")).toBe("US");
  });
});
