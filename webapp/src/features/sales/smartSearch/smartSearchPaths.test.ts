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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const originalConfig = window.config;

async function load(preview: { flightDeck?: boolean } | undefined) {
  vi.resetModules();
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_PREVIEW_FEATURES: preview } as Window["config"];
  return import("./smartSearchPaths");
}

beforeEach(() => vi.resetModules());
afterEach(() => {
  window.config = originalConfig;
});

describe("Ask Sales' address and name", () => {
  it("are the old ones while Flight Deck is off or never mentioned", async () => {
    for (const preview of [undefined, {}, { flightDeck: false }]) {
      const paths = await load(preview);
      expect(paths.smartSearchLibraryPath()).toBe("/sales/library");
      expect(paths.smartSearchSourceName()).toBe("Pitstop");
      expect(paths.smartSearchProductName()).toBe("Ask Sales");
      expect(paths.libraryPath("pricing")).toBe("/sales/library?q=pricing");
    }
  });

  it("move under Flight Deck while it is on", async () => {
    const paths = await load({ flightDeck: true });
    expect(paths.smartSearchLibraryPath()).toBe("/sales/flight-deck/search");
    expect(paths.smartSearchSourceName()).toBe("Flight Deck");
    expect(paths.smartSearchProductName()).toBe("AI Wingman");
    expect(paths.libraryPath("pricing")).toBe("/sales/flight-deck/search?q=pricing");
  });

  it("can build the address under a base of its own", async () => {
    const paths = await load({});
    expect(paths.libraryPath("a b", "/sales/flight-deck/search")).toBe("/sales/flight-deck/search?q=a%20b");
    expect(paths.libraryPath("  ", "/sales/flight-deck/search")).toBe("/sales/flight-deck/search");
  });
});
