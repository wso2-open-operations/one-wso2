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

import { describe, expect, it, vi } from "vitest";
import type { FormDefinition, Leadership360Summary } from "../api/leadership360Types";

// Every text the PDF writes (and where), the boxes it draws, the pages it adds and the file it saves.
const written: string[] = [];
const placed: { text: string; y: number; page: number }[] = [];
const boxes: { y: number; h: number; page: number }[] = [];
let pagesAdded = 0;
let saved = "";
vi.mock("jspdf", () => ({
  default: class {
    private page = 1;
    setFont() { return this; }
    setFontSize() { return this; }
    setTextColor() { return this; }
    setFillColor() { return this; }
    setDrawColor() { return this; }
    rect() { return this; }
    roundedRect(_x: number, y: number, _w: number, h: number) { boxes.push({ y, h, page: this.page }); return this; }
    line() { return this; }
    text(t: string | string[], _x: number, y: number) {
      const lines = Array.isArray(t) ? t : [t];
      written.push(...lines);
      lines.forEach((text, i) => placed.push({ text, y: y + i * 13, page: this.page }));
      return this;
    }
    // One line per line of text, as a narrow page would wrap it.
    splitTextToSize(t: string) { return t.split("\n"); }
    addPage() { pagesAdded++; this.page++; return this; }
    getNumberOfPages() { return this.page; }
    setPage() { return this; }
    save(name: string) { saved = name; }
  },
}));

const { downloadLeadership360Pdf, leadership360PdfFilename, leadership360Report } = await import("./leadership360Pdf");

const definition = {
  kind: "LEADERSHIP_360",
  version: 1,
  title: "Leadership 360°",
  scales: { agreement: { min: 1, max: 5 } },
  sections: [
    {
      id: "relationship",
      title: "How you work with them",
      questions: [
        {
          id: "relationship",
          type: "CHOICE",
          text: "How do you work with this leader?",
          aggregateOnly: true,
          options: [
            { value: "DIRECT", label: "They are my direct lead" },
            { value: "TEAM", label: "Another lead in my team" },
          ],
        },
      ],
    },
    {
      id: "traits",
      title: "Personal traits",
      questions: [
        { id: "integrity", type: "RATING", text: "Shows integrity", scale: "agreement" },
        { id: "calm", type: "RATING", text: "Stays calm", scale: "agreement" },
      ],
    },
    { id: "communication", title: "Communication", questions: [{ id: "open", type: "RATING", text: "Communicates openly", scale: "agreement" }] },
    { id: "other", title: "Other", questions: [{ id: "other-feedback", type: "TEXT", text: "Anything else" }] },
  ],
} as unknown as FormDefinition;

const summary: Leadership360Summary = {
  leaderEmail: "ada@example.com",
  responseCount: 3,
  available: true,
  overallAverage: 4.12,
  questionAverages: [
    { questionId: "integrity", average: 5, ratingCount: 3 },
    { questionId: "calm", average: 3, ratingCount: 1 },
    { questionId: "open", average: 4, ratingCount: 3 },
  ],
  comments: ["Share more context"],
  namedComments: [{ respondentEmail: "bob@example.com", respondentName: "Bob Silva", comment: "Clear goals" }],
  namedResponses: [
    { respondentEmail: "carol@example.com", respondentName: "Carol Wu", submittedOn: "2026-12-01", latest: true, answers: { integrity: 5 } },
  ],
  anonymousResponses: [{ answers: { integrity: 4 } }],
  // PAR admins' summary has them; the PDF leaves them out.
  relationshipCounts: { TEAM: 1, DIRECT: 2 },
};

describe("leadership360Report", () => {
  it("groups the averages by the form's areas, each area's weighted by how many rated each statement", () => {
    const report = leadership360Report(summary, definition, { name: "Ada Lovelace", jobRole: "Director", surveyName: "2026 H2" });
    expect(report.areas.map((a) => a.title)).toEqual(["Personal traits", "Communication"]);
    // (5 × 3 + 3 × 1) / 4
    expect(report.areas[0].average).toBe(4.5);
    expect(report.areas[1]).toEqual({
      title: "Communication",
      average: 4,
      statements: [{ text: "Communicates openly", average: 4, ratingCount: 3 }],
    });
    expect(report.overallAverage).toBe(4.12);
    expect(report.comments).toEqual([
      { text: "Clear goals", by: "Bob Silva" },
      { text: "Share more context", by: "Anonymous" },
    ]);
  });
});

describe("downloadLeadership360Pdf", () => {
  it("writes the overall average, each area with its statements and the comments, and no individual response", () => {
    written.length = 0;
    downloadLeadership360Pdf(
      leadership360Report(summary, definition, { name: "Ada Lovelace", jobRole: "Director", surveyName: "2026 H2" }),
      "Leadership 360 - Ada Lovelace - 2026 H2.pdf",
    );
    for (const text of ["Ada Lovelace", "Director  ·  2026 H2", "Overall Average Score", "4.12", "Summary by area", "Personal traits", "4.50",
      "Shows integrity", "5.00", "Stays calm", "1 rating", "Communication", "Additional comments", "Clear goals", "— Bob Silva",
      "Share more context", "— Anonymous", "Page 1 of 1"]) {
      expect(written).toContain(text);
    }
    expect(written.join(" ")).not.toContain("Carol Wu");
    // Not how the respondents work with the leader, which could point to who wrote what.
    for (const left of ["How do you work with this leader?", "How respondents work with them", "They are my direct lead",
      "Another lead in my team"]) {
      expect(written.join(" ")).not.toContain(left);
    }
    expect(saved).toBe("Leadership 360 - Ada Lovelace - 2026 H2.pdf");
  });

  it("goes on to a new page when the comments don't fit", () => {
    pagesAdded = 0;
    const many = { ...summary, comments: Array.from({ length: 40 }, (_, i) => `Comment ${i + 1}`) };
    downloadLeadership360Pdf(leadership360Report(many, definition, { name: "Ada" }), "a.pdf");
    expect(pagesAdded).toBeGreaterThan(0);
    expect(written).toContain("Comment 40");
  });

  it("carries a comment longer than a page on to the next, keeping every line and its writer on the page", () => {
    written.length = 0;
    placed.length = 0;
    boxes.length = 0;
    const long = Array.from({ length: 100 }, (_, i) => `Line ${i + 1}`).join("\n");
    downloadLeadership360Pdf(
      leadership360Report({ ...summary, namedComments: [], comments: [long] }, definition, { name: "Ada" }),
      "a.pdf",
    );
    const pageBottom = 841.89 - 48 - 24;
    for (const box of boxes) expect(box.y + box.h).toBeLessThanOrEqual(pageBottom);
    const lines = placed.filter((p) => p.text.startsWith("Line "));
    expect(lines.map((p) => p.text)).toEqual(Array.from({ length: 100 }, (_, i) => `Line ${i + 1}`));
    for (const line of lines) expect(line.y).toBeLessThan(pageBottom);
    const by = placed.find((p) => p.text === "— Anonymous")!;
    expect(by.y).toBeLessThan(pageBottom);
    expect(by.page).toBe(lines.at(-1)!.page);
    expect(lines.at(-1)!.page).toBeGreaterThan(lines[0].page);
  });

  it("names the file after the leader and the survey, without characters a file name can't hold", () => {
    expect(leadership360PdfFilename("A/B", "Leadership 360 · 2026 H2")).toBe("Leadership 360 - A-B - Leadership 360 · 2026 H2.pdf");
  });
});
