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

import { describe, expect, it } from "vitest";
import { embedUrlOf, isValidPictureValue, pictureOf, sceneOfValue, sceneValue } from "./contentPicture";

const item = (over: Record<string, unknown>) => ({ contentType: "slides", contentSubtype: null, contentLink: "https://docs.google.com/presentation/d/abc123/edit", thumbnail: null, ...over }) as Parameters<typeof pictureOf>[0];

describe("flight picture values", () => {
  it("accepts the Choreo Labs picture as a chosen picture", () => {
    expect(sceneOfValue(sceneValue("choreo"))).toBe("choreo");
    expect(isValidPictureValue("scene:choreo")).toBe(true);
    expect(pictureOf(item({ thumbnail: "scene:choreo" }))).toEqual({ kind: "scene", scene: "choreo" });
  });

  it("round trips a scene, and rejects names that don't exist", () => {
    expect(sceneOfValue(sceneValue("radar"))).toBe("radar");
    expect(sceneOfValue("scene:nope")).toBeNull();
    expect(sceneOfValue("https://x.com/a.png")).toBeNull();
    expect(sceneOfValue(null)).toBeNull();
  });
  it("accepts empty, a scene or an https address only", () => {
    for (const ok of ["", "  ", "scene:deck", "https://x.com/a.png"]) expect(isValidPictureValue(ok)).toBe(true);
    for (const bad of ["http://x.com/a.png", "scene:nope", "javascript:alert(1)", "x.png", "https://", "https://[bad]", "https://a b.com"]) expect(isValidPictureValue(bad)).toBe(false);
  });
});

describe("embedUrlOf", () => {
  it("frames Slides, Sheets, YouTube, Docs and Drive files", () => {
    expect(embedUrlOf(item({}))).toBe("https://docs.google.com/presentation/d/abc123/embed");
    expect(embedUrlOf(item({ contentType: "gsheet", contentLink: "https://docs.google.com/spreadsheets/d/s1/edit#gid=0" }))).toBe("https://docs.google.com/spreadsheets/d/s1/htmlview");
    expect(embedUrlOf(item({ contentType: "youtube", contentLink: "https://www.youtube.com/watch?v=abcdefghijk" }))).toBe("https://www.youtube.com/embed/abcdefghijk");
    expect(embedUrlOf(item({ contentType: "youtube", contentLink: "https://youtu.be/abcdefghijk" }))).toBe("https://www.youtube.com/embed/abcdefghijk");
    expect(embedUrlOf(item({ contentType: "youtube", contentLink: "https://www.youtube.com/playlist?list=PL123" }))).toBe("https://www.youtube.com/embed/videoseries?list=PL123");
    expect(embedUrlOf(item({ contentType: "external", contentSubtype: "gdoc", contentLink: "https://docs.google.com/document/d/d1/edit" }))).toBe("https://docs.google.com/document/d/d1/preview");
    expect(embedUrlOf(item({ contentType: "external", contentSubtype: "pdf", contentLink: "https://drive.google.com/file/d/f1/view" }))).toBe("https://drive.google.com/file/d/f1/preview");
    expect(embedUrlOf(item({ contentType: "external", contentSubtype: "generic", contentLink: "https://drive.google.com/open?id=f2" }))).toBe("https://drive.google.com/file/d/f2/preview");
  });
  it("gives nothing for what can't be framed, or for unsafe links", () => {
    expect(embedUrlOf(item({ contentType: "lms" }))).toBeNull();
    expect(embedUrlOf(item({ contentType: "external", contentSubtype: "generic", contentLink: "https://example.com/page" }))).toBeNull();
    expect(embedUrlOf(item({ contentType: "youtube", contentLink: "https://www.youtube.com/" }))).toBeNull();
    expect(embedUrlOf(item({ contentLink: "http://docs.google.com/presentation/d/abc/edit" }))).toBeNull();
    expect(embedUrlOf(item({ contentLink: "https://evil.com/presentation/d/abc/edit" }))).toBeNull();
    expect(embedUrlOf(item({ contentLink: "not a link" }))).toBeNull();
  });
});

describe("pictureOf", () => {
  it("prefers a chosen flight picture, then an https address, then the item itself, then automatic", () => {
    expect(pictureOf(item({ thumbnail: "scene:climb" }))).toEqual({ kind: "scene", scene: "climb" });
    expect(pictureOf(item({ thumbnail: "https://x.com/a.png" }))).toEqual({ kind: "image", url: "https://x.com/a.png" });
    expect(pictureOf(item({}))).toEqual({ kind: "embed", url: "https://docs.google.com/presentation/d/abc123/embed" });
    expect(pictureOf(item({ contentType: "lms" }))).toEqual({ kind: "auto" });
  });
  it("ignores a picture value that is neither", () => {
    expect(pictureOf(item({ thumbnail: "http://x.com/a.png" })).kind).toBe("embed");
    expect(pictureOf(item({ thumbnail: "scene:nope", contentType: "lms" }))).toEqual({ kind: "auto" });
  });
});
