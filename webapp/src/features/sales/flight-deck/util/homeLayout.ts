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
import { SALES_FLIGHT_DECK_SEARCH_PATH } from "../flightDeckPaths";

// My Board and Sales journeys are always quick links; an admin adds up to four more pages.

import { flightDeckPagePath, flightDeckSoonPath, SALES_FLIGHT_DECK_BOARD_PATH } from "../flightDeckPaths";
import type { FlightDeckRoute } from "../api/flightDeckTypes";
import type { QuickIcon } from "../flight/kit";
import { findRoute } from "./routeTree";

export interface QuickLinkDef {
  id: string;
  label: string;
  icon: QuickIcon;
  to: string;
}

const EXTRA_ICONS: readonly QuickIcon[] = ["star", "grid", "calendar", "message"];

/** The tiles to show, and how many are still waiting for the navigation to load. */
export function quickTilesFor(extra: readonly string[], tree: readonly FlightDeckRoute[] | undefined): { tiles: QuickLinkDef[]; waiting: number } {
  const first: QuickLinkDef = { id: "q-board", label: "My Board", icon: "pin", to: SALES_FLIGHT_DECK_BOARD_PATH };
  const last: QuickLinkDef = { id: "q-journeys", label: "Sales journeys", icon: "route", to: flightDeckSoonPath("Sales journeys") };
  if (!tree) return { tiles: [first, last], waiting: extra.length };
  const chosen: QuickLinkDef[] = [];
  for (const path of extra) {
    const route = findRoute(tree, path);
    if (route && route.isRouteVisible === true) {
      chosen.push({ id: `q-${route.routeId}`, label: route.menuItem, icon: EXTRA_ICONS[chosen.length % EXTRA_ICONS.length], to: flightDeckPagePath(route.path) });
    }
  }
  return { tiles: [first, ...chosen, last], waiting: 0 };
}

export const askPath = (question: string): string => libraryPath(question, SALES_FLIGHT_DECK_SEARCH_PATH);
