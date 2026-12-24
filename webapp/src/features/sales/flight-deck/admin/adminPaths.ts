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

export const FLIGHT_DECK_ADMIN_GROUP_ID = "sales-admin-panel";
export const FLIGHT_DECK_EDITOR_ID = "sales-admin-panel-editor";
export const FLIGHT_DECK_SEARCH_INDEX_ID = "sales-admin-panel-search-index";
export const FLIGHT_DECK_INSIGHTS_ID = "sales-admin-panel-insights";
/** The single Admin row in the Flight Deck group; it opens the editor and the admin screens sit under its path. */
export const FLIGHT_DECK_ADMIN_ROW_ID = "sales-admin-panel-admin";

export const FLIGHT_DECK_ADMIN_ITEM_IDS: ReadonlySet<string> = new Set([FLIGHT_DECK_ADMIN_GROUP_ID, FLIGHT_DECK_EDITOR_ID, FLIGHT_DECK_SEARCH_INDEX_ID, FLIGHT_DECK_INSIGHTS_ID, FLIGHT_DECK_ADMIN_ROW_ID]);

/** The Admin row's address: it forwards to the editor, and every admin screen is beneath it. */
export const SALES_ADMIN_PATH = "/sales/admin-panel";

export const SALES_ADMIN_EDITOR_PATH = "/sales/admin-panel/flight-deck-editor";

export const SALES_ADMIN_SEARCH_INDEX_PATH = "/sales/admin-panel/smart-search-index";

export const SALES_ADMIN_INSIGHTS_PATH = "/sales/admin-panel/insights";

/** The number Flight Deck's backend gives a Sales admin in GET /employee-privileges. */
export const SALES_ADMIN_PRIVILEGE = 537;

/** The number it gives a member of the analytics viewer group, who can read Insights but change nothing. */
export const ANALYTICS_VIEWER_PRIVILEGE = 612;

/**
 * The number Flight Deck's backend gives a member of the Sales preview group in GET /employee-privileges.
 * It must equal the backend's constant for that privilege; this is the only place the web app states it.
 * A backend without the preview role configured never returns it, so nobody is a member and Sales features set to "preview" show to no one.
 */
export const SALES_PREVIEW_PRIVILEGE = 741;
