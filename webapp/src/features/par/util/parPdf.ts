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

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Par360Review, ParLegacyHistory, ParLegacyQuestionAnswer, ParRating } from "../api/types";
import type { FormAnswers, FormDefinition, FormQuestion, Leadership360Summary } from "../api/leadership360Types";
import type { Review360Responses } from "../api/review360Types";
import { MIN_360_RESPONSES } from "../api/review360Types";
import type { SelfReviewAnswers } from "../api/selfReviewTypes";
import { answerViewHtml, isQuestionAnswered } from "./selfReviewForm";
import { decodeParComment, isEmptyHtml, sanitizeParHtml } from "./parComment";
import { formatShortDate } from "./parDate";
import { pdfRatingText } from "./parLabels";
import {
  formatLegacyCycleName,
  getLegacySharedByName,
  hasLegacyContent,
  isThreeSixtyConfirmation,
  legacyCycleHasSpecialRatings,
  legacyCycleLabel,
  parseLegacyFeedback360,
  stripRedundantRatingPrefix,
} from "./parLegacyHistory";
import { getLegacyQuestionGroups, LEGACY_2015_CATALOG, legacyRowAnswer } from "./legacyParCatalogs";
import { resolveLegacy2015EmployeeRatingLabel, resolveLegacyRating } from "./legacyParRatingResolvers";

type PdfRow = (string | { content: string; colSpan?: number; styles: Record<string, unknown> })[];

// Ports par-app's EmployeePar.tsx downloadPDF (and, when `reviews` is
// passed, LeadReviewPanel.tsx's extended version): a two-column table under
// a header naming the employee, their rating, special rating, and who
// shared it, optionally followed by a "360° Reviews" section — one row per
// reviewer, unfiltered by review status (the on-screen 360 list filters to
// SHARED-only; the PDF export never did).
export function downloadParPdf(
  rating: ParRating,
  selfComment: string,
  leadComment: string,
  reviews?: Par360Review[],
  // A PAR admin's download only.
  adminComment?: string,
): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  const rows: PdfRow[] = [];
  if (selfComment) {
    rows.push([
      "Employee Comment",
      "",
      { content: htmlToPdfText(selfComment), styles: { textColor: [50, 50, 50], cellPadding: 6 } },
    ]);
  }
  if (leadComment) {
    rows.push([
      "Lead Comment",
      "",
      { content: htmlToPdfText(leadComment), styles: { textColor: [50, 50, 50], cellPadding: 6 } },
    ]);
  }
  const lead360Summary = decodeParComment(rating.parLead360Summary);
  if (!isEmptyHtml(lead360Summary)) {
    rows.push([
      "360° Summary",
      "",
      { content: htmlToPdfText(lead360Summary), styles: { textColor: [50, 50, 50], cellPadding: 6 } },
    ]);
  }

  if (adminComment && !isEmptyHtml(adminComment)) {
    rows.push([
      "Admin Comment",
      "",
      { content: htmlToPdfText(adminComment), styles: { textColor: [50, 50, 50], cellPadding: 6 } },
    ]);
  }

  if (reviews && reviews.length > 0) {
    rows.push([{ content: "360° Reviews", colSpan: 3, styles: { fontStyle: "bold", fillColor: [200, 200, 200], halign: "center" } }]);
  }
  (reviews ?? []).forEach((review) => {
    rows.push([
      review.reviewerEmail ?? "-",
      review.reviewRating ?? "-",
      {
        content: review.reviewComment ? htmlToPdfText(decodeParComment(review.reviewComment)) : "-",
        styles: { textColor: [50, 50, 50], cellPadding: 6 },
      },
    ]);
  });

  autoTable(doc, {
    head: [
      [
        {
          content:
            ` - Employee: ${rating.parEmployeeEmail}\n` +
            ` - PAR Rating: ${pdfRatingText(rating.parRating)}\n` +
            ` - Top 5%/20% Rating: ${pdfRatingText(rating.parSpecialRating)}\n` +
            ` - PAR Shared By: ${rating.parRatingSharedBy || "Not Provided"}`,
          colSpan: 3,
          styles: { halign: "left", fontSize: 12, cellPadding: 10 },
        },
      ],
    ],
    showHead: "firstPage",
    body: rows,
    startY: 30,
    styles: { fontSize: 9, cellPadding: 4, overflow: "linebreak", valign: "top" },
    columnStyles: { 0: { cellWidth: 120 }, 1: { cellWidth: 60 }, 2: { cellWidth: "auto" } },
  });

  doc.save(`${rating.parEmployeeEmail}_par_summary.pdf`);
}

