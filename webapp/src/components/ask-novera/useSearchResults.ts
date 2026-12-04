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

import { useMemo } from "react";
import type { Capability } from "@constants/appMenu";
import { searchApps, type AppResult } from "./appSearch";
import { relatedApps, searchDirectories } from "./directoryCatalog";
import { useSearchScreenGate } from "./useSearchScreenGate";

/**
 * The search behind the ⌘K panel. scoreEntry() is used as it is, through
 * searchApps() and searchDirectories().
 *
 * 1. Best Match: the app as it appears in Switch app (Legal, People Ops…), and
 *    under "Related results" all of its screens, the matching ones first (see
 *    appSearch.ts). When no Switch-app app matches, the top DIRECTORY_CATALOG
 *    entry and the other entries in its category, as before.
 */
export function useSearchResults(query: string, userCaps?: Set<Capability>) {
  const trimmed = query.trim();
  // Screens whose own backend decides access (the Engagement App), as the rail shows them.
  const gate = useSearchScreenGate(Boolean(trimmed));

  // Apps first: the Switch-app app, else the catalog's own best match.
  // A catalog entry the gate turns down (a linked app restricted to groups the
  // person is not in) is left out here too, not only from the app's screens.
  const apps = useMemo(
    () => (!trimmed ? [] : searchDirectories(trimmed, userCaps).filter((entry) => gate(entry.id) !== false)),
    [trimmed, userCaps, gate],
  );
  // The Switch-app app and its screens; else the top catalog entry and its category.
  const appMatch = useMemo(() => (trimmed ? searchApps(trimmed, userCaps, gate) : null), [trimmed, userCaps, gate]);
  const fallbackApp = apps.length > 0 ? apps[0] : null;
  // AppResult: a Switch-app app carries appKey (its icon, the App label); a
  // catalog entry from the fallback simply has none.
  const primaryApp: AppResult | null = appMatch?.app ?? fallbackApp;
  const subApps = useMemo(
    () =>
      appMatch?.screens ??
      (fallbackApp ? relatedApps(fallbackApp, apps, userCaps).filter((entry) => gate(entry.id) !== false) : []),
    [appMatch, fallbackApp, apps, userCaps, gate],
  );
  // Panel 2's heading was "More in <app>"; it now reads "Related results" (moreIn is kept for callers).
  const moreIn = appMatch ? appMatch.app.title : (fallbackApp?.category ?? "");

  const nothingMatched = Boolean(trimmed) && !primaryApp;

  return {
    trimmed,
    primaryApp,
    subApps,
    moreIn,
    nothingMatched,
  };
}
