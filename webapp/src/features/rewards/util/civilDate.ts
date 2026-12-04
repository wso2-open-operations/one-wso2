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

/** A civil date as its parts, or undefined when it is not a real calendar date. */
function parse(date: string): { year: number; month: number; day: number } | undefined {
  const match = CIVIL_DATE.exec(date);
  if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  const real = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
  return real ? { year, month, day } : undefined;
}

const two = (n: number): string => String(n).padStart(2, "0");

/**
 * A civil date from the backend ("2027-03-02") as it is written on screen: "2 Mar 2027". It is read as the
 * calendar date it names, so it never moves with the viewer's timezone. Anything that is not a real date comes
 * back as it was given.
 */
export function formatDate(date: string): string {
  const parts = parse(date);
  return parts ? `${parts.day} ${MONTHS[parts.month - 1]} ${parts.year}` : date;
}

/**
 * Today as a civil date in the viewer's own timezone ("2027-03-02"): the date the viewer's wall calendar shows,
 * which is not the UTC date for part of every day. The claim form's date picker stops here. The backend is more
 * lenient at both ends of a claim's window, so it never refuses a date this allows.
 *
 * @param now - The instant to read; the current time by default (a parameter so a test can name one)
 */
export function browserToday(now: Date = new Date()): string {
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/**
 * A timestamp from the backend ("2027-03-01T23:30:00Z") as the civil date the viewer's calendar shows at that
 * moment, so a claim sent at 23:30 UTC reads as sent on the 2nd in Sri Lanka. Anything that is not a timestamp
 * comes back as it was given. Pass the result to {@link formatDate} to write it on screen.
 */
export function instantDate(instant: string): string {
  const moment = new Date(instant);
  return Number.isNaN(moment.getTime()) ? instant : browserToday(moment);
}

/**
 * A timestamp from the backend as the date and the time on the viewer's own clock: "3 Mar 2027, 09:05". The
 * date is the one {@link instantDate} gives. Anything that is not a timestamp comes back as it was given.
 */
export function formatInstant(instant: string): string {
  const moment = new Date(instant);
  if (Number.isNaN(moment.getTime())) return instant;
  return `${formatDate(browserToday(moment))}, ${two(moment.getHours())}:${two(moment.getMinutes())}`;
}

/**
 * A civil date moved by whole days ("2026-12-31" and 1 is "2027-01-01"). It is worked out in UTC, so no timezone
 * or daylight-saving change can move it by an hour into the neighbouring day. Anything that is not a real date
 * comes back as it was given.
 */
export function addDays(date: string, days: number): string {
  const parts = parse(date);
  if (!parts) return date;
  const moved = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  const year = String(moved.getUTCFullYear()).padStart(4, "0");
  return `${year}-${two(moved.getUTCMonth() + 1)}-${two(moved.getUTCDate())}`;
}

/** The calendar year of a civil date, such as 2026 for "2026-12-31". NaN when it is not a real date. */
export function yearOf(date: string): number {
  return parse(date)?.year ?? Number.NaN;
}

/**
 * The first and last date a claim may name, for the date picker: from the later of the launch date and (today
 * less the window) up to today. A window of zero or less means no window, so only the launch date holds it back.
 * Civil dates compare correctly as strings.
 *
 * @param launch - The launch date, the earliest date any claim may name
 * @param windowDays - How many days back a claim may name; 0 means no window
 * @param today - Today in the browser (see {@link browserToday})
 */
export function dateBounds(launch: string, windowDays: number, today: string): { min: string; max: string } {
  const floor = windowDays > 0 ? addDays(today, -windowDays) : launch;
  return { min: floor > launch ? floor : launch, max: today };
}
