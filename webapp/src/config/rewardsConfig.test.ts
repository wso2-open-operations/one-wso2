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

import { afterEach, describe, expect, it, vi } from "vitest";

const BASE = "https://api.example.com/rewards-api/v1.0";

async function loadWith(config: Record<string, unknown> | undefined) {
  vi.resetModules();
  (window as unknown as { config?: Record<string, unknown> }).config = config;
  return import("@config/apiConfig");
}

afterEach(() => {
  delete (window as { config?: unknown }).config;
});

describe("the Rewards backend", () => {
  it("is not configured when the key is missing, blank, or there is no config at all", async () => {
    for (const config of [undefined, {}, { ONE_WSO2_REWARDS_BACKEND_URL: "" }]) {
      expect((await loadWith(config)).isRewardsBackendConfigured()).toBe(false);
    }
  });

  it("is configured once its URL is set, and drops trailing slashes", async () => {
    const c = await loadWith({ ONE_WSO2_REWARDS_BACKEND_URL: `${BASE}//` });
    expect(c.isRewardsBackendConfigured()).toBe(true);
    expect(c.rewardsBackendUrl).toBe(BASE);
  });

  it("appends resource paths to the base, with no /api prefix", async () => {
    const c = await loadWith({ ONE_WSO2_REWARDS_BACKEND_URL: BASE });
    expect(c.rewardsServiceUrls.me).toBe(`${BASE}/users/me`);
    expect(c.rewardsServiceUrls.limits).toBe(`${BASE}/users/me/limits`);
    expect(c.rewardsServiceUrls.catalog).toBe(`${BASE}/catalog`);
    expect(c.rewardsServiceUrls.wallets).toBe(`${BASE}/wallets`);
    expect(c.rewardsServiceUrls.employees).toBe(`${BASE}/employees`);
    expect(c.rewardsServiceUrls.evidence).toBe(`${BASE}/evidence`);
    expect(c.rewardsServiceUrls.claims).toBe(`${BASE}/claims`);
  });

  it("encodes every path segment it is given", async () => {
    const c = await loadWith({ ONE_WSO2_REWARDS_BACKEND_URL: BASE });
    expect(c.rewardsServiceUrls.evidenceFile("a/b?c")).toBe(`${BASE}/evidence/a%2Fb%3Fc`);
    expect(c.rewardsServiceUrls.claim("RW-0012")).toBe(`${BASE}/claims/RW-0012`);
    expect(c.rewardsServiceUrls.claim("RW 1/2")).toBe(`${BASE}/claims/RW%201%2F2`);
    expect(c.rewardsServiceUrls.claimWithdrawal("RW-0012")).toBe(`${BASE}/claims/RW-0012/withdrawal`);
  });

  it("works against the local dev proxy, which has no host", async () => {
    const c = await loadWith({ ONE_WSO2_REWARDS_BACKEND_URL: "/rewards-backend" });
    expect(c.rewardsServiceUrls.me).toBe("/rewards-backend/users/me");
  });
});