const SECTION_ROW = { fontStyle: "bold", fillColor: [225, 225, 225], halign: "left" } as const;
const SUBSECTION_ROW = { fontStyle: "bold", textColor: [80, 80, 80], halign: "left" } as const;
const TEXT_CELL = { textColor: [50, 50, 50], cellPadding: 6 } as const;

/** A leader's own Leadership 360° results for the cycle, as they see them on screen. */
export interface Leadership360PdfSection {
  definition: FormDefinition;
  summary: Leadership360Summary;
  /** While the survey is still open, the date (YYYY-MM-DD) the results are as of. */
  asOf?: string;
}

// The finished PAR of a PAR 2.0 cycle: the lead's feedback with their 360°
// summary, the guided self-review section by section and, for a leader, their
// Leadership 360° results as they see them on screen. A member's 360° scores
// are never in it.
export function downloadPar2Pdf({
  rating,
  leadComment,
  selfReview,
  leadership360,
}: {
  rating: ParRating;
  leadComment: string;
  selfReview: { definition: FormDefinition; answers: SelfReviewAnswers };
  leadership360?: Leadership360PdfSection;
}): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const rows: PdfRow[] = [];
  const section = (title: string) => rows.push([{ content: title, colSpan: 2, styles: SECTION_ROW }]);

  if (leadComment) {
    section("Lead's feedback");
    rows.push(["Lead comment", { content: htmlToPdfText(leadComment), styles: TEXT_CELL }]);
    const lead360Summary = decodeParComment(rating.parLead360Summary);
    if (!isEmptyHtml(lead360Summary)) {
      rows.push(["360° summary", { content: htmlToPdfText(lead360Summary), styles: TEXT_CELL }]);
    }
  }

  section("Self-review");
  rows.push(...selfReviewRows(selfReview));

  if (leadership360?.summary.available) {
    const { summary, asOf } = leadership360;
    section(
      `Leadership 360° results (${summary.responseCount} responses${asOf ? `, as of ${formatShortDate(asOf)}` : ""})`,
    );
    rows.push(...leadership360SummaryRows(leadership360));
  }

  savePar2Pdf(doc, rating, rows);
}

// The guided self-review, section by section as on screen: a section of one question named by its title (with its
// hint under it), with more each answer by its question.
function selfReviewRows(selfReview: { definition: FormDefinition; answers: SelfReviewAnswers }): PdfRow[] {
  const rows: PdfRow[] = [];
  for (const s of selfReview.definition.sections) {
    for (const q of s.questions) {
      // Rich text, or plain text from before the editor (one paragraph per line).
      const answered = isQuestionAnswered(q, selfReview.answers);
      const label = s.questions.length > 1 ? q.text : s.hint ? `${s.title}\n${s.hint}` : s.title;
      rows.push([
        label,
        { content: answered ? htmlToPdfText(answerViewHtml(selfReview.answers[q.id])) : "-", styles: TEXT_CELL },
      ]);
    }
  }
  return rows;
}

// A Leadership 360° summary as the results show it: the overall average, each rating's average under the form's
// own sections, and the comments, each with its writer or "Anonymous".
function leadership360SummaryRows({ definition, summary }: Leadership360PdfSection): PdfRow[] {
  const rows: PdfRow[] = [["Overall", { content: summary.overallAverage?.toFixed(2) ?? "-", styles: TEXT_CELL }]];
  for (const s of definition.sections) {
    const rated = s.questions.filter((q) => q.type === "RATING");
    if (rated.length === 0) continue;
    rows.push([{ content: s.title, colSpan: 2, styles: SUBSECTION_ROW }]);
    for (const q of rated) {
      const a = summary.questionAverages.find((x) => x.questionId === q.id);
      if (a) {
        rows.push([q.text, { content: `${a.average.toFixed(2)} (${a.ratingCount} ratings)`, styles: TEXT_CELL }]);
      }
    }
  }
  const comments = [
    ...summary.namedComments.map((c) => `• ${c.comment} (${c.respondentName ?? c.respondentEmail})`),
    ...summary.comments.map((c) => `• ${c} (Anonymous)`),
  ];
  if (comments.length > 0) rows.push(["Comments", { content: comments.join("\n"), styles: TEXT_CELL }]);
  return rows;
}

