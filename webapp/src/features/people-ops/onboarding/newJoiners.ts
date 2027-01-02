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

// Which new joiners the New Joiners page lists, and in what order. Only the
// rows for the chosen start dates arrive (the backend filters the dates, so the
// page never downloads the whole history); search and sorting happen here, in
// the browser, on the rows that came.

import { localIsoDate, localIsoDateOffset } from "@utils/localDate";
import type { DocumentsStatus, NewJoiner } from "../api/peopleOpsTypes";

export const NEW_JOINERS_PAGE_SIZE = 25;

/** The New Joiners page. A joiner's documents open over it at `<page>/<application ID>/documents`. */
export const NEW_JOINERS_PATH = "/people-ops/onboarding/new-joiners";

/** The router state a row's documents button carries, so closing them knows Back leads to the list. */
export const FROM_LIST_STATE = { fromList: true } as const;

/** Whether the documents were opened from the list (carrying {@link FROM_LIST_STATE}) rather than by their address. */
export function openedFromList(state: unknown): boolean {
  return typeof state === "object" && state !== null && "fromList" in state && state.fromList === true;
}

/** The ATS application ID in a documents address, or `null` when that part of it isn't one. */
export function applicationIdFrom(segment: string): number | null {
  return /^[1-9]\d{0,9}$/.test(segment) ? Number(segment) : null;
}

/** Start dates to load, yyyy-MM-dd and inclusive. `null` means no limit on that side. */
export type StartRange = { from: string | null; to: string | null };

/** How many days back "Start date from" begins when the page opens. */
export const NEW_JOINERS_DAYS_BACK = 30;

// The pickers' own default limits. A year still being typed passes through
// 0002, 0020 and 0202 on its way to 2026; outside these it isn't a date yet.
// Compared as numbers: localIsoDate doesn't pad a short year ("2-11-14").
const EARLIEST_YEAR = 1900;
const LATEST_YEAR = 2099;

/** "Start date from" when the page opens: local midnight, NEW_JOINERS_DAYS_BACK days before today. */
export function defaultStartFrom(): Date {
  const [year, month, day] = localIsoDateOffset(-NEW_JOINERS_DAYS_BACK).split("-").map(Number);
  return new Date(year, month - 1, day);
}

const isRealDate = (date: Date) => !Number.isNaN(date.getTime());

/** Whether the pickers hold the on-load dates: "from" on defaultStartFrom()'s day, "to" empty. */
export function isDefaultStartRange(from: Date | null, to: Date | null): boolean {
  return from !== null && isRealDate(from) && localIsoDate(from) === localIsoDate(defaultStartFrom()) && to === null;
}

/**
 * The start dates to load, read as the viewer's calendar days, or `null` while
 * there is nothing to load: either date half typed, outside the pickers'
 * 1900–2099, or "to" before "from".
 */
export function startRangeFor(from: Date | null, to: Date | null): StartRange | null {
  const day = (date: Date | null): string | null | undefined => {
    if (date === null) return null;
    if (!isRealDate(date)) return undefined;
    const year = date.getFullYear();
    return year >= EARLIEST_YEAR && year <= LATEST_YEAR ? localIsoDate(date) : undefined;
  };
  const fromDay = day(from);
  const toDay = day(to);
  if (fromDay === undefined || toDay === undefined) return null;
  if (fromDay !== null && toDay !== null && toDay < fromDay) return null;
  return { from: fromDay, to: toDay };
}

/**
 * The query string GET new-joiners takes for a range: only the dates given,
 * from first, then mine=true when only the caller's own new joiners are wanted.
 */
export function newJoinersQueryString(range: StartRange, mine = false): string {
  const params = new URLSearchParams();
  if (range.from !== null) params.set("startFrom", range.from);
  if (range.to !== null) params.set("startTo", range.to);
  if (mine) params.set("mine", "true");
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function newJoinerName(joiner: NewJoiner): string {
  return `${joiner.firstName} ${joiner.lastName}`.trim();
}

/**
 * Text as search compares it: accents dropped (so "jose" finds "José", in
 * either Unicode form), runs of spaces collapsed, ends trimmed, lower case.
 * The ATS's own search ignores accents and repeated spaces the same way.
 */
function searchFold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

/**
 * The rows to show, in order. Search matches name, personal email and
 * position, ignoring case, accents and extra spaces. Sorted by start date,
 * earliest first (yyyy-MM-dd compares as a string), like a calendar; a row with
 * no start date comes last, and ties go by name. Only a load with no start
 * dates can include a row with no start date. The input is never reordered.
 */
export function visibleNewJoiners(rows: NewJoiner[], view: { search: string }): NewJoiner[] {
  const needle = searchFold(view.search);
  const matches = (joiner: NewJoiner) =>
    needle === "" ||
    [newJoinerName(joiner), joiner.personalEmail, joiner.position].some((text) =>
      searchFold(text).includes(needle),
    );
  return rows.filter(matches).sort((a, b) => {
    if (a.startDate !== b.startDate) {
      if (a.startDate === null) return 1;
      if (b.startDate === null) return -1;
      return a.startDate < b.startDate ? -1 : 1;
    }
    return newJoinerName(a).localeCompare(newJoinerName(b));
  });
}

// How a joiner's documents status reads, and the chip's colour. READY is
// the one that waits for People Ops, so it is the one that stands out.
export const DOCUMENTS_STATUS_CHIP: Record<
  DocumentsStatus | "NOT_OPEN",
  { label: string; color: "default" | "warning" | "success" }
> = {
  NOT_OPEN: { label: "Not open", color: "default" },
  NOT_STARTED: { label: "Not started", color: "default" },
  IN_PROGRESS: { label: "In progress", color: "default" },
  READY: { label: "Ready to verify", color: "warning" },
  VERIFIED: { label: "Verified", color: "success" },
};
