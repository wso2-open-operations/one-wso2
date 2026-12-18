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

// How long a shared link lasts. echo-backend accepts only these lifetimes and sets the
// expiry from its own clock; the page shows the expiry it answers.

/** The only lifetimes a link may have, in hours. */
export const EXPIRY_HOURS = [24, 36, 48] as const;
export type ExpiryHours = (typeof EXPIRY_HOURS)[number];
export const DEFAULT_EXPIRY_HOURS: ExpiryHours = 24;

/** "9 Dec 2026, 14:30" in the viewer's own zone: a link lasts hours, so the time matters. */
export function formatExpiry(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return date.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
