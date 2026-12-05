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


import type { LibraryQuery } from "../api/useLibrary";

export interface LibrarySearchState {
  librarySearch: LibraryQuery;
}

const MAX_TAGS = 20;
const MAX_TEXT = 300;

/** The search a history entry holds, or null when it has none or is not shaped like a search. */
export function searchFromState(state: unknown): LibraryQuery | null {
  if (typeof state !== "object" || state === null) return null;
  const found = (state as { librarySearch?: unknown }).librarySearch;
  if (typeof found !== "object" || found === null) return null;
  const { tags, text } = found as { tags?: unknown; text?: unknown };
  if (typeof text !== "string" || !Array.isArray(tags) || !tags.every((t) => typeof t === "string")) return null;
  const cleanTags = (tags as string[]).map((t) => t.trim()).filter(Boolean).slice(0, MAX_TAGS);
  const cleanText = text.trim().slice(0, MAX_TEXT);
  return cleanTags.length === 0 && cleanText === "" ? null : { tags: cleanTags, text: cleanText };
}

export const stateForSearch = (query: LibraryQuery): LibrarySearchState => ({ librarySearch: query });
