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

import { isPreviewEnabled } from "@config/previewFeatures";

/**
 * Whether the Amplify phase 2-4 screens show (the `amplifyPhase3` preview flag). Off unless the deployment's
 * `config.js` turns it on, so production keeps phase 1 until the go-live: My points & Coins,
 * Points & corrections (rail row, route, badges) and the Amplify settings on Settings, Celebrate's tiles, post grid, own posts and
 * Repost on LinkedIn, the Reach row in My Connections and the dashboards' reach, reactions, comments and location.
 *
 * Read per call, like `isPreviewEnabled`. Delete it, and the phase 1 copies it picks, when phases 2-4 go live.
 */
export function isAmplifyPhase3Enabled(): boolean {
  return isPreviewEnabled("amplifyPhase3");
}

/**
 * Whether the referral question and the Influence board show (#2576): the `amplifyReferral` preview flag, which
 * releases them ahead of phases 2-4, or `amplifyPhase3`. Delete it with `isAmplifyPhase3Enabled`.
 */
export function isAmplifyReferralEnabled(): boolean {
  return isPreviewEnabled("amplifyReferral") || isAmplifyPhase3Enabled();
}
