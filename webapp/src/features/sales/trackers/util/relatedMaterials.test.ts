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
import type { SmartSearchResponse, SmartSearchSource } from "@features/sales/smartSearch/api/smartSearchTypes";
import { mergeMaterials, topMaterials, type RelatedMaterial } from "./relatedMaterials";

const source = (over: Partial<SmartSearchSource>): SmartSearchSource => ({
  content: "",
  title: "Doc",
  page: 1,
  similarityScore: 0.9,
  documentId: "1",
  unitLabel: "Slide",
  fileExtension: "pptx",
  source: "drive",
  driveLink: "https://docs.google.com/document/d/doc/edit",
  nativeLink: "",
  ...over,
});

const response = (sources: SmartSearchSource[], contents: SmartSearchResponse["contents"] = []): SmartSearchResponse => ({
  answer: null,
  sources,
  contents,
});

describe("topMaterials", () => {
  it("keeps results with no document id apart, each under its own link", () => {
    const got = topMaterials(
      response([
        source({ documentId: "", title: "First", driveLink: "https://docs.google.com/document/d/a" }),
        source({ documentId: "", title: "Second", driveLink: "https://docs.google.com/document/d/b" }),
      ]),
      "kong",
    );
    expect(got.map((m) => m.link)).toEqual(["https://docs.google.com/document/d/a", "https://docs.google.com/document/d/b"]);
    expect(got[0].passage.source.title).toBe("First");
    expect(got[1].passage.source.title).toBe("Second");
  });

  it("is empty before a search has answered", () => {
    expect(topMaterials(undefined, "kong")).toEqual([]);
  });

  it("gives one row per document in the order ranked, the content's own title first", () => {
    const got = topMaterials(
      response(
        [
          source({ documentId: "7", title: "Deck.pptx", nativeLink: "https://docs.google.com/document/d/deck#slide=4" }),
          source({ documentId: "7", title: "Deck.pptx", page: 9 }),
          source({ documentId: "8", title: "Sheet", driveLink: "https://docs.google.com/document/d/sheet" }),
        ],
        [{ contentId: 7, description: "Kong comparison", createdOn: "2026-01-01 00:00:00", contentType: "FILE", contentSubtype: null }],
      ),
      "kong",
    );
    expect(got.map(({ documentId, title, kind, link }) => ({ documentId, title, kind, link }))).toEqual([
      { documentId: "7", title: "Kong comparison", kind: "FILE", link: "https://docs.google.com/document/d/deck#slide=4" },
      { documentId: "8", title: "Sheet", kind: "", link: "https://docs.google.com/document/d/sheet" },
    ]);
  });

  it("carries the Library's result group and the passage whose link the row uses", () => {
    const first = source({ documentId: "7", title: "Deck.pptx", driveLink: "", nativeLink: "" });
    const linked = source({ documentId: "7", title: "Deck.pptx", page: 9, driveLink: "https://docs.google.com/document/d/deck" });
    const [row] = topMaterials(response([first, linked, source({ documentId: "8" })]), "kong");
    expect(row.group.documentId).toBe("7");
    expect(row.group.passages).toHaveLength(2);
    expect(row.passage.source).toBe(linked);
    expect(row.passage.location).toBe("Slide 9");
  });

  it("builds the passage's embed address for a Google Slides link", () => {
    const [row] = topMaterials(
      response([
        source({ documentId: "7", driveLink: "https://docs.google.com/presentation/d/abc123/edit", page: 3 }),
      ]),
      "kong",
    );
    expect(row.passage.embedUrl).toBe("https://docs.google.com/presentation/d/abc123/embed?slide=3");
  });

  it("stops at the limit and leaves out a document with no link", () => {
    const sources = [
      source({ documentId: "1", driveLink: "", nativeLink: "" }),
      source({ documentId: "2" }),
      source({ documentId: "3" }),
      source({ documentId: "4" }),
    ];
    expect(topMaterials(response(sources), "kong", 2).map((m) => m.documentId)).toEqual(["2", "3"]);
  });

  it("leaves out a link the Library would not open, and falls back to the other link", () => {
    const got = topMaterials(
      response([
        source({ documentId: "1", driveLink: "javascript:alert(1)", nativeLink: "" }),
        source({
          documentId: "2",
          nativeLink: "data:text/html,x",
          driveLink: "https://docs.google.com/document/d/two/edit",
        }),
        source({ documentId: "3", nativeLink: "not a link", driveLink: "" }),
      ]),
      "kong",
    );
    expect(got.map((m) => [m.documentId, m.link])).toEqual([["2", "https://docs.google.com/document/d/two/edit"]]);
  });

  it("uses the Library's open address: plain http and hosts that are not Google's are left out", () => {
    const got = topMaterials(
      response([
        source({ documentId: "1", driveLink: "http://docs.google.com/document/d/plain/edit" }),
        source({ documentId: "2", driveLink: "https://docs.google.com.attacker.example/document/d/x/edit" }),
        source({ documentId: "3", driveLink: "https://other.example/file", nativeLink: "https://other.example/deep" }),
        source({ documentId: "4", driveLink: "https://docs.google.com/document/d/ok/edit" }),
      ]),
      "kong",
    );
    expect(got.map((m) => [m.documentId, m.link])).toEqual([["4", "https://docs.google.com/document/d/ok/edit"]]);
  });

  it("opens a reference at its own https link, and a link equal to the passage's openUrl", () => {
    const [ref] = topMaterials(
      response([source({ documentId: "9", fileExtension: "reference", driveLink: "https://vendor.example/page" })]),
      "kong",
    );
    expect(ref.link).toBe("https://vendor.example/page");
    expect(ref.link).toBe(ref.passage.openUrl);
  });
});

describe("mergeMaterials", () => {
  const row = (key: string): RelatedMaterial => ({ group: { key } }) as unknown as RelatedMaterial;
  const keys = (rows: RelatedMaterial[]) => rows.map((r) => r.group.key);

  it("is empty with no lists, or only empty ones", () => {
    expect(mergeMaterials([])).toEqual([]);
    expect(mergeMaterials([[], []])).toEqual([]);
  });

  it("takes the best of each list in turn, by rank", () => {
    const merged = mergeMaterials([[row("a1"), row("a2"), row("a3")], [row("b1"), row("b2")]], 10);
    expect(keys(merged)).toEqual(["a1", "b1", "a2", "b2", "a3"]);
  });

  it("leaves out a document an earlier list already gave", () => {
    const merged = mergeMaterials([[row("x"), row("a2")], [row("x"), row("b2")]], 10);
    expect(keys(merged)).toEqual(["x", "a2", "b2"]);
  });

  it("stops at the limit, four by default", () => {
    const lists = [[row("a1"), row("a2"), row("a3")], [row("b1"), row("b2"), row("b3")]];
    expect(keys(mergeMaterials(lists))).toEqual(["a1", "b1", "a2", "b2"]);
    expect(keys(mergeMaterials(lists, 3))).toEqual(["a1", "b1", "a2"]);
  });
});