// One response's answers, every one in the form's order: a rating as its number, a choice by its label (from its
// own question), written feedback as it was typed. 360° forms take plain text, so it's never read as HTML: "<b>x</b>"
// stays exactly that, as on screen.
function answersText(questions: FormQuestion[], answers: FormAnswers): string {
  return questions
    .filter((q) => {
      const a = answers[q.id];
      return a !== undefined && a !== null && a !== "";
    })
    .map((q) => {
      const a = String(answers[q.id]);
      const value = q.type === "CHOICE" ? (q.options?.find((o) => o.value === a)?.label ?? a) : a;
      return `${q.text}: ${value}`;
    })
    .join("\n");
}

// The header every PAR 2.0 PDF has, with a Top 5%/20% line only for a Top 5% or Top 20%, as on screen.
function savePar2Pdf(doc: jsPDF, rating: ParRating, rows: PdfRow[]): void {
  const specialRating =
    rating.parSpecialRating && rating.parSpecialRating !== "NOT_ASSIGNED" ? rating.parSpecialRating : undefined;
  autoTable(doc, {
    head: [
      [
        {
          content:
            ` - Employee: ${rating.parEmployeeEmail}\n` +
            ` - PAR Rating: ${pdfRatingText(rating.parRating)}\n` +
            (specialRating ? ` - Top 5%/20% Rating: ${specialRating}\n` : "") +
            ` - PAR Shared By: ${rating.parRatingSharedBy || "Not Provided"}`,
          colSpan: 2,
          styles: { halign: "left", fontSize: 12, cellPadding: 10 },
        },
      ],
    ],
    showHead: "firstPage",
    body: rows,
    startY: 30,
    styles: { fontSize: 9, cellPadding: 4, overflow: "linebreak", valign: "top" },
    columnStyles: { 0: { cellWidth: 160 }, 1: { cellWidth: "auto" } },
  });

  doc.save(`${rating.parEmployeeEmail}_par_summary.pdf`);
}

/** A PAR's 360° feedback as its lead and PAR admins see it in a PAR 2.0 cycle: an employee's PAR 360°, or a
 * leader's Leadership 360°. `full` adds every Leadership 360° response in full, for PAR admins only. */
export type ParReview360PdfSection =
  | { kind: "PAR"; responses: Review360Responses; deadlinePassedEverywhere: boolean }
  | { kind: "LEADERSHIP"; results?: Leadership360PdfSection; full: boolean };

