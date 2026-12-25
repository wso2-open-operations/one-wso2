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
import {
  DOCUMENTS_BUTTON_HTML,
  PLACEHOLDERS,
  fromEditable,
  hasDocumentsButton,
  isEmailAddress,
  placeholder,
  toEditable,
  unknownPlaceholders,
} from "./templateBody";

describe("templateBody", () => {
  it("turns placeholders into chips and back", () => {
    const input = '<p>Hi <!-- [FIRST_NAME] --> <!-- [LAST_NAME] --></p><a href="<!-- [DOCUMENTS_LINK] -->">Go</a>';
    const editable = toEditable(input);
    expect(editable).toContain('data-placeholder="FIRST_NAME"');
    expect(editable).toContain('data-placeholder="LAST_NAME"');
    expect(editable.match(/data-placeholder=/g)).toHaveLength(2);
    expect(editable).not.toContain("<!-- [FIRST_NAME] -->");
    const back = fromEditable(editable);
    expect(back).toContain("<!-- [FIRST_NAME] -->");
    expect(back).toContain("<!-- [LAST_NAME] -->");
    expect(back).toContain('href="<!-- [DOCUMENTS_LINK] -->"');
    expect(back).not.toContain("data-placeholder");
  });

  it("restores a placeholder the browser escaped in an attribute", () => {
    expect(fromEditable('<a href="&lt;!-- [DOCUMENTS_LINK] --&gt;">Go</a>')).toBe('<a href="<!-- [DOCUMENTS_LINK] -->">Go</a>');
  });

  it("lists the placeholders in order, none but the link barred from the subject", () => {
    expect(PLACEHOLDERS.map((p) => p.name)).toEqual(["FIRST_NAME", "LAST_NAME", "YEAR", "DOCUMENTS_LINK"]);
    expect(PLACEHOLDERS.map((p) => p.label)).toEqual(["First name", "Last name", "Year", "Documents button"]);
    expect(PLACEHOLDERS.filter((p) => !p.inSubject).map((p) => p.name)).toEqual(["DOCUMENTS_LINK"]);
    expect(placeholder("YEAR")).toBe("<!-- [YEAR] -->");
  });

  it("finds placeholders that aren't known", () => {
    expect(unknownPlaceholders("<!-- [YEAR] --><!-- [MANAGER] -->")).toEqual(["MANAGER"]);
  });

  it("knows whether the Documents button is there", () => {
    expect(hasDocumentsButton(DOCUMENTS_BUTTON_HTML)).toBe(true);
    expect(hasDocumentsButton("<p>Hi</p>")).toBe(false);
  });

  it("recognises an email address", () => {
    expect(isEmailAddress("offers@example.com")).toBe(true);
    expect(isEmailAddress("jane")).toBe(false);
    expect(isEmailAddress("a@b")).toBe(false);
  });

  it("keeps the href placeholder through toEditable and restores it from either form", () => {
    const editable = toEditable('<a href="<!-- [DOCUMENTS_LINK] -->">Go</a>');
    expect(editable).toMatch(/href="(<!-- \[DOCUMENTS_LINK\] -->|&lt;!-- \[DOCUMENTS_LINK\] --&gt;)"/);
    expect(editable).not.toContain("data-placeholder");
    const escaped = editable.replace('href="<!-- [DOCUMENTS_LINK] -->"', 'href="&lt;!-- [DOCUMENTS_LINK] --&gt;"');
    expect(fromEditable(editable)).toContain('href="<!-- [DOCUMENTS_LINK] -->"');
    expect(fromEditable(escaped)).toContain('href="<!-- [DOCUMENTS_LINK] -->"');
  });

  it("makes a chip of a placeholder next to text with no spaces", () => {
    const editable = toEditable("<p>Hi<!-- [FIRST_NAME] -->!</p>");
    expect(editable).toMatch(/Hi<span data-placeholder="FIRST_NAME"[^>]*>First name<\/span>!/);
    expect(fromEditable(editable)).toContain("<p>Hi<!-- [FIRST_NAME] -->!</p>");
  });

  it("restores a chip inside a span HR made", () => {
    const back = fromEditable(toEditable('<p><span style="color:red">Hi <!-- [FIRST_NAME] --></span></p>'));
    expect(back).toContain('<span style="color:red">Hi <!-- [FIRST_NAME] --></span>');
  });

  it("leaves an unknown placeholder comment as a comment", () => {
    const editable = toEditable("<p><!-- [MANAGER] --></p>");
    expect(editable).toContain("<!-- [MANAGER] -->");
    expect(editable).not.toContain("data-placeholder");
  });

  it("recognises a placeholder written without spaces", () => {
    const editable = toEditable("<p><!--[YEAR]--></p>");
    expect(editable).toContain('data-placeholder="YEAR"');
    expect(fromEditable(editable)).toContain("<!-- [YEAR] -->");
  });

  it("turns an escaped known placeholder in body text into a comment", () => {
    expect(fromEditable("<p>&lt;!-- [YEAR] --&gt;</p>")).toBe("<p><!-- [YEAR] --></p>");
  });

  it("leaves an escaped unknown placeholder as text", () => {
    expect(fromEditable("<p>&lt;!-- [MANAGER] --&gt;</p>")).toBe("<p>&lt;!-- [MANAGER] --&gt;</p>");
  });
});
