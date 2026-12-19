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

import type { SmartSearchResponse } from "../../smartSearch/api/smartSearchTypes";

export interface RelatedMaterial {
  documentId: string;
  title: string;
  /** What kind of item it is, as the Flight Deck item says (a type, or its subtype); empty when unknown. */
  kind: string;
  /** Straight to the matching slide, heading or video moment when there is one, else the document. */
  link: string;
}

/** The link itself when it is a web address (http or https), else null: nothing else is opened or copied. */
function webLink(link: string | null | undefined): string | null {
  if (!link) return null;
  try {
    const { protocol } = new URL(link);
    return protocol === "https:" || protocol === "http:" ? link : null;
  } catch {
    return null;
  }
}

/**
 * The best `limit` documents of a search, in the order it ranks them, one row per document however
 * many of its passages matched. A document with no web link (http or https) is left out: it could
 * be neither opened nor shared.
 */
export function topMaterials(response: SmartSearchResponse | undefined, limit = 4): RelatedMaterial[] {
  if (!response) return [];
  const titles = new Map<string, string>(response.contents.map((c) => [String(c.contentId), c.description]));
  const kinds = new Map<string, string>(response.contents.map((c) => [String(c.contentId), c.contentSubtype || c.contentType || ""]));
  const seen = new Set<string>();
  const out: RelatedMaterial[] = [];
  for (const source of response.sources) {
    if (seen.has(source.documentId)) continue;
    const link = webLink(source.nativeLink) ?? webLink(source.driveLink);
    if (!link) continue;
    seen.add(source.documentId);
    out.push({ documentId: source.documentId, title: titles.get(source.documentId) || source.title, kind: kinds.get(source.documentId) ?? "", link });
    if (out.length === limit) break;
  }
  return out;
}
