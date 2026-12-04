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
import { blockKind, columnsFor, companyUrl, leadUrl, rowDetails, toCsv, withPageLinks } from "./askColumns";

describe("columnsFor", () => {
  it("uses the backend's columns when it sends them", () => {
    const cols = columnsFor({ tool: "x", items: [{ a: 1 }], columns: [{ key: "a", label: "A", type: "number" }] });
    expect(cols.map((c) => [c.label, c.type, c.get({ a: 7 })])).toEqual([["A", "number", 7]]);
  });

  it("uses the kind's columns for a search", () => {
    expect(columnsFor({ tool: "search_people", items: [] }).map((c) => c.label)).toEqual([
      "Name",
      "Title",
      "Seniority",
      "Company",
      "Source",
      "Location",
    ]);
  });

  it("works columns out from the rows otherwise, leaving ids and nested objects out", () => {
    const cols = columnsFor({
      tool: "x",
      kind: "custom",
      items: [{ id: 1, company_id: 2, deal_score: 40, tags: ["a"], meta: { x: 1 }, website_url: "a.com" }],
    });
    expect(cols.map((c) => [c.label, c.type])).toEqual([
      ["Deal Score", "score"],
      ["Tags", "tags"],
      ["Website Url", "url"],
    ]);
  });
});

describe("page links", () => {
  it("links leads and companies inside One, and only for ISAC rows", () => {
    expect(leadUrl({ source: "isac", id: 7 })).toBe("/marketing-ops/isac/leads/7");
    expect(leadUrl({ source: "apollo", id: 7 })).toBeNull();
    expect(companyUrl({ source: "isac", company_id: 3 })).toBe("/marketing-ops/isac/companies/3");
    expect(companyUrl({ source: "isac", id: 3 }, true)).toBe("/marketing-ops/isac/companies/3");
    expect(companyUrl({ source: "apollo", company_id: 3 })).toBeNull();
  });

  it("writes full company addresses into the CSV", () => {
    const [row] = withPageLinks([{ source: "isac", id: 3, name: "Acme" }], "accounts");
    expect(row.company_url).toBe(`${window.location.origin}/marketing-ops/isac/companies/3`);
  });
});

describe("CSV page links", () => {
  it("reads a search with no kind the way the table does, so an account id never becomes a lead link", () => {
    const block = { tool: "search_accounts", items: [{ source: "isac", id: 7, name: "Acme" }] };
    expect(blockKind(block)).toBe("accounts");
    expect(withPageLinks(block.items, blockKind(block))[0]).not.toHaveProperty("lead_url");
    expect(withPageLinks([{ source: "isac", id: 7 }], "people")[0]).toMatchObject({
      lead_url: expect.stringMatching(/\/marketing-ops\/isac\/leads\/7$/),
    });
  });
});

describe("toCsv", () => {
  it("quotes a field with a carriage return inside it", () => {
    expect(toCsv([{ name: "North\rSouth" }])).toBe('name\n"North\rSouth"');
  });

  it("defuses a formula hidden behind a leading line break, tab or carriage return", () => {
    expect(toCsv([{ a: "\n=1+1", b: "\t=1+1", c: "\r=1+1" }])).toBe("a,b,c\n\"'\n=1+1\",'\t=1+1,\"'\r=1+1\"");
  });

  it("quotes commas and quotes, joins lists, and defuses formulas", () => {
    expect(toCsv([{ name: 'Acme, "Inc"', tags: ["a", "b"], note: "=SUM(A1)", _filled: { x: 1 } }])).toBe(
      'name,tags,note\n"Acme, ""Inc""",a; b,\'=SUM(A1)',
    );
  });

  it("lists every filled-in field of an enriched row, formatted, with who filled it", () => {
    const d = rowDetails({
      company: "WSO2",
      annual_revenue: 2500000,
      founded_year: 2005,
      employees: 1200,
      tags: ["api", "iam"],
      phone: "",
      keywords: [],
      _filled: { employees: "zoominfo" },
    });
    expect(d.title).toBe("WSO2");
    expect(d.fields.map((f) => [f.label, f.value, f.by])).toEqual([
      ["Company", "WSO2", null],
      ["Annual Revenue", "$2.5M", null],
      ["Founded Year", "2005", null],
      ["Employees", "1,200", "ZoomInfo"],
      ["Tags", "api, iam", null],
    ]);
    expect(rowDetails({ first_name: "Kim", last_name: "Lee" }).title).toBe("Kim Lee");
    expect(rowDetails({ company: " ", first_name: "Kim", last_name: "Lee" }).title).toBe("Kim Lee");
    expect(rowDetails({ company: "", email: "a@x.com" }).title).toBe("a@x.com");
    expect(rowDetails({ phone: "1" }).title).toBe("Row details");
  });
});