// A PAR of a PAR 2.0 cycle as its lead or a PAR admin reviews it, with what the review screen shows: the lead's
// feedback with their 360° summary, the admin comment (PAR admins only), the guided self-review and the 360°
// feedback. A leader's Leadership 360° has the averages and comments for their lead, and every response in full only
// for PAR admins: only they can take the whole responses away.
export function downloadParReviewPdf({
  rating,
  leadComment,
  adminComment,
  selfReview,
  review360,
}: {
  rating: ParRating;
  leadComment: string;
  adminComment?: string;
  /** Null when the employee hasn't shared it. */
  selfReview: { definition: FormDefinition; answers: SelfReviewAnswers } | null;
  review360: ParReview360PdfSection;
}): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const rows: PdfRow[] = [];
  const section = (title: string) => rows.push([{ content: title, colSpan: 2, styles: SECTION_ROW }]);
  const note = (label: string, text: string) => rows.push([label, { content: text, styles: TEXT_CELL }]);

  section("Lead's feedback");
  note("Lead comment", leadComment ? htmlToPdfText(leadComment) : "-");
  const lead360Summary = decodeParComment(rating.parLead360Summary);
  if (!isEmptyHtml(lead360Summary)) note("360° summary", htmlToPdfText(lead360Summary));
  if (adminComment !== undefined && !isEmptyHtml(adminComment)) note("Admin comment", htmlToPdfText(adminComment));

  section("Self-review");
  if (selfReview) rows.push(...selfReviewRows(selfReview));
  else note("Self-review", "The employee hasn't shared their self-review yet");

  if (review360.kind === "PAR") {
    const { responses, deadlinePassedEverywhere } = review360;
    const definition = responses.template.definition;
    section(`PAR 360° results (${responsesText(responses.responseCount)})`);
    if (responses.responseCount >= MIN_360_RESPONSES) {
      note("360° index", responses.index?.toFixed(2) ?? "-");
      if (responses.teamIndex !== undefined) note("Team average", responses.teamIndex.toFixed(2));
      for (const q of allFormQuestions(definition).filter((x) => x.type === "RATING")) {
        const a = responses.questionAverages.find((x) => x.questionId === q.id);
        if (a) note(q.text, `${a.average.toFixed(2)} (${a.ratingCount} ratings)`);
      }
    } else {
      note(
        "360° index",
        deadlinePassedEverywhere
          ? `Fewer than ${MIN_360_RESPONSES} people submitted by the 360° deadline, so there's no 360° index this cycle.`
          : `The 360° index shows after ${MIN_360_RESPONSES} or more submissions.`,
      );
    }
    if (responses.responses.length > 0) {
      rows.push([{ content: "Responses", colSpan: 2, styles: SUBSECTION_ROW }]);
      for (const r of responses.responses) {
        note(r.reviewerName ?? r.reviewerEmail, answersText(allFormQuestions(definition), r.answers));
      }
    }
  } else {
    const results = review360.results;
    const summary = results?.summary;
    section(`Leadership 360° results${summary ? ` (${responsesText(summary.responseCount)})` : ""}`);
    if (!results || !summary?.available) {
      note("Results", summary?.reason ?? "No Leadership 360° results for this cycle yet");
    } else if (summary.responseCount < MIN_360_RESPONSES) {
      note("Results", `The averages and comments show after ${MIN_360_RESPONSES} or more responses.`);
    } else {
      rows.push(...leadership360SummaryRows(results));
    }
    const questions = results ? allFormQuestions(results.definition) : [];
    const named = review360.full ? (summary?.namedResponses ?? []) : [];
    const anonymous = review360.full ? (summary?.anonymousResponses ?? []) : [];
    if (named.length + anonymous.length > 0) {
      rows.push([{ content: "Responses", colSpan: 2, styles: SUBSECTION_ROW }]);
      for (const r of named) {
        const who = [r.respondentName ?? r.respondentEmail, r.submittedOn ? formatShortDate(r.submittedOn) : ""]
          .filter(Boolean)
          .join(" · ");
        note(r.latest ? who : `${who} · earlier response`, answersText(questions, r.answers));
      }
      for (const r of anonymous) note("Anonymous", answersText(questions, r.answers));
    }
  }

  savePar2Pdf(doc, rating, rows);
}

const responsesText = (count: number) => `${count} ${count === 1 ? "response" : "responses"}`;

function allFormQuestions(definition: FormDefinition): FormQuestion[] {
  return definition.sections.flatMap((s) => s.questions);
}

