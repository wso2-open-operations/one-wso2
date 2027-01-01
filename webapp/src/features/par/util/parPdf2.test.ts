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
import type { FormDefinition } from "../api/leadership360Types";
import type { ParRating } from "../api/types";
import { encodeParComment } from "./parComment";

const tables: unknown[] = [];
vi.mock("jspdf-autotable", () => ({ default: (_doc: unknown, options: unknown) => tables.push(options) }));
vi.mock("jspdf", () => ({
  default: class {
    save() {}
  },
}));

const { downloadParPdf, downloadPar2Pdf, downloadParReviewPdf } = await import("./parPdf");

const selfReviewDefinition: FormDefinition = {
  kind: "SELF_REVIEW",
  version: 1,
  title: "Self-review",
  scales: {},
  sections: [
    { id: "impact", title: "Impact this cycle", questions: [{ id: "impact", type: "TEXT", text: "Impact" }] },
    { id: "growth", title: "Growth & learning", questions: [{ id: "growth", type: "TEXT", text: "Growth & learning" }] },
  ],
};

describe("downloadPar2Pdf", () => {
  it("writes the self-review and no 360° scores: a member never sees theirs", () => {
    downloadPar2Pdf({
      rating: { parEmployeeEmail: "e@x.com", parRating: "Successful" } as ParRating,
      leadComment: "<p>Great cycle.</p>",
      selfReview: {
        definition: selfReviewDefinition,
        answers: { impact: "Shipped it.", growth: "Learned to plan." },
      },
    });
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain("Shipped it.");
    expect(text).toContain("Learned to plan.");
    expect(text).not.toContain("PAR 360° results");
    expect(text).not.toContain("360° index");
  });

  it("writes each self-review section's hint under its title, as on screen", () => {
    downloadPar2Pdf({
      rating: { parEmployeeEmail: "e@x.com" } as ParRating,
      leadComment: "",
      selfReview: {
        definition: {
          ...selfReviewDefinition,
          sections: [{ ...selfReviewDefinition.sections[0], hint: "What did you contribute?" }, selfReviewDefinition.sections[1]],
        },
        answers: { impact: "Shipped it.", growth: "Learned to plan." },
      },
    });
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain('"Impact this cycle\\nWhat did you contribute?"');
    expect(text).toContain('"Growth & learning"');
  });

  it("adds the lead's 360° summary to the lead's feedback", () => {
    downloadPar2Pdf({
      rating: {
        parEmployeeEmail: "e@x.com",
        parLead360Summary: encodeParComment("<p>Colleagues see real ownership.</p>"),
      } as ParRating,
      leadComment: "<p>Great cycle.</p>",
      selfReview: { definition: selfReviewDefinition, answers: { impact: "Shipped it." } },
    });
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain('"360° summary"');
    expect(text).toContain("Colleagues see real ownership.");
  });

  it("leaves the 360° summary out when there is none, or only an empty line", () => {
    for (const parLead360Summary of [undefined, encodeParComment("<p><br></p>")]) {
      downloadPar2Pdf({
        rating: { parEmployeeEmail: "e@x.com", parLead360Summary } as ParRating,
        leadComment: "<p>Great cycle.</p>",
        selfReview: { definition: selfReviewDefinition, answers: { impact: "Shipped it." } },
      });
      expect(JSON.stringify(tables.at(-1))).not.toContain("360° summary");
    }
  });

  it("names each answer by its question when a section has more than one", () => {
    downloadPar2Pdf({
      rating: { parEmployeeEmail: "e@x.com" } as ParRating,
      leadComment: "",
      selfReview: {
        definition: {
          ...selfReviewDefinition,
          sections: [
            {
              id: "cycle",
              title: "This cycle",
              questions: [
                { id: "achievements", type: "TEXT", text: "Achievements" },
                { id: "challenges", type: "TEXT", text: "Challenges" },
              ],
            },
          ],
        },
        answers: { achievements: "Shipped it.", challenges: "Hiring." },
      },
    });
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain('["Achievements",');
    expect(text).toContain('["Challenges",');
    expect(text).not.toContain('["This cycle",');
  });

  it("has a Top 5%/20% line only for a Top 5% or Top 20%", () => {
    const head = (parSpecialRating?: string) => {
      downloadPar2Pdf({
        rating: { parEmployeeEmail: "e@x.com", parRating: "Successful", parSpecialRating } as ParRating,
        leadComment: "<p>Great cycle.</p>",
        selfReview: { definition: selfReviewDefinition, answers: {} },
      });
      return JSON.stringify((tables.at(-1) as { head: unknown }).head);
    };
    expect(head("NOT_ASSIGNED")).not.toContain("Top 5%/20%");
    expect(head(undefined)).not.toContain("Top 5%/20%");
    expect(head("TOP5P")).toContain("Top 5%/20% Rating: TOP5P");
    expect(head("NOT_ASSIGNED")).toContain("PAR Rating: Successful");
  });

  it("adds a leader's Leadership 360° results, as of a date while the survey is open", () => {
    const leadership: FormDefinition = {
      kind: "LEADERSHIP_360",
      version: 1,
      title: "Leadership 360°",
      scales: { agreement: { min: 1, max: 5 } },
      sections: [
        { id: "t", title: "Traits", questions: [{ id: "integrity", type: "RATING", text: "Shows integrity", scale: "agreement" }] },
      ],
    };
    const summary = {
      leaderEmail: "e@x.com",
      responseCount: 3,
      available: true,
      overallAverage: 4.33,
      questionAverages: [{ questionId: "integrity", average: 4.33, ratingCount: 3 }],
      comments: ["Clear direction."],
      namedComments: [{ respondentEmail: "m@x.com", respondentName: "Maya", comment: "Specific feedback." }],
    };
    const base = {
      rating: { parEmployeeEmail: "e@x.com" } as ParRating,
      leadComment: "",
      selfReview: { definition: selfReviewDefinition, answers: { impact: "Shipped it." } },
    };

    downloadPar2Pdf({ ...base, leadership360: { definition: leadership, summary, asOf: "2026-11-02" } });
    let text = JSON.stringify(tables.at(-1));
    expect(text).toContain("Leadership 360° results (3 responses, as of 2 Nov '26)");
    expect(text).toContain("4.33 (3 ratings)");
    expect(text).toContain("• Specific feedback. (Maya)");
    expect(text).toContain("• Clear direction. (Anonymous)");

    downloadPar2Pdf({ ...base, leadership360: { definition: leadership, summary } });
    text = JSON.stringify(tables.at(-1));
    expect(text).toContain("Leadership 360° results (3 responses)");

    downloadPar2Pdf({ ...base, leadership360: { definition: leadership, summary: { ...summary, available: false } } });
    expect(JSON.stringify(tables.at(-1))).not.toContain("Leadership 360°");
  });
});

