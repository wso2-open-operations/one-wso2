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


// Showing a mention: the keywords marked in the line, and who said it.

import type { MentionRole, TrackerMention } from "../types";

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface TextPart {
  text: string;
  /** True for a stretch that is one of the keywords. */
  match: boolean;
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** A keyword that begins or ends with a symbol ("C++") has no word edge to check there. */
const edge = (word: string, side: "start" | "end"): string =>
  WORD_CHAR.test(side === "start" ? word[0] : word[word.length - 1]) ? "\\b" : "";

const dedupe = (values: readonly string[]): string[] =>
  [...new Set(values.map((v) => v.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);

/** The stretches of the text that hold one of the phrases, whole words, any case. */
function phraseRanges(text: string, phrases: readonly string[]): [number, number][] {
  const words = dedupe(phrases);
  if (words.length === 0) return [];
  const pattern = new RegExp(
    words.map((w) => `${edge(w, "start")}${escapeRegExp(w)}${edge(w, "end")}`).join("|"),
    "giu",
  );
  return Array.from(text.matchAll(pattern), (m) => [m.index, m.index + m[0].length] as [number, number]);
}

/**
 * Splits a line into plain and keyword stretches, the longest keyword first so "Kong Gateway"
 * is one stretch and not "Kong" and a leftover. This follows the backend's matching: any case,
 * whole words, a keyword of one word also with an "s" or "es" after it ("APIs"), and a keyword
 * inside one of the tracker's exclusion phrases ("Hong Kong" for Kong) is not marked. A keyword
 * inside a longer word is left plain. The pieces always join back to the text.
 */
export function markKeywords(
  text: string,
  keywords: readonly string[],
  exclusions: readonly string[] = [],
): TextPart[] {
  const words = dedupe(keywords);
  if (!text || words.length === 0) return [{ text, match: false }];
  const alternatives = words.map((w) => {
    const plural = /\s/.test(w) || !WORD_CHAR.test(w[w.length - 1]) ? "" : "(?:es|s)?";
    return `${edge(w, "start")}${escapeRegExp(w)}${plural}${edge(w, "end")}`;
  });
  const pattern = new RegExp(alternatives.join("|"), "giu");
  const excluded = phraseRanges(text, exclusions);
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const start = m.index;
    const end = start + m[0].length;
    if (excluded.some(([from, to]) => start >= from && end <= to)) continue;
    if (start > last) parts.push({ text: text.slice(last, start), match: false });
    parts.push({ text: m[0], match: true });
    last = end;
  }
  if (last < text.length) parts.push({ text: text.slice(last), match: false });
  return parts.length > 0 ? parts : [{ text, match: false }];
}

/** How a side is named on screen. Choreo Labs is the company that sells; the other side is the prospect. */
export const ROLE_LABEL: Record<MentionRole, string> = {
  CUSTOMER: "Prospect",
  WSO2: "Choreo Labs",
  UNKNOWN: "Unknown",
};

/** Which mentions to show: everyone's, or one side's. */
export type SideFilter = "ALL" | "CUSTOMER" | "WSO2";

export function filterBySide(mentions: readonly TrackerMention[], side: SideFilter): TrackerMention[] {
  return side === "ALL" ? [...mentions] : mentions.filter((m) => m.authorRole === side);
}

/** The mentions that hold one keyword, or all of them when none is picked. */
export function filterByKeyword(mentions: readonly TrackerMention[], keyword: string | null): TrackerMention[] {
  if (keyword === null) return [...mentions];
  return mentions.filter((m) => m.keywords.includes(keyword));
}
