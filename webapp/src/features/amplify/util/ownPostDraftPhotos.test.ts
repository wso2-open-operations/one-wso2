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

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { OWN_POST_DRAFT_PHOTOS_KEY, draftPreview, useOwnPostDraft, writeOwnPostDraft } from "./ownPostDraft";
import {
  clearAllDraftPhotos,
  clearDraftPhotos,
  keepDraftPhotos,
  readDraftPhotoList,
  readDraftPhotos,
  setDraftPhotoFilesForTests,
  type DraftPhotoFiles,
  type StoredDraftPhoto,
} from "./ownPostDraftPhotos";

function memoryFiles(): DraftPhotoFiles & { map: Map<string, Blob> } {
  const map = new Map<string, Blob>();
  return {
    map,
    put: async (key, file) => void map.set(key, file),
    get: async (key) => map.get(key),
    remove: async (keys) => keys.forEach((k) => map.delete(k)),
    clear: async () => map.clear(),
  };
}

const photo = (key: string, alt = ""): StoredDraftPhoto => ({
  key,
  name: `${key}.png`,
  type: "image/png",
  alt,
  file: new File([key], `${key}.png`, { type: "image/png" }),
});

describe("own-post draft photos", () => {
  let files: ReturnType<typeof memoryFiles>;
  beforeEach(() => {
    window.sessionStorage.clear();
    files = memoryFiles();
    setDraftPhotoFilesForTests(files);
  });
  afterEach(() => setDraftPhotoFilesForTests(undefined));

  it("keeps the photos in order with their alt text, and reads them back with their files", async () => {
    await keepDraftPhotos([photo("a", "Team"), photo("b")]);
    const back = await readDraftPhotos();
    expect(back.map((p) => [p.key, p.alt, p.file.name, p.file.type])).toEqual([
      ["a", "Team", "a.png", "image/png"],
      ["b", "", "b.png", "image/png"],
    ]);
    expect(back[0].file.size).toBe(1);
  });

  it("stores a file once and drops the files of removed photos", async () => {
    await keepDraftPhotos([photo("a"), photo("b")]);
    await keepDraftPhotos([photo("b", "changed alt")]);
    expect([...files.map.keys()]).toEqual(["b"]);
    expect(readDraftPhotoList()).toEqual([{ key: "b", name: "b.png", type: "image/png", alt: "changed alt" }]);
  });

  it("leaves out a photo whose file is gone", async () => {
    await keepDraftPhotos([photo("a"), photo("b")]);
    files.map.delete("a");
    expect((await readDraftPhotos()).map((p) => p.key)).toEqual(["b"]);
  });

  it("forgets the draft's photos, list and files", async () => {
    await keepDraftPhotos([photo("a")]);
    await clearDraftPhotos();
    expect(readDraftPhotoList()).toEqual([]);
    expect(files.map.size).toBe(0);
  });

  it("removes every kept file on sign-out, not only this tab's", async () => {
    await files.put("other-tab", new Blob(["x"]));
    await keepDraftPhotos([photo("a")]);
    await clearAllDraftPhotos();
    expect(files.map.size).toBe(0);
    expect(window.sessionStorage.getItem(OWN_POST_DRAFT_PHOTOS_KEY)).toBeNull();
  });

  it("without IndexedDB keeps the list but brings no photos back", async () => {
    setDraftPhotoFilesForTests(null);
    await keepDraftPhotos([photo("a")]);
    expect(readDraftPhotoList()).toHaveLength(1);
    expect(await readDraftPhotos()).toEqual([]);
  });

  it("ignores a list that isn't one", () => {
    window.sessionStorage.setItem(OWN_POST_DRAFT_PHOTOS_KEY, JSON.stringify([{ key: 1 }, "x", { key: "a" }]));
    expect(readDraftPhotoList()).toEqual([]);
    window.sessionStorage.setItem(OWN_POST_DRAFT_PHOTOS_KEY, "not json");
    expect(readDraftPhotoList()).toEqual([]);
  });
});

describe("useOwnPostDraft", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    setDraftPhotoFilesForTests(memoryFiles());
  });
  afterEach(() => setDraftPhotoFilesForTests(undefined));

  it("is null without a draft and follows the text and photos as they change", async () => {
    const { result } = renderHook(() => useOwnPostDraft());
    expect(result.current).toBeNull();
    act(() => writeOwnPostDraft("  Hello world  "));
    expect(result.current).toEqual({ text: "Hello world", photos: 0 });
    await act(() => keepDraftPhotos([photo("a"), photo("b")]));
    expect(result.current).toEqual({ text: "Hello world", photos: 2 });
    act(() => writeOwnPostDraft(""));
    expect(result.current).toEqual({ text: "", photos: 2 });
    await act(() => clearDraftPhotos());
    expect(result.current).toBeNull();
  });
});

describe("draftPreview", () => {
  it("takes the first non-empty line and cuts it with an ellipsis", () => {
    expect(draftPreview("\n  First line here  \nsecond")).toBe("First line here");
    expect(draftPreview("abcdefghij", 5)).toBe("abcde…");
    expect(draftPreview("")).toBe("");
  });
});
