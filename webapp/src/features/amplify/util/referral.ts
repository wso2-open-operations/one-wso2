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

import type { ReferralChannel, ReferralColleague } from "../api/amplifyTypes";
import type { ReferralBody } from "../api/useReferral";

export const OTHER_MAX_LENGTH = 200;

/** The colleague search runs from 2 to 50 characters (GET /referral/colleagues). */
export const COLLEAGUE_SEARCH_MIN_LENGTH = 2;
export const COLLEAGUE_SEARCH_MAX_LENGTH = 50;

/** How each answer reads, in the question and on the Influence board. */
export const REFERRAL_LABELS: Record<Exclude<ReferralChannel, "SKIPPED">, string> = {
  COLLEAGUE: "A colleague",
  NOVERA: "Novera notification",
  MANAGER: "My manager or team lead",
  OTHER: "Other",
};

/** The answers, in the order the question lists them. Skip is the dialog's button, not an option. */
export const REFERRAL_ORDER: Exclude<ReferralChannel, "SKIPPED">[] = ["COLLEAGUE", "NOVERA", "MANAGER", "OTHER"];

/** The body Submit sends, or null while the answer is incomplete (no option, or A colleague with nobody picked). */
export function referralBody(
  channel: ReferralChannel | null,
  colleague: ReferralColleague | null,
  otherText: string,
): ReferralBody | null {
  if (!channel) return null;
  if (channel === "COLLEAGUE") return colleague ? { channel, referrerId: colleague.employeeId } : null;
  const text = otherText.trim();
  if (channel === "OTHER" && text) return { channel, otherText: text.slice(0, OTHER_MAX_LENGTH) };
  return { channel };
}
