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


import { afterEach, describe, expect, it } from "vitest";
import { isAmplifyPhase3Enabled, isAmplifyReferralEnabled } from "./phase3";

function flags(features: Record<string, boolean>) {
  (window as unknown as { config: unknown }).config = { ONE_WSO2_PREVIEW_FEATURES: features };
}

describe("isAmplifyReferralEnabled", () => {
  afterEach(() => {
    (window as unknown as { config: unknown }).config = undefined;
  });

  it("is off when neither flag is listed", () => {
    flags({});
    expect(isAmplifyReferralEnabled()).toBe(false);
  });

  it("is on with amplifyReferral alone, without turning phases 2-4 on", () => {
    flags({ amplifyReferral: true });
    expect(isAmplifyReferralEnabled()).toBe(true);
    expect(isAmplifyPhase3Enabled()).toBe(false);
  });

  it("is on with amplifyPhase3", () => {
    flags({ amplifyPhase3: true });
    expect(isAmplifyReferralEnabled()).toBe(true);
  });
});
