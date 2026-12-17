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


import { clipText } from "./util/clipText";

export const SALES_FLIGHT_DECK_HOME_PATH = "/sales/flight-deck";

export const SALES_FLIGHT_DECK_SEARCH_PATH = "/sales/flight-deck/search";

export const SALES_FLIGHT_DECK_LIBRARY_PATH = "/sales/flight-deck/library";

export const SALES_FLIGHT_DECK_BOARD_PATH = "/sales/flight-deck/board";

/** Every must-read, reached only from "View all" on the Must-reads card on Home. */
export const SALES_FLIGHT_DECK_MUST_READS_PATH = "/sales/flight-deck/must-reads";

/** The products that have a Sales Journey. */
export const SALES_FLIGHT_DECK_JOURNEYS_PATH = "/sales/flight-deck/journeys";

/** The last part of a product page's path ("/products/api-manager" gives "api-manager"), or null when the path has none. */
export function productSlugOf(routePath: string | undefined): string | null {
  const last = routePath?.trim().replace(/\/+$/, "").split("/").pop();
  return last ? last : null;
}

/** One product's Sales Journey, or one stage of it, named after its page: "/products/api-manager" gives ".../journeys/api-manager". */
export function journeyPath(productPath: string, stage?: string): string {
  const slug = productSlugOf(productPath);
  if (!slug) return SALES_FLIGHT_DECK_JOURNEYS_PATH;
  return `${SALES_FLIGHT_DECK_JOURNEYS_PATH}/${encodeURIComponent(slug)}${stage ? `/${encodeURIComponent(stage)}` : ""}`;
}

/** The page id in an older journey address (".../journeys/374"), or null when it is not a plain whole number. */
export function routeIdFrom(raw: string | undefined): number | null {
  if (!raw || !/^[0-9]{1,9}$/.test(raw)) return null;
  const id = Number(raw);
  return id > 0 ? id : null;
}

/** A Flight Deck page shown inside One WSO2; under the Library's address so the menu keeps Library lit. */
export function flightDeckPagePath(routePath: string): string {
  return `${SALES_FLIGHT_DECK_LIBRARY_PATH}/page?path=${encodeURIComponent(routePath)}`;
}

/** The Flight Deck page path in the address, or null when it isn't a plain page path ("/products", "/products/api"). */
export function pagePathFrom(raw: string | null): string | null {
  const path = raw?.trim();
  if (!path || path.length > 300 || !path.startsWith("/") || path.startsWith("//") || /[\\\s?#]/.test(path)) return null;
  return path;
}

export const SALES_FLIGHT_DECK_SOON_PATH = "/sales/flight-deck/soon";

const SOON_NAME_MAX_LENGTH = 60;

export function flightDeckSoonPath(page: string): string {
  return `${SALES_FLIGHT_DECK_SOON_PATH}?page=${encodeURIComponent(clipText(page, SOON_NAME_MAX_LENGTH))}`;
}

export function soonPageName(raw: string | null): string | null {
  const name = raw?.trim().slice(0, SOON_NAME_MAX_LENGTH);
  return name ? name : null;
}