describe("downloadParPdf", () => {
  it("adds no 360° summary row to a cycle without one", () => {
    for (const parLead360Summary of [undefined, encodeParComment("<p><br></p>")]) {
      downloadParPdf({ parEmployeeEmail: "e@x.com", parLead360Summary } as ParRating, "<p>Mine.</p>", "<p>Lead's.</p>");
      expect(JSON.stringify(tables.at(-1))).not.toContain("360° Summary");
    }
  });

  it("adds the lead's 360° summary when there is one", () => {
    downloadParPdf(
      { parEmployeeEmail: "e@x.com", parLead360Summary: encodeParComment("<p>Colleagues see real ownership.</p>") } as ParRating,
      "<p>Mine.</p>",
      "<p>Lead's.</p>",
    );
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain("360° Summary");
    expect(text).toContain("Colleagues see real ownership.");
  });
});

describe("downloadParPdf, the admin comment", () => {
  it("writes the admin comment in a PAR admin's download only", () => {
    const rating = { parEmployeeEmail: "e@x.com", parRating: "Successful" } as ParRating;
    downloadParPdf(rating, "", "<p>Great cycle.</p>", [], "<p>Checked with the lead.</p>");
    expect(JSON.stringify(tables.at(-1))).toContain("Checked with the lead.");
    downloadParPdf(rating, "", "<p>Great cycle.</p>", []);
    expect(JSON.stringify(tables.at(-1))).not.toContain("Admin Comment");
  });
});


