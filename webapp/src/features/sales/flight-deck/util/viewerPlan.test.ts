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
import { isBlockedLink, viewerPlanOf } from "./viewerPlan";

const plan = (over: Record<string, unknown>, blocked: string[] = []) => viewerPlanOf({ contentType: "external", contentSubtype: "generic", contentLink: "https://example.com/page", ...over } as Parameters<typeof viewerPlanOf>[0], blocked);

describe("viewerPlanOf", () => {
  it("frames a Google file or a YouTube video at once", () => {
    expect(plan({ contentType: "slides", contentLink: "https://docs.google.com/presentation/d/abc/edit" })).toEqual({ kind: "frame", src: "https://docs.google.com/presentation/d/abc/embed" });
    expect(plan({ contentType: "youtube", contentLink: "https://youtu.be/abcdefghijk" })).toEqual({ kind: "frame", src: "https://www.youtube.com/embed/abcdefghijk" });
  });
  it("asks the backend about any other address", () => {
    expect(plan({})).toEqual({ kind: "check", link: "https://example.com/page" });
    expect(plan({ contentType: "slides", contentLink: "https://example.com/deck" })).toEqual({ kind: "check", link: "https://example.com/deck" });
  });
  it("sends a course or Salesforce item, a Drive folder and a blocked site straight to a new tab", () => {
    expect(plan({ contentType: "lms", contentLink: "https://lms.example.com/c" })).toEqual({ kind: "tab", link: "https://lms.example.com/c", why: "course" });
    expect(plan({ contentType: "salesforce", contentLink: "https://sf.example.com/x" })).toMatchObject({ kind: "tab", why: "course" });
    expect(plan({ contentLink: "https://drive.google.com/drive/folders/abc" })).toMatchObject({ kind: "tab", why: "folder" });
    expect(plan({ contentLink: "https://wiki.example.com/page" }, ["https://wiki.example.com"])).toMatchObject({ kind: "tab", why: "blocked" });
  });
  it("never uses an address that isn't https", () => {
    for (const contentLink of ["http://example.com/x", "javascript:alert(1)", "ftp://example.com/x", "not a link", ""]) expect(plan({ contentLink })).toEqual({ kind: "tab", link: null, why: "unsafe" });
  });
});

describe("isBlockedLink", () => {
  it("matches an address, a page of the same site, and a subdomain, however it is written", () => {
    expect(isBlockedLink("https://wiki.example.com/a/b", ["https://wiki.example.com/a"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/other", ["wiki.example.com"])).toBe(true);
    expect(isBlockedLink("https://team.wiki.example.com/x", ["wiki.example.com"])).toBe(true);
    expect(isBlockedLink("https://WIKI.example.com/x", ["Wiki.Example.com"])).toBe(true);
  });
  it("keeps to the part of a site that an entry names, on a whole path name", () => {
    expect(isBlockedLink("https://wiki.example.com/hr", ["https://wiki.example.com/hr"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/hr/", ["wiki.example.com/hr/"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/hr/policies", ["wiki.example.com/hr"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/other", ["https://wiki.example.com/hr"])).toBe(false);
    expect(isBlockedLink("https://wiki.example.com/hrx", ["https://wiki.example.com/hr"])).toBe(false);
    expect(isBlockedLink("https://wiki.example.com/anything", ["https://wiki.example.com/"])).toBe(true);
  });
  it("reads an entry the same way with or without https://, so a path with a space or a capital still matches", () => {
    expect(isBlockedLink("https://wiki.example.com/hr%20policies", ["wiki.example.com/hr policies"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/hr%20policies", ["https://wiki.example.com/hr policies"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/hr%20policies/2026", ["wiki.example.com/hr policies"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/hr%20other", ["wiki.example.com/hr policies"])).toBe(false);
    expect(isBlockedLink("https://wiki.example.com/hr", ["wiki.example.com:8443/hr"])).toBe(true);
    expect(isBlockedLink("https://wiki.example.com/hr", ["not a site/hr"])).toBe(false);
  });
  it("doesn't take an entry for the start of an address: a longer site name is another site", () => {
    expect(isBlockedLink("https://wiki.example.com.evil.io/page", ["https://wiki.example.com"])).toBe(false);
    expect(isBlockedLink("https://wiki.example.com.evil.io/page", ["wiki.example.com"])).toBe(false);
    expect(plan({ contentLink: "https://wiki.example.com.evil.io/page" }, ["https://wiki.example.com"])).toEqual({ kind: "check", link: "https://wiki.example.com.evil.io/page" });
  });
  it("doesn't match another site, a look-alike, or an empty entry", () => {
    expect(isBlockedLink("https://example.com/x", ["wiki.example.com"])).toBe(false);
    expect(isBlockedLink("https://notwiki.example.com.evil.io/x", ["wiki.example.com"])).toBe(false);
    expect(isBlockedLink("https://example.com/x", ["", "  "])).toBe(false);
    expect(isBlockedLink("not a link", ["example.com"])).toBe(false);
    expect(isBlockedLink("https://example.com", [])).toBe(false);
  });
});
