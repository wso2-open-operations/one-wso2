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


import { libraryPath } from "../../smartSearch/smartSearchPaths";
import { SALES_ADMIN_EDITOR_PATH, SALES_ADMIN_INSIGHTS_PATH, SALES_ADMIN_SEARCH_INDEX_PATH } from "../admin/adminPaths";
import { flightDeckPagePath, SALES_FLIGHT_DECK_BOARD_PATH, SALES_FLIGHT_DECK_LIBRARY_PATH, SALES_FLIGHT_DECK_SEARCH_PATH } from "../flightDeckPaths";
import { clipText } from "./clipText";
import { deepLinkFrom } from "./deepLink";

// Addresses of the old Pitstop app, only for addresses nothing else in One App answers to.
// Not covered: /quiz-admin and the /vertical/... pages.

const SCREENS: Record<string, string> = {
  "/my-board": SALES_FLIGHT_DECK_BOARD_PATH,
  "/search": SALES_FLIGHT_DECK_LIBRARY_PATH,
  "/smart-search-unindexed": SALES_ADMIN_SEARCH_INDEX_PATH,
  "/smart-search-backfill": SALES_ADMIN_SEARCH_INDEX_PATH,
  "/analytics-dashboard": SALES_ADMIN_INSIGHTS_PATH,
  "/report": SALES_ADMIN_EDITOR_PATH,
};

const clipOptional = (text: string | null, max: number): string | undefined => (text === null ? undefined : clipText(text, max));

const normal = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);

/** Where an old Pitstop screen address goes in One App, or null when it isn't one. Ask Sales keeps its question (?q=). */
export function oldScreenTarget(pathname: string, search: string): string | null {
  const path = normal(pathname).toLowerCase();
  if (path === "/smart-search" || path === "/smart-search-poc" || path === "/sales/library") return libraryPath(clipOptional(new URLSearchParams(search).get("q"), 300), SALES_FLIGHT_DECK_SEARCH_PATH);
  return SCREENS[path] ?? null;
}

export function oldPageTarget(pagePath: string, search: string): string {
  const base = flightDeckPagePath(pagePath);
  const link = deepLinkFrom(new URLSearchParams(search));
  if (!link) return base;
  return `${base}&contentId=${link.contentId}${link.sectionId !== null ? `&sectionId=${link.sectionId}` : ""}`;
}
