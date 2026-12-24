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

import { SIGNING_OUT_EVENT } from "@constants/appEvents";
import { notifyOwnPostDraftChanged, OWN_POST_DRAFT_PHOTOS_KEY } from "./ownPostDraft";

/**
 * The photos of the unposted own post, kept with the draft text so a draft opened from another page or after a
 * reload still has them. The files go to IndexedDB (too large for session storage); their order, names and alt text
 * go to session storage next to the text, so this tab's draft knows which files are its own. Nothing here leaves the
 * browser: the photos are uploaded to LinkedIn only when the post is sent.
 */


/** Kept files older than this are removed when the store opens: drafts of tabs closed long ago. */
export const DRAFT_PHOTO_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** One kept photo as the list records it. */
export interface DraftPhotoMeta {
  key: string;
  name: string;
  type: string;
  alt: string;
}

/** One kept photo, file included. */
export interface StoredDraftPhoto extends DraftPhotoMeta {
  file: File;
}

/** Where the files live. IndexedDB in the browser; tests swap in their own. */
export interface DraftPhotoFiles {
  put(key: string, file: Blob): Promise<void>;
  get(key: string): Promise<Blob | undefined>;
  remove(keys: readonly string[]): Promise<void>;
  /** Removes every kept file, or only those saved before `before` (epoch ms). */
  clear(before?: number): Promise<void>;
}

const DB_NAME = "amplify-drafts";
const STORE = "ownPostPhotos";

interface FileRecord {
  key: string;
  file: Blob;
  savedAt: number;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** The IndexedDB store, or null where IndexedDB isn't available (some private modes, tests). */
export function indexedDbDraftPhotoFiles(): DraftPhotoFiles | null {
  if (typeof indexedDB === "undefined") return null;
  let opened: Promise<IDBDatabase> | null = null;
  const db = () => {
    opened ??= new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const store = req.result.createObjectStore(STORE, { keyPath: "key" });
        store.createIndex("savedAt", "savedAt");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return opened;
  };
  const store = async (mode: IDBTransactionMode) => (await db()).transaction(STORE, mode).objectStore(STORE);
  return {
    async put(key, file) {
      await request((await store("readwrite")).put({ key, file, savedAt: Date.now() } satisfies FileRecord));
    },
    async get(key) {
      const record = (await request((await store("readonly")).get(key))) as FileRecord | undefined;
      return record?.file;
    },
    async remove(keys) {
      const s = await store("readwrite");
      await Promise.all(keys.map((k) => request(s.delete(k))));
    },
    async clear(before) {
      const s = await store("readwrite");
      if (before === undefined) {
        await request(s.clear());
        return;
      }
      await new Promise<void>((resolve, reject) => {
        const req = s.index("savedAt").openCursor(IDBKeyRange.upperBound(before, true));
        req.onsuccess = () => {
          const cursor = req.result;
          if (!cursor) return resolve();
          cursor.delete();
          cursor.continue();
        };
        req.onerror = () => reject(req.error);
      });
    },
  };
}

let files: DraftPhotoFiles | null | undefined;
let swept = false;
const filesNow = (): DraftPhotoFiles | null => {
  if (files === undefined) files = indexedDbDraftPhotoFiles();
  if (files && !swept) {
    swept = true;
    void files.clear(Date.now() - DRAFT_PHOTO_MAX_AGE_MS).catch(() => undefined);
  }
  return files;
};

/** For tests: the file store to use, or null for none; undefined goes back to IndexedDB. */
export function setDraftPhotoFilesForTests(next: DraftPhotoFiles | null | undefined): void {
  files = next;
  swept = next !== undefined;
}

/** The draft's photo list, or [] when there is none (or storage is off). */
export function readDraftPhotoList(): DraftPhotoMeta[] {
  try {
    const raw = window.sessionStorage.getItem(OWN_POST_DRAFT_PHOTOS_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is DraftPhotoMeta =>
        typeof p === "object" && p !== null && typeof p.key === "string" && typeof p.name === "string" &&
        typeof p.type === "string" && typeof p.alt === "string",
    );
  } catch {
    return [];
  }
}

function writeDraftPhotoList(list: readonly DraftPhotoMeta[]): void {
  try {
    if (list.length) window.sessionStorage.setItem(OWN_POST_DRAFT_PHOTOS_KEY, JSON.stringify(list));
    else window.sessionStorage.removeItem(OWN_POST_DRAFT_PHOTOS_KEY);
  } catch {
    // Storage off: the photos still last while the page is open.
  }
  notifyOwnPostDraftChanged();
}

/**
 * Keeps `photos` as the draft's photos, in order: stores files that are new, drops files no longer in the list, and
 * records the order and alt text. Saving files is best effort; a photo whose file couldn't be kept just won't come
 * back after a reload.
 */
export async function keepDraftPhotos(photos: readonly StoredDraftPhoto[]): Promise<void> {
  const before = readDraftPhotoList();
  const list = photos.map(({ key, name, type, alt }) => ({ key, name, type, alt }));
  writeDraftPhotoList(list);
  const store = filesNow();
  if (!store) return;
  const known = new Set(before.map((p) => p.key));
  const now = new Set(list.map((p) => p.key));
  try {
    await Promise.all(photos.filter((p) => !known.has(p.key)).map((p) => store.put(p.key, p.file)));
    const gone = before.filter((p) => !now.has(p.key)).map((p) => p.key);
    if (gone.length) await store.remove(gone);
  } catch {
    // Best effort, as above.
  }
}

/** The draft's photos with their files, in order; a photo whose file is gone is left out. */
export async function readDraftPhotos(): Promise<StoredDraftPhoto[]> {
  const list = readDraftPhotoList();
  const store = filesNow();
  if (!list.length || !store) return [];
  const found = await Promise.all(
    list.map(async (meta) => {
      try {
        const blob = await store.get(meta.key);
        return blob ? { ...meta, file: new File([blob], meta.name, { type: meta.type }) } : null;
      } catch {
        return null;
      }
    }),
  );
  return found.filter((p): p is StoredDraftPhoto => p !== null);
}

/** Forgets the draft's photos: the list and its files. */
export async function clearDraftPhotos(): Promise<void> {
  const keys = readDraftPhotoList().map((p) => p.key);
  writeDraftPhotoList([]);
  const store = filesNow();
  if (!store || !keys.length) return;
  try {
    await store.remove(keys);
  } catch {
    // Best effort; old files are swept after DRAFT_PHOTO_MAX_AGE_MS.
  }
}

/** On sign-out: every kept file goes, not only this tab's, so the next person on this browser finds none. */
export async function clearAllDraftPhotos(): Promise<void> {
  writeDraftPhotoList([]);
  try {
    await filesNow()?.clear();
  } catch {
    // Best effort.
  }
}

// Registered at module load, like the text's: a sign-out removes every kept photo before someone else signs in.
if (typeof window !== "undefined") {
  window.addEventListener(SIGNING_OUT_EVENT, () => void clearAllDraftPhotos());
}
