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

import { useSyncExternalStore } from "react";
import { SIGNING_OUT_EVENT } from "@constants/appEvents";

/** Where the unposted own-post text is kept for this browser tab, so closing the dialog or reloading doesn't lose it. */
export const OWN_POST_DRAFT_KEY = "amplify.ownPostDraft";

/** Session storage key for the draft's photo list (order, names, alt text); the files are in IndexedDB. */
export const OWN_POST_DRAFT_PHOTOS_KEY = "amplify.ownPostDraftPhotos";

/** Session storage key for what the draft is about (a category code from GET /categories). */
export const OWN_POST_DRAFT_CATEGORY_KEY = "amplify.ownPostDraftCategory";

/** The kept draft, or "" when there is none (or storage is off). */
export function readOwnPostDraft(): string {
  try {
    return window.sessionStorage.getItem(OWN_POST_DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Keeps `text` as the draft; "" removes it. */
export function writeOwnPostDraft(text: string): void {
  try {
    if (text) window.sessionStorage.setItem(OWN_POST_DRAFT_KEY, text);
    else window.sessionStorage.removeItem(OWN_POST_DRAFT_KEY);
  } catch {
    // Storage off (private mode): the draft still lasts while the page is open.
  }
  notifyOwnPostDraftChanged();
}

/** What the kept draft is about (a category code), or "" when none was picked (or storage is off). */
export function readOwnPostDraftCategory(): string {
  try {
    return window.sessionStorage.getItem(OWN_POST_DRAFT_CATEGORY_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Keeps what the draft is about; "" removes it. It goes with the draft: when posted, discarded or on sign-out. */
export function writeOwnPostDraftCategory(code: string): void {
  try {
    if (code) window.sessionStorage.setItem(OWN_POST_DRAFT_CATEGORY_KEY, code);
    else window.sessionStorage.removeItem(OWN_POST_DRAFT_CATEGORY_KEY);
  } catch {
    // Storage off (private mode): the choice still lasts while the page is open.
  }
}

// Session storage raises no event in the tab that wrote it, so the draft's writers tell the indicators here.
const listeners = new Set<() => void>();

/** Tells everything showing the draft indicator that the draft (text or photos) changed. */
export function notifyOwnPostDraftChanged(): void {
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// A string, so useSyncExternalStore sees an unchanged draft as the same snapshot.
function snapshot(): string {
  let photos = 0;
  try {
    const raw = window.sessionStorage.getItem(OWN_POST_DRAFT_PHOTOS_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    photos = Array.isArray(list) ? list.length : 0;
  } catch {
    photos = 0;
  }
  return JSON.stringify({ text: readOwnPostDraft().trim(), photos });
}

/** A kept draft as the indicators show it. */
export interface OwnPostDraftSummary {
  /** The draft's text, trimmed; "" when it has only photos. */
  text: string;
  photos: number;
}

/** The kept draft (text or photos), or null when there is none; updates as the draft changes in this tab. */
export function useOwnPostDraft(): OwnPostDraftSummary | null {
  const value = useSyncExternalStore(subscribe, snapshot, snapshot);
  const parsed = JSON.parse(value) as OwnPostDraftSummary;
  return parsed.text || parsed.photos > 0 ? parsed : null;
}

/** The start of a draft's text for an indicator: its first line, cut at `max` characters with an ellipsis. */
export function draftPreview(text: string, max = 60): string {
  const line = text.split("\n").find((l) => l.trim() !== "")?.trim() ?? "";
  const chars = [...line];
  return chars.length > max ? `${chars.slice(0, max).join("").trimEnd()}…` : line;
}

/**
 * Removes the draft once `sent` is posted, only when it is still that text: a post that finishes after the dialog
 * closed (or after the person started another draft) never erases newer text.
 */
export function clearOwnPostDraftIfSent(sent: string): void {
  if (readOwnPostDraft().trim() !== sent.trim()) return;
  writeOwnPostDraft("");
  writeOwnPostDraftCategory("");
}

// Registered at module load, as the sales access cache does, so a sign-out from anywhere removes the draft before
// someone else signs in to this tab.
if (typeof window !== "undefined") {
  window.addEventListener(SIGNING_OUT_EVENT, () => {
    writeOwnPostDraft("");
    writeOwnPostDraftCategory("");
  });
}
