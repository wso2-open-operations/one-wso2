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

const CIVIL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Spelled out rather than asked of Intl, whose short month differs by locale and ICU version ("Sept" in some).
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/**
 * A civil date from the backend ("2027-03-02") as it is written on screen: "2 Mar 2027". It is read as the
 * calendar date it names, so it never moves with the viewer's timezone. Anything that is not a real date comes
 * back as it was given.
 */
export function formatDate(date: string): string {
  const match = CIVIL_DATE.exec(date);
  if (!match) return date;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  const real = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
  return real ? `${day} ${MONTHS[month - 1]} ${year}` : date;
}