// Legacy counterpart to downloadParPdf above: every titled group (Employee
// PAR / Lead's Feedback, and each era's own category -- "General",
// "Quality & Dependability, Job Knowledge", etc.) is its own autoTable
// call, chained down the page via startY = the previous call's finalY. A
// real `head` (not a styled body row) makes jsPDF-autotable repeat that
// header at the top of a continuation page if the group's content spans
// pages.
//
// hideThreeSixtyFeedback mirrors the on-screen privacy gate: an employee's
// own self-view PDF must never leak reviewer-identifiable 360 feedback that
// the on-screen self-view already hides -- every admin call site passes
// false (or omits it) so 360 feedback is included there as normal.
export function downloadLegacyParPdf(
  record: ParLegacyHistory,
  questionAnswers: ParLegacyQuestionAnswer[],
  hideThreeSixtyFeedback = false,
): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });

  const cycleName = formatLegacyCycleName(record.cycleName);
  const employeeGroups = getLegacyQuestionGroups(cycleName, questionAnswers, "employee") ?? [];
  const leadGroups = getLegacyQuestionGroups(cycleName, questionAnswers, "lead") ?? [];
  // Same gate as ParLegacyRecordDetail.tsx's own legacy2015EmployeeRating:
  // only 2015 (catalogued) cycles have a real employee-side rating. Keyed
  // on the catalog itself, not on employeeGroups -- a 2015 record with no
  // per-question employee answers still has its employeeScoreCode.
  const legacy2015EmployeeRating =
    LEGACY_2015_CATALOG[cycleName] ? resolveLegacy2015EmployeeRatingLabel(record.employeeScoreCode) : null;
  const resolved = resolveLegacyRating(cycleName, record.managerScoreCode, questionAnswers);
  const rating = resolved.rating ?? record.overallRating;
  const special = resolved.special ?? record.overallSpecialRating;

  // Same 2017 Q3/Q4 "score, not a narrative comment" special case as
  // ParLegacyRecordDetail.tsx's own isLegacy2017ScoreCycle -- the Manager
  // Overall Comments value is a bare score (e.g. "68.0"), shown after the
  // per-question group blocks as "Score", not as "Lead Comment" before them.
  const isLegacy2017ScoreCycle =
    (cycleName === "2017 Quarterly Review - Q3" || cycleName === "2017 Quarterly Review - Q4") &&
    record.managerScoreCode === 3;

  // Same "360 Confirmation" workflow-note section as
  // ParLegacyRecordDetail.tsx's own threeSixtyConfirmationAnswer -- shown
  // here too (not gated to admin), per explicit local request.
  const threeSixtyConfirmationAnswer = questionAnswers.find(
    (qa) => isThreeSixtyConfirmation(qa) && hasLegacyContent(qa.managerFeedback),
  )?.managerFeedback;

  const sharedByName = getLegacySharedByName(questionAnswers);

  const contentStyles = { textColor: [50, 50, 50] as [number, number, number], cellPadding: 6 };
  const baseTableStyles = { fontSize: 9, cellPadding: 4, overflow: "linebreak" as const, valign: "top" as const };
  const columnStyles = { 0: { cellWidth: 220 }, 1: { cellWidth: "auto" as const } };

  let cursorY = 30;
  const pageHeight = doc.internal.pageSize.getHeight();
  // Reserve enough room for a header plus at least one short row before
  // ever starting a block -- otherwise a block's head alone can fit in the
  // little room left at the bottom of a page even when its first body row
  // can't, and autoTable reprints the same head again at the top of the
  // next page right above itself.
  const MIN_BLOCK_HEIGHT = 90;
  // alwaysShow keeps a section title when it has no rows -- on 2015
  // category cycles, a side's top rows can be empty while its category
  // groups still print below it.
  // blockColumnStyles: a block whose only rows span both columns (the
  // overall-comment blocks) must pass {} -- with the shared fixed/"auto"
  // widths, the empty "auto" column gets an invalid width and jsPDF throws
  // "Invalid arguments passed to jsPDF.rect".
  const addBlock = (
    title: string,
    rows: PdfRow[],
    level: "section" | "group",
    alwaysShow = false,
    blockColumnStyles: typeof columnStyles | Record<string, never> = columnStyles,
  ) => {
    if (rows.length === 0 && !alwaysShow) return;
    if (pageHeight - cursorY < MIN_BLOCK_HEIGHT) {
      doc.addPage();
      cursorY = 30;
    }
    autoTable(doc, {
      head: [
        [
          {
            content: title,
            colSpan: 2,
            styles:
              level === "section"
                ? { fontStyle: "bold", fontSize: 11, halign: "left" }
                : {
                    fontStyle: "bold",
                    fontSize: 9,
                    halign: "left",
                    fillColor: [245, 245, 245] as [number, number, number],
                    textColor: [20, 20, 20] as [number, number, number],
                  },
          },
        ],
      ],
      body: rows,
      startY: cursorY,
      showHead: "everyPage",
      styles: baseTableStyles,
      columnStyles: blockColumnStyles,
      margin: { top: 30, bottom: 30 },
    });
    cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;
  };

  // Prints 2015's named category groups as their own titled blocks; every
  // other layout's rows go straight into the side's top rows below. `side`
  // selects the answer field.
  const addAnswerGroups = (groups: typeof employeeGroups, side: "employee" | "lead") => {
    for (const group of groups) {
      addBlock(
        group.title,
        group.rows.map((row) => [
          row.label,
          { content: legacyRowAnswer(row, side) || "-", styles: contentStyles },
        ]),
        "group",
      );
    }
  };

  // 2021 onward always prints the line (even as "Not Assigned"), matching
  // ParLegacyRecordDetail.tsx's own dedicated Top 5%/20% Rating row.
  const hideSpecialRating = !legacyCycleHasSpecialRatings(cycleName);
  // 2015 cycles only: those have both an employee and a lead rating, so
  // neither goes in the header -- each side's rating sits in its own section
  // instead (Employee's Feedback already carries the employee's; Lead's
  // Feedback gets the lead's below).
  const isLegacy2015Cycle = cycleName.startsWith("2015 ");
  const headerLines = [
    ` - Employee: ${record.employeeEmail}`,
    ` - Cycle: ${legacyCycleLabel(cycleName)} (Legacy - PeopleHR)`,
    ...(isLegacy2015Cycle ? [] : [` - PAR Rating: ${pdfRatingText(rating ?? undefined)}`]),
    ...(hideSpecialRating ? [] : [` - Top 5%/20% Rating: ${pdfRatingText(special ?? undefined)}`]),
    ` - PAR Shared By: ${sharedByName ?? "-"}`,
  ];

  autoTable(doc, {
    head: [
      [
        {
          content: headerLines.join("\n"),
          colSpan: 2,
          styles: { halign: "left", fontSize: 12, cellPadding: 10 },
        },
      ],
    ],
    showHead: "firstPage",
    body: [],
    startY: cursorY,
    styles: baseTableStyles,
    columnStyles,
  });
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14;

  // Same as the on-screen detail view: each side shows its per-question
  // feedback first, then its overall comment as its own headed block --
  // always both, each "N/A" when blank, never one standing in for the other.
  const addOverallComment = (title: string, comment: string | null) => {
    addBlock(
      title,
      [[{ content: hasLegacyContent(comment) ? htmlToPdfText(comment!) : "N/A", colSpan: 2, styles: contentStyles }]],
      "group",
      false,
      {},
    );
  };

  // Each side's answers sit directly under its "Employee's Feedback" /
  // "Lead's Feedback" bar -- no separate "Employee Feedback" / "Lead
  // Feedback" sub-heading echoing it. 2015's named categories still print
  // as their own titled blocks below the bar.
  const addSideAnswers = (
    sectionTitle: string,
    emptyLabel: string,
    topRows: PdfRow[],
    groups: typeof employeeGroups,
    side: "employee" | "lead",
  ) => {
    const hasCategories = groups.some((group) => group.layout === "category");
    if (groups.length === 0) {
      topRows.push([emptyLabel, { content: "N/A", styles: contentStyles }]);
    } else if (!hasCategories) {
      for (const group of groups) {
        for (const row of group.rows) {
          topRows.push([
            row.label,
            { content: legacyRowAnswer(row, side) || "-", styles: contentStyles },
          ]);
        }
      }
    }
    addBlock(sectionTitle, topRows, "section", true);
    if (hasCategories) {
      addAnswerGroups(groups, side);
    }
  };

  // ---- Employee's Feedback ----
  const employeeTopRows: PdfRow[] = [];
  if (legacy2015EmployeeRating) {
    employeeTopRows.push(["PAR Rating", { content: legacy2015EmployeeRating, styles: contentStyles }]);
  }
  addSideAnswers("Employee's Feedback", "Employee Feedback", employeeTopRows, employeeGroups, "employee");
  addOverallComment("Employee Additional Comments", record.overallCommentEmployee);

  // ---- Lead's Feedback ----
  const leadTopRows: PdfRow[] = [];
  if (isLegacy2015Cycle) {
    leadTopRows.push(["PAR Rating", { content: pdfRatingText(rating ?? undefined), styles: contentStyles }]);
  }
  addSideAnswers("Lead's Feedback", "Lead Feedback", leadTopRows, leadGroups, "lead");
  if (!isLegacy2017ScoreCycle) {
    addOverallComment("Lead Additional Comments", record.overallCommentManager);
  }
  if (threeSixtyConfirmationAnswer) {
    addBlock(
      "360 Confirmation",
      [["360 Confirmation", { content: htmlToPdfText(threeSixtyConfirmationAnswer), styles: contentStyles }]],
      "section",
    );
  }
  // Takes the overall comment's place on score cycles -- always printed,
  // "N/A" when blank, same as the on-screen view.
  if (isLegacy2017ScoreCycle) {
    const score = hasLegacyContent(record.overallCommentManager) ? htmlToPdfText(record.overallCommentManager!) : "N/A";
    addBlock("Score", [["Score", { content: score, styles: contentStyles }]], "section");
  }

  // ---- 360° Feedback ----
  if (!hideThreeSixtyFeedback) {
    const reviews = parseLegacyFeedback360(record.feedback360);
    const reviewRows: PdfRow[] = reviews.map((review) => {
      const rating = review.reviewRating ? stripRedundantRatingPrefix(review.reviewRating) : "";
      const ratingSuffix = rating ? ` (Rating: ${rating})` : "";
      const content = review.reviewComment ? htmlToPdfText(review.reviewComment) : "No comment provided";
      return [`${review.reviewerName}${ratingSuffix}`, { content, styles: contentStyles }];
    });
    addBlock("360° Feedback", reviewRows, "section");
  }

  // Includes the cycle name -- without it, downloading PDFs for several
  // different cycles all produced the exact same filename
  // (`{email}_legacy_par_summary.pdf`), so the browser just appended
  // "(1)", "(2)"... instead of giving each cycle its own distinguishable
  // file. Sanitized for the filesystem: spaces/slashes/other punctuation
  // in a real cycle name (e.g. "2017 Quarterly Review - Q1") replaced
  // with underscores, collapsed, and trimmed.
  const safeCycleName = legacyCycleLabel(cycleName)
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  doc.save(`${record.employeeEmail}_${safeCycleName}_legacy_par_summary.pdf`);
}

