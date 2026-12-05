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
import { flightDeckServiceUrls } from "@config/apiConfig";

const paramsOf = (address: string) => new URL(address, "https://fd.test").searchParams;

describe("the admin contents address", () => {
  it("asks the backend for one content by its id, whatever page it is on", () => {
    const address = flightDeckServiceUrls.adminContents({ search: "", status: "", area: "", limit: 15, offset: 0, contentId: 345 });
    expect(new URL(address, "https://fd.test").pathname).toMatch(/\/admin\/contents$/);
    expect(paramsOf(address).get("contentId")).toBe("345");
    expect(paramsOf(address).get("limit")).toBe("15");
    expect(paramsOf(address).get("offset")).toBe("0");
  });

  it("leaves contentId out when no one content is asked for, and sends only the filters that are set", () => {
    const params = paramsOf(flightDeckServiceUrls.adminContents({ search: "pricing", status: "published", area: "", limit: 15, offset: 30 }));
    expect(params.has("contentId")).toBe(false);
    expect(params.get("search")).toBe("pricing");
    expect(params.get("status")).toBe("published");
    expect(params.has("area")).toBe(false);
    expect(params.get("offset")).toBe("30");
  });
});
