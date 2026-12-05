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
import { deepLinkFrom } from "./deepLink";

const link = (query: string) => deepLinkFrom(new URLSearchParams(query));

describe("the item a page address points at", () => {
  it("reads the content and its section", () => {
    expect(link("path=/products&sectionId=12&contentId=345")).toEqual({ sectionId: 12, contentId: 345 });
  });

  it("allows a missing section, as for a tile on the page itself", () => {
    expect(link("contentId=345")).toEqual({ sectionId: null, contentId: 345 });
    expect(link("sectionId=&contentId=345")).toEqual({ sectionId: null, contentId: 345 });
  });

  it("is nothing without a content id", () => {
    expect(link("path=/products")).toBeNull();
    expect(link("sectionId=12")).toBeNull();
    expect(link("contentId=")).toBeNull();
  });

  it("takes only plain positive whole numbers as ids", () => {
    for (const bad of ["abc", "0", "-5", "1.5", "1e3", "12abc", " ", "0x10", "99999999999", "1 2", "٣"]) {
      expect(link(`contentId=${encodeURIComponent(bad)}`)).toBeNull();
    }
    expect(link("contentId=7&sectionId=-1")).toEqual({ sectionId: null, contentId: 7 });
    expect(link("contentId=7&sectionId=abc")).toEqual({ sectionId: null, contentId: 7 });
  });

  it("trims spaces around a number, and uses the first when it is repeated", () => {
    expect(link("contentId=%207%20")).toEqual({ sectionId: null, contentId: 7 });
    expect(link("contentId=7&contentId=8")).toEqual({ sectionId: null, contentId: 7 });
  });
});