describe("downloadParReviewPdf (a lead's or PAR admin's PAR details in a PAR 2.0 cycle)", () => {
  const rating = {
    parEmployeeEmail: "e@x.com",
    parRating: "Successful",
    parSpecialRating: "NOT_ASSIGNED",
  } as ParRating;
  const par360Definition: FormDefinition = {
    kind: "PEER_360",
    version: 1,
    title: "360° feedback",
    scales: {},
    sections: [
      { id: "traits", title: "Traits", questions: [{ id: "ownership", type: "RATING", text: "Ownership" }] },
      { id: "written", title: "Written", questions: [{ id: "feedback", type: "TEXT", text: "Written feedback" }] },
    ],
  };
  const l360Definition: FormDefinition = {
    kind: "LEADERSHIP_360",
    version: 1,
    title: "Leadership 360°",
    scales: {},
    sections: [
      {
        id: "relationship",
        title: "How you work with them",
        questions: [
          { id: "relationship", type: "CHOICE", text: "How do you work with this leader?", options: [{ value: "TEAM", label: "In my team" }] },
        ],
      },
      { id: "traits", title: "Personal traits", questions: [{ id: "integrity", type: "RATING", text: "Shows integrity" }] },
      { id: "other", title: "Other", questions: [{ id: "other-feedback", type: "TEXT", text: "Anything else" }] },
    ],
  };
  const l360Summary = {
    leaderEmail: "e@x.com",
    responseCount: 3,
    available: true,
    overallAverage: 4.12,
    questionAverages: [{ questionId: "integrity", average: 4.33, ratingCount: 3 }],
    comments: ["Share more context"],
    namedComments: [{ respondentEmail: "m@x.com", respondentName: "Maya", comment: "Clear goals" }],
    namedResponses: [
      { respondentEmail: "m@x.com", respondentName: "Maya", submittedOn: "2026-11-25", latest: true, answers: { integrity: 5, "other-feedback": "Clear goals" } },
    ],
    anonymousResponses: [{ answers: { relationship: "TEAM", integrity: 4, "other-feedback": "Share more context" } }],
  };

  it("has the self-review, the lead's and admin's comments, and each PAR 360° response with its reviewer", () => {
    downloadParReviewPdf({
      rating,
      leadComment: "<p>Great cycle.</p>",
      adminComment: "<p>Checked.</p>",
      selfReview: { definition: selfReviewDefinition, answers: { impact: "Shipped it.", growth: "Learned to plan." } },
      review360: {
        kind: "PAR",
        deadlinePassedEverywhere: true,
        responses: {
          template: { definition: par360Definition } as never,
          responseCount: 3,
          index: 3.67,
          teamIndex: 3.4,
          questionAverages: [{ questionId: "ownership", average: 3.67, ratingCount: 3 }],
          responses: [
            { reviewerEmail: "r@x.com", reviewerName: "Ravi", answers: { ownership: 4, feedback: "Owns releases." } },
            // Plain text that looks like HTML stays as typed.
            { reviewerEmail: "s@x.com", reviewerName: "Sam", answers: { ownership: 3, feedback: "<b>Fixed</b> parser bug" } },
          ],
        },
      },
    });
    const text = JSON.stringify(tables.at(-1));
    for (const expected of ["Great cycle.", "Checked.", "Shipped it.", "Learned to plan.", "PAR 360° results (3 responses)",
      "3.67", "Team average", "3.40", "Ravi", "Ownership: 4\\nWritten feedback: Owns releases."]) {
      expect(text).toContain(expected);
    }
    expect(text).toContain("Written feedback: <b>Fixed</b> parser bug");
    // No PAR 1.0 leftovers: a raw "not assigned" or a dash for a rating.
    expect(text).not.toContain("NOT_ASSIGNED");
    expect(text).not.toContain("Top 5%/20% Rating");
  });

  it("says when the self-review isn't shared, and why there's no 360° index below 3 responses", () => {
    downloadParReviewPdf({
      rating,
      leadComment: "",
      selfReview: null,
      review360: {
        kind: "PAR",
        deadlinePassedEverywhere: true,
        responses: { template: { definition: par360Definition } as never, responseCount: 1, questionAverages: [], responses: [] },
      },
    });
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain("The employee hasn't shared their self-review yet");
    expect(text).toContain("PAR 360° results (1 response)");
    expect(text).toContain("Fewer than 3 people submitted by the 360° deadline");
  });

  it("gives a leader's lead the Leadership 360° averages and comments, not the whole responses", () => {
    downloadParReviewPdf({
      rating,
      leadComment: "",
      selfReview: null,
      review360: { kind: "LEADERSHIP", full: false, results: { definition: l360Definition, summary: l360Summary } },
    });
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain("Leadership 360° results (3 responses)");
    expect(text).toContain("4.12");
    expect(text).toContain("Shows integrity");
    expect(text).toContain("• Clear goals (Maya)");
    expect(text).toContain("• Share more context (Anonymous)");
    expect(text).not.toContain('"Responses"');
    expect(text).not.toContain("How do you work with this leader?: In my team");
  });

  it("gives PAR admins every Leadership 360° response in full, anonymous ones without a name or date", () => {
    downloadParReviewPdf({
      rating,
      leadComment: "",
      selfReview: null,
      review360: { kind: "LEADERSHIP", full: true, results: { definition: l360Definition, summary: l360Summary } },
    });
    const text = JSON.stringify(tables.at(-1));
    expect(text).toContain('"Responses"');
    expect(text).toContain("Maya · 25 Nov '26");
    expect(text).toContain("Shows integrity: 5\\nAnything else: Clear goals");
    expect(text).toContain('"Anonymous"');
    expect(text).toContain("How do you work with this leader?: In my team\\nShows integrity: 4\\nAnything else: Share more context");
  });
});
