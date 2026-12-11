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

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const DECEMBER = new Date(2026, 11, 9);
const JANUARY = new Date(2027, 0, 1);

// The config switch is read once at module load, so each case gets a fresh
// import against its own window.config.
async function load(config: Record<string, unknown> = { ONE_WSO2_SEASONAL_EFFECTS: true }) {
  vi.resetModules();
  (window as unknown as { config?: Record<string, unknown> }).config = config;
  return import("./seasonalPreference");
}

// jsdom has no matchMedia at all, so it is stubbed rather than spied on.
function mockReducedMotion(reduce: boolean) {
  vi.stubGlobal(
    "matchMedia",
    (query: string) => ({ matches: reduce && query.includes("reduce") }) as MediaQueryList,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  delete (window as unknown as { config?: unknown }).config;
});

describe("each person's snow switch", () => {
  it("is on for someone who never touched it", async () => {
    const { useSnowOn } = await load();
    const { result } = renderHook(() => useSnowOn());
    expect(result.current).toBe(true);
  });

  it("remembers off, and forgets it again when switched back on", async () => {
    const { useSnowOn, setSnowOn, SNOW_PREFERENCE_KEY } = await load();
    const { result } = renderHook(() => useSnowOn());

    act(() => setSnowOn(false));
    expect(result.current).toBe(false);
    expect(localStorage.getItem(SNOW_PREFERENCE_KEY)).toBe("off");

    act(() => setSnowOn(true));
    expect(result.current).toBe(true);
    expect(localStorage.getItem(SNOW_PREFERENCE_KEY)).toBeNull();
  });

  it("keeps every switch on the page in step", async () => {
    const { useSnowOn, setSnowOn } = await load();
    const menu = renderHook(() => useSnowOn());
    const settings = renderHook(() => useSnowOn());

    act(() => setSnowOn(false));
    expect(menu.result.current).toBe(false);
    expect(settings.result.current).toBe(false);
  });

  it("still switches off for this visit when the browser refuses to save it", async () => {
    const { useSnowOn, setSnowOn } = await load();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    const { result } = renderHook(() => useSnowOn());

    act(() => setSnowOn(false));
    expect(result.current).toBe(false);
  });
});

describe("snowAvailable", () => {
  it("is true in December when the deployment has switched it on", async () => {
    mockReducedMotion(false);
    const { snowAvailable } = await load();
    expect(snowAvailable(DECEMBER)).toBe(true);
  });

  it("is false outside December", async () => {
    mockReducedMotion(false);
    const { snowAvailable } = await load();
    expect(snowAvailable(JANUARY)).toBe(false);
  });

  it("is false when the deployment has not switched it on", async () => {
    mockReducedMotion(false);
    const { snowAvailable } = await load({});
    expect(snowAvailable(DECEMBER)).toBe(false);
  });

  it("is false for someone who asked their OS for reduced motion", async () => {
    mockReducedMotion(true);
    const { snowAvailable } = await load();
    expect(snowAvailable(DECEMBER)).toBe(false);
  });
});
