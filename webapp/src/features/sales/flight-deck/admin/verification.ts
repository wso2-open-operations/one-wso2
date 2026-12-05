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


import { parseFlightDeckTime } from "../util/contentLook";

/** Days after the last verification that a content is due again; the backend's "To verify" list uses the same number. */
export const VERIFY_AFTER_DAYS = 30;

const DAY_MS = 86_400_000;

export type Verification =
  | { kind: "fresh"; verifiedOn: number; dueOn: number }
  | { kind: "overdue"; verifiedOn: number; dueOn: number }
  | { kind: "never" };

/** Due exactly VERIFY_AFTER_DAYS after the last verification, overdue from the moment after; the backend's "verified before now minus 30 days" is the same test. */
export function verificationOf(lastVerifiedOn: string | null | undefined, now: number): Verification {
  const verifiedOn = parseFlightDeckTime(lastVerifiedOn);
  if (verifiedOn === null) return { kind: "never" };
  const dueOn = verifiedOn + VERIFY_AFTER_DAYS * DAY_MS;
  return { kind: now > dueOn ? "overdue" : "fresh", verifiedOn, dueOn };
}
