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

import { describe, expect, it } from "vitest";
import type { FlightDeckRoute } from "../api/flightDeckTypes";
import { askPath, quickTilesFor } from "./homeLayout";

const route = (routeId: number, path: string, menuItem: string, over: Partial<FlightDeckRoute> = {}): FlightDeckRoute => ({ routeId, path, menuItem, routeOrder: routeId, children: [], isRouteVisible: true, ...over });
const tree: FlightDeckRoute[] = [route(2, "/essential", "Essential"), route(3, "/products", "Products", { children: [route(31, "/products/api", "API Platform")] }), route(4, "/secret", "Secret", { isRouteVisible: false })];

describe("quickTilesFor", () => {
  it("is My Board, the chosen pages in their order, then Sales journeys", () => {
    const { tiles, waiting } = quickTilesFor(["/products", "/essential"], tree);
    expect(tiles.map((t) => t.label)).toEqual(["My Board", "Products", "Essential", "Sales journeys"]);
    expect(waiting).toBe(0);
    expect(tiles[1].to).toBe("/sales/flight-deck/library/page?path=%2Fproducts");
    expect(tiles[0].to).toBe("/sales/flight-deck/board");
    expect(tiles[3].to).toBe("/sales/flight-deck/soon?page=Sales%20journeys");
  });

  it("can reach a page inside a page", () => {
    expect(quickTilesFor(["/products/api"], tree).tiles.map((t) => t.label)).toContain("API Platform");
  });

  it("leaves out a page that is hidden or has gone", () => {
    expect(quickTilesFor(["/secret", "/gone", "/essential"], tree).tiles.map((t) => t.label)).toEqual(["My Board", "Essential", "Sales journeys"]);
  });

  it("is just the two fixed tiles with nothing chosen", () => {
    expect(quickTilesFor([], tree).tiles.map((t) => t.label)).toEqual(["My Board", "Sales journeys"]);
  });

  it("holds a place for each chosen page until the navigation loads", () => {
    const { tiles, waiting } = quickTilesFor(["/products", "/essential"], undefined);
    expect(tiles.map((t) => t.label)).toEqual(["My Board", "Sales journeys"]);
    expect(waiting).toBe(2);
  });

  it("gives each chosen tile its own icon, in turn", () => {
    const icons = quickTilesFor(["/essential", "/products"], tree).tiles.slice(1, 3).map((t) => t.icon);
    expect(new Set(icons).size).toBe(2);
  });
});

describe("askPath", () => {
  it("opens Smart Search with the question", () => {
    expect(askPath("beat competitor a")).toBe("/sales/flight-deck/search?q=beat%20competitor%20a");
  });
});
