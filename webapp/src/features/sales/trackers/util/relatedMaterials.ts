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


// The Flight Deck materials found for a keyword, for a call's Trackers tab: the top few documents of
// the same Ask Sales search, not hand-picked.

import type { SmartSearchResponse, SmartSearchSource } from "@features/sales/smartSearch/api/smartSearchTypes";
import { groupResults, type Passage, type ResultGroup } from "@features/sales/smartSearch/util/libraryResults";

export interface RelatedMaterial {
  documentId: string;
  title: string;
  /** What kind of item it is, as the Flight Deck item says (a type, or its subtype); empty when unknown. */
  kind: string;
  /**
   * The Library's vetted address for the passage: straight to the matching slide, heading or video
   * moment when there is one, else the document.
   */
  link: string;
  /** The document as the Library shows it, for a quick preview. */
  group: ResultGroup;
  /** The passage the row's link comes from, the one a quick preview frames or describes. */
  passage: Passage;
}

/**
 * The best `limit` documents of a search, in the order it ranks them, one row per document however
 * many of its passages matched. A document whose passages the Library would not open (`openUrl` is
 * null: not https, or not a Google host for a native or drive link) is left out. Each row also
 * carries the Library's result group for its document and the passage of the source whose link the
 * row uses, so the same preview the Library shows can be opened for it.
 * `query` is the search keyword, which the Library's passage links are built with.
 */
export function topMaterials(
  response: SmartSearchResponse | undefined,
  query: string,
  limit = 4,
): RelatedMaterial[] {
  if (!response) return [];
  // Each source's own group: a result with no document id is grouped by its link or title, so the
  // id alone cannot tell such groups apart.
  const groupOf = new Map<SmartSearchSource, ResultGroup>();
  for (const g of groupResults(response.sources, response.contents, query)) {
    for (const p of g.passages) groupOf.set(p.source, g);
  }
  const titles = new Map<string, string>(response.contents.map((c) => [String(c.contentId), c.description]));
  const kinds = new Map<string, string>(
    response.contents.map((c) => [String(c.contentId), c.contentSubtype || c.contentType || ""]),
  );
  const seen = new Set<string>();
  const out: RelatedMaterial[] = [];
  for (const source of response.sources) {
    const group = groupOf.get(source);
    if (!group || seen.has(group.key)) continue;
    const passage = group.passages.find((p) => p.source === source);
    // The Library's own vetted address for the passage; where it refuses to open one, so does this row.
    const link = passage?.openUrl;
    if (!passage || !link) continue;
    seen.add(group.key);
    out.push({
      documentId: source.documentId,
      title: titles.get(source.documentId) || source.title,
      kind: kinds.get(source.documentId) ?? "",
      link,
      group,
      passage,
    });
    if (out.length === limit) break;
  }
  return out;
}

/**
 * One list from several, for a tracker with several keywords: the best row of each list in turn (rank 1 of
 * every list, then rank 2 of every list, and so on), a document already taken by an earlier list left out
 * wherever it comes up again, up to `limit` rows. The lists are in the order the keywords were searched.
 */
export function mergeMaterials(lists: readonly (readonly RelatedMaterial[])[], limit = 4): RelatedMaterial[] {
  const seen = new Set<string>();
  const out: RelatedMaterial[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let rank = 0; rank < longest; rank++) {
    for (const list of lists) {
      const row = list[rank];
      if (!row || seen.has(row.group.key)) continue;
      seen.add(row.group.key);
      out.push(row);
      if (out.length === limit) return out;
    }
  }
  return out;
}
