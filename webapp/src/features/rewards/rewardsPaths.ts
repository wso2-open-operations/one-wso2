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

/** Where Rewards lives. Every Rewards page sits under it, so its rail stays open on all of them. */
export const REWARDS_PATH = "/rewards";

/** `path` followed by `?key=value&…` for the entries that have a value, or `path` alone when none do. */
function withQuery(path: string, query: Readonly<Record<string, string | undefined>>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  const search = params.toString();
  return search ? `${path}?${search}` : path;
}

/** Every Rewards path, and builders for the ones that take a parameter. */
export const rewardsPaths = {
  root: REWARDS_PATH,
  activities: `${REWARDS_PATH}/activities`,
  /** The New claim form; `activity` prefills its pickers with that activity's id. */
  newClaim: (activity?: string): string => withQuery(`${REWARDS_PATH}/claims/new`, { activity }),
  /**
   * The claims list. `status` filters it; `sent` is the number of a claim just sent, which the
   * list announces once.
   */
  claims: (opts: { status?: string; sent?: string } = {}): string =>
    withQuery(`${REWARDS_PATH}/claims`, { status: opts.status, sent: opts.sent }),
  /** One claim, opened over the list. */
  claim: (claimNo: string): string => `${REWARDS_PATH}/claims/${encodeURIComponent(claimNo)}`,
} as const;