// Converts sanitized comment HTML into indented plain text for the PDF body
// — lists become "•"/"1." lines, matching what the rich-text editor showed.
const BLOCK_TAGS = new Set(["P", "UL", "OL"]);

export function htmlToPdfText(html: string): string {
  const root = document.createElement("div");
  root.innerHTML = sanitizeParHtml(html);

  const walk = (el: Element, depth: number): string => {
    const indent = "    ".repeat(depth);
    if (el.tagName === "UL" || el.tagName === "OL") {
      const ordered = el.tagName === "OL";
      return Array.from(el.children)
        .map((li, i) => `${indent}${ordered ? `${i + 1}.` : "•"} ${walk(li, depth + 1).trim()}\n`)
        .join("");
    }
    // Recurse only while there are further block-level children (nested
    // paragraphs/lists), so each one keeps its own line. A leaf paragraph
    // or list item is read via `textContent` in one go — walking its
    // *element* children alone would skip direct text sitting beside
    // inline formatting, e.g. "the"/"." in <p><b>Shipped</b> the <em>port</em>.</p>.
    const hasBlockChildren = Array.from(el.children).some((c) => BLOCK_TAGS.has(c.tagName));
    if (hasBlockChildren) {
      return Array.from(el.children)
        .map((child) => walk(child, depth))
        .join("");
    }
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    return text ? `${text}\n` : "";
  };

  const text = walk(root, 0)
    .split("\n")
    .map((line) => (line.trim() ? `    ${line}` : line))
    .join("\n")
    .trim();
  return text || "-";
}
