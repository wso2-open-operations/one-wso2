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


// Checking a tracker before it is sent, with the backend's own limits, so a mistake is told next
// to the field. The backend checks again and is the one that decides.

import type { TrackerType } from "../types";

export const TRACKER_TYPES: readonly { value: TrackerType; label: string }[] = [
  { value: "COMPETITOR", label: "Competitor" },
  { value: "TOPIC", label: "Topic" },
  { value: "PRODUCT", label: "Product" },
  { value: "OBJECTION", label: "Objection" },
];

export const MAX_NAME_LENGTH = 80;
export const MIN_KEYWORD_LENGTH = 2;
export const MAX_KEYWORD_LENGTH = 100;
export const MAX_KEYWORDS = 20;
export const MAX_EXCLUSIONS = 10;

/**
 * One entry per line; blanks and repeats (any case) dropped. A comma stays part of the entry, as
 * the backend allows one ("Acme, Inc."), so an edit gives back what it was opened with.
 */
export function parseKeywords(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const word = raw.trim().replace(/\s+/g, " ");
    if (!word || seen.has(word.toLowerCase())) continue;
    seen.add(word.toLowerCase());
    out.push(word);
  }
  return out;
}

/** Exclusions are listed the same way as keywords. */
export const parseExclusions = parseKeywords;

export interface TrackerDraft {
  name: string;
  keywords: string;
  exclusions?: string;
}

type DraftErrors = { name?: string; keywords?: string; exclusions?: string };

/** What is wrong with a draft, by field; empty when it can be sent. */
export function trackerErrors(draft: TrackerDraft): DraftErrors {
  const errors: DraftErrors = {};
  const name = draft.name.trim();
  if (!name) errors.name = "Give it a name.";
  else if (name.length > MAX_NAME_LENGTH) errors.name = `A name is at most ${MAX_NAME_LENGTH} characters.`;

  const words = parseKeywords(draft.keywords);
  if (words.length === 0) errors.keywords = "Add at least one keyword.";
  else if (words.length > MAX_KEYWORDS) {
    errors.keywords = `A tracker holds at most ${MAX_KEYWORDS} keywords; this has ${words.length}.`;
  } else {
    const bad = words.find(
      (w) => w.length < MIN_KEYWORD_LENGTH || w.length > MAX_KEYWORD_LENGTH || !/[\p{L}\p{N}]/u.test(w),
    );
    if (bad !== undefined) {
      errors.keywords =
        `"${bad}" is not a keyword: ${MIN_KEYWORD_LENGTH} to ${MAX_KEYWORD_LENGTH} characters, ` +
        "with a letter or a digit.";
    }
  }

  const phrases = parseExclusions(draft.exclusions ?? "");
  if (phrases.length > MAX_EXCLUSIONS) {
    errors.exclusions = `A tracker holds at most ${MAX_EXCLUSIONS} exclusions; this has ${phrases.length}.`;
  } else {
    const bad = phrases.find((w) => w.length < MIN_KEYWORD_LENGTH || w.length > MAX_KEYWORD_LENGTH);
    if (bad !== undefined) {
      errors.exclusions = `"${bad}" is not an exclusion: ${MIN_KEYWORD_LENGTH} to ${MAX_KEYWORD_LENGTH} characters.`;
    }
  }
  return errors;
}
