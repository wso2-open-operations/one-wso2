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
  dayLabel,
  emailChanged,
  fileSize,
  fillRequiredDocuments,
  missingDocuments,
  sentOnLabel,
  serializeDocument,
  splitAddresses,
} from "./onboardingEmail";

describe("fileSize", () => {
  it("shows small files in bytes", () => {
    expect(fileSize(0)).toBe("0 B");
    expect(fileSize(979)).toBe("979 B");
  });

  it("shows larger files in KB or MB, to one decimal place", () => {
    expect(fileSize(1637)).toBe("1.6 KB");
    expect(fileSize(1024)).toBe("1 KB");
    expect(fileSize(2.5 * 1024 * 1024)).toBe("2.5 MB");
  });
});

describe("serializeDocument", () => {
  const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");

  it("gives back the whole document: doctype, comments around it and the html", () => {
    const html = '<!DOCTYPE html><!-- before --><html lang="en"><head><style>p{color:red}</style></head><body><p>Hi</p></body></html>';
    expect(serializeDocument(parse(html))).toBe(
      '<!DOCTYPE html>\n<!-- before -->\n<html lang="en"><head><style>p{color:red}</style></head><body><p>Hi</p></body></html>',
    );
  });

  it("keeps a doctype's public and system identifiers", () => {
    const html =
      '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd"><html><body></body></html>';
    expect(serializeDocument(parse(html))).toMatch(
      /^<!DOCTYPE html PUBLIC "-\/\/W3C\/\/DTD XHTML 1.0 Transitional\/\/EN" "http:\/\/www.w3.org\/TR\/xhtml1\/DTD\/xhtml1-transitional.dtd">\n<html>/,
    );
  });

  it("keeps the template's notes for whoever edits it", () => {
    expect(serializeDocument(parse("<p>Hi</p><!-- a note -->"))).toContain("<!-- a note -->");
  });

  it("leaves out what browser extensions put into the page", () => {
    // Grammarly, seen on 2026-12-19: an element at the end of the body and
    // markers on it. LanguageTool adds lt- elements and data-lt- markers.
    const doc = parse(
      '<body class="body" data-new-gr-c-s-check-loaded="14.1356.0" data-gr-ext-installed="" data-gramm="false" data-lt-installed="true">' +
        '<p data-lt-tmp-id="1">Hi</p><grammarly-desktop-integration style="visibility: visible !important;"></grammarly-desktop-integration><lt-toolbar></lt-toolbar></body>',
    );
    expect(serializeDocument(doc)).toBe('<html><head></head><body class="body"><p>Hi</p></body></html>');
  });

  it("leaves the page itself as it is", () => {
    const doc = parse('<body data-gr-ext-installed=""><p>Hi</p><grammarly-desktop-integration></grammarly-desktop-integration></body>');
    serializeDocument(doc);
    expect(doc.querySelector("grammarly-desktop-integration")).not.toBeNull();
    expect(doc.body.hasAttribute("data-gr-ext-installed")).toBe(true);
  });
});

describe("emailChanged", () => {
  const saved = { subject: "Welcome", body: "<p>Hi</p>", cc: ["a@example.com"], requiredDocuments: ["SSN", "ID"] };

  it("is false when nothing differs", () => {
    expect(emailChanged({ ...saved, cc: ["a@example.com"], requiredDocuments: ["SSN", "ID"] }, saved)).toBe(false);
  });

  it("is true when the required documents differ, in name, number or order", () => {
    expect(emailChanged({ ...saved, requiredDocuments: ["SSN", "Passport"] }, saved)).toBe(true);
    expect(emailChanged({ ...saved, requiredDocuments: ["SSN"] }, saved)).toBe(true);
    expect(emailChanged({ ...saved, requiredDocuments: ["ID", "SSN"] }, saved)).toBe(true);
  });

  it("is true when the subject, the body or the cc differ", () => {
    expect(emailChanged({ ...saved, subject: "Welcome!" }, saved)).toBe(true);
    expect(emailChanged({ ...saved, body: "<p>Hello</p>" }, saved)).toBe(true);
    expect(emailChanged({ ...saved, cc: [] }, saved)).toBe(true);
    expect(emailChanged({ ...saved, cc: ["a@example.com", "b@example.com"] }, saved)).toBe(true);
  });
});

