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

// seasonalConfig resolves at module load, so each case needs a fresh import
// against its own window.config.
async function loadWith(config: Record<string, unknown> | undefined) {
  vi.resetModules();
  (window as unknown as { config?: Record<string, unknown> }).config = config;
  return (await import("@config/seasonalConfig")).seasonalEffectsEnabled;
}

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
  delete (window as unknown as { config?: unknown }).config;
});

describe("ONE_WSO2_SEASONAL_EFFECTS", () => {
  it("is on when set to true", async () => {
    expect(await loadWith({ ONE_WSO2_SEASONAL_EFFECTS: true })).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it("is off when set to false", async () => {
    expect(await loadWith({ ONE_WSO2_SEASONAL_EFFECTS: false })).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it("is off when the key is missing", async () => {
    expect(await loadWith({})).toBe(false);
    expect(warn).not.toHaveBeenCalled();
  });

  it("is off when there is no config at all", async () => {
    expect(await loadWith(undefined)).toBe(false);
  });

  it.each(["true", "false", 1])(
    "is off, with a warning, for the non-boolean %j",
    async (value) => {
      expect(await loadWith({ ONE_WSO2_SEASONAL_EFFECTS: value })).toBe(false);
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining("ONE_WSO2_SEASONAL_EFFECTS must be a boolean"),
      );
    },
  );
});
