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
import type { SmartSearchResponse, SmartSearchSource } from "../../smartSearch/api/smartSearchTypes";
import { topMaterials } from "./relatedMaterials";

const source = (over: Partial<SmartSearchSource>): SmartSearchSource => ({
  content: "",
  title: "Doc",
  page: 1,
  similarityScore: 0.9,
  documentId: "1",
  unitLabel: "Slide",
  fileExtension: "pptx",
  source: "drive",
  driveLink: "https://drive.example/doc",
  nativeLink: "",
  ...over,
});

const response = (sources: SmartSearchSource[], contents: SmartSearchResponse["contents"] = []): SmartSearchResponse => ({
  answer: null,
  sources,
  contents,
});

describe("topMaterials", () => {
  it("is empty before a search has answered", () => {
    expect(topMaterials(undefined)).toEqual([]);
  });

  it("gives one row per document in the order ranked, the content's own title first", () => {
    const got = topMaterials(
      response(
        [
          source({ documentId: "7", title: "Deck.pptx", nativeLink: "https://drive.example/deck#slide=4" }),
          source({ documentId: "7", title: "Deck.pptx", page: 9 }),
          source({ documentId: "8", title: "Sheet", driveLink: "https://drive.example/sheet" }),
        ],
        [{ contentId: 7, description: "Kong comparison", createdOn: "2026-01-01 00:00:00", contentType: "FILE", contentSubtype: null }],
      ),
    );
    expect(got).toEqual([
      { documentId: "7", title: "Kong comparison", kind: "FILE", link: "https://drive.example/deck#slide=4" },
      { documentId: "8", title: "Sheet", kind: "", link: "https://drive.example/sheet" },
    ]);
  });

  it("stops at the limit and leaves out a document with no link", () => {
    const sources = [
      source({ documentId: "1", driveLink: "", nativeLink: "" }),
      source({ documentId: "2" }),
      source({ documentId: "3" }),
      source({ documentId: "4" }),
    ];
    expect(topMaterials(response(sources), 2).map((m) => m.documentId)).toEqual(["2", "3"]);
  });

  it("leaves out a link that is not a web address, and falls back to the other link", () => {
    const got = topMaterials(
      response([
        source({ documentId: "1", driveLink: "javascript:alert(1)", nativeLink: "" }),
        source({ documentId: "2", nativeLink: "data:text/html,x", driveLink: "https://drive.example/two" }),
        source({ documentId: "3", nativeLink: "not a link", driveLink: "" }),
      ]),
    );
    expect(got.map((m) => [m.documentId, m.link])).toEqual([["2", "https://drive.example/two"]]);
  });
});