describe("missingDocuments", () => {
  it("names each listed document the email's text doesn't mention, in the list's order", () => {
    expect(missingDocuments("<p>Send your SSN.</p>", ["Passport", "SSN", "ID card"])).toEqual(["Passport", "ID card"]);
  });

  it("finds a name whatever its case and spacing", () => {
    expect(missingDocuments("<ul><li>birth\n   CERTIFICATE</li></ul>", ["Birth certificate"])).toEqual([]);
  });

  it("reads the email's text, not its markup", () => {
    expect(missingDocuments("<p>Police &lt;report&gt;</p>", ["Police <report>"])).toEqual([]);
    expect(missingDocuments('<p class="ID">Hi</p>', ["ID"])).toEqual(["ID"]);
  });

  it("leaves out a name not typed yet", () => {
    expect(missingDocuments("<p>SSN</p>", ["SSN", "  "])).toEqual([]);
  });
});

describe("fillRequiredDocuments", () => {
  const LIST = '<ul data-required-documents="" style="color:#3F465C"><li>NIC</li></ul>';
  const email = (body: string) => new DOMParser().parseFromString(`<p>Upload:</p>${body}`, "text/html");
  const bullets = (doc: Document) => Array.from(doc.querySelectorAll("li")).map((li) => li.textContent);

  it("writes one bullet per document into the marked list, keeping the list's style", () => {
    const doc = email(LIST);
    expect(fillRequiredDocuments(doc, ["SSN", "ID"])).toBe(true);
    expect(bullets(doc)).toEqual(["SSN", "ID"]);
    expect(doc.querySelector("ul")?.getAttribute("style")).toBe("color:#3F465C");
  });

  it("writes names as text, never as markup", () => {
    const doc = email(LIST);
    fillRequiredDocuments(doc, ["<b>Police</b> report"]);
    expect(doc.querySelector("li")?.innerHTML).toBe("&lt;b&gt;Police&lt;/b&gt; report");
  });

  it("leaves out a name not typed yet", () => {
    const doc = email(LIST);
    fillRequiredDocuments(doc, ["SSN", " ", ""]);
    expect(bullets(doc)).toEqual(["SSN"]);
  });

  it("fills every marked list", () => {
    const doc = email(LIST + LIST);
    fillRequiredDocuments(doc, ["SSN"]);
    expect(bullets(doc)).toEqual(["SSN", "SSN"]);
  });

  it("changes nothing, and says so, when the email has no marked list", () => {
    const doc = email("<ul><li>Bring a pen</li></ul>");
    expect(fillRequiredDocuments(doc, ["SSN"])).toBe(false);
    expect(bullets(doc)).toEqual(["Bring a pen"]);
  });
});

// The suite runs in Los Angeles time (src/test/setup.ts): UTC-8 in winter, UTC-7 in summer.
describe("sentOnLabel", () => {
  it("shows a People App time, which is UTC, in the viewer's own time zone, to the minute", () => {
    expect(sentOnLabel("2026-12-19 21:50:34")).toBe("19 Dec 2026, 13:50");
    expect(sentOnLabel("2027-01-05 08:03:00")).toBe("5 Jan 2027, 00:03");
  });

  it("moves to the viewer's day and follows their daylight saving", () => {
    expect(sentOnLabel("2027-01-01 05:30:00")).toBe("31 Dec 2026, 21:30");
    expect(sentOnLabel("2026-07-01 12:00:00")).toBe("1 Jul 2026, 05:00");
  });

  it("shows anything else as it came, and nothing for no date", () => {
    expect(sentOnLabel("yesterday")).toBe("yesterday");
    expect(sentOnLabel(null)).toBe("");
  });
});

describe("splitAddresses", () => {
  it("splits typed addresses on commas, semicolons and spaces, dropping blanks", () => {
    expect(splitAddresses(" a@example.com, b@example.com;c@example.com  d@example.com ,, ")).toEqual([
      "a@example.com",
      "b@example.com",
      "c@example.com",
      "d@example.com",
    ]);
    expect(splitAddresses("  ")).toEqual([]);
  });
});

describe("dayLabel", () => {
  it("shows the day of a People App time, which is UTC, in the viewer's own time zone", () => {
    expect(dayLabel("2026-12-20 09:05:00")).toBe("20 Dec 2026");
    expect(dayLabel("2026-01-03 05:59:59")).toBe("2 Jan 2026");
  });

  it("shows a day with no time as it came, as it has no time zone", () => {
    expect(dayLabel("2026-12-20")).toBe("20 Dec 2026");
  });

  it("shows what it can't read as it came", () => {
    expect(dayLabel("soon")).toBe("soon");
  });
});
