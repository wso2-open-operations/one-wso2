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
import type { FormDefinition, Leadership360Summary } from "../api/leadership360Types";
import { formatShortDate } from "./parDate";
import { stepSections } from "./leadership360Form";

/** One area of the form (a section with ratings) as the summary reports it. */
export interface Leadership360Area {
  title: string;
  /** The area's average across every rating given in it, or undefined when nobody rated it. */
  average?: number;
  statements: { text: string; average?: number; ratingCount: number }[];
}

/** A leader's Leadership 360° summary, as the PDF lays it out: the overall average, each area's average with its
 * statements', and the comments, each with its writer or "Anonymous". No individual responses, and not how the
 * respondents work with the leader, which could point to who wrote what. */
export interface Leadership360Report {
  leaderName: string;
  jobRole?: string | null;
  surveyName?: string;
  responseCount: number;
  overallAverage?: number;
  scaleMax: number;
  areas: Leadership360Area[];
  comments: { text: string; by: string }[];
}

/** The summary's figures grouped by the form's areas, in the form's order. An area's average weighs each statement's
 * average by how many rated it, as the overall average does. */
export function leadership360Report(
  summary: Leadership360Summary,
  definition: FormDefinition,
  leader: { name: string; jobRole?: string | null; surveyName?: string },
): Leadership360Report {
  const averages = new Map(summary.questionAverages.map((a) => [a.questionId, a]));
  const areas = stepSections(definition)
    .map((section) => {
      const statements = section.questions
        .filter((q) => q.type === "RATING")
        .map((q) => ({ text: q.text, average: averages.get(q.id)?.average, ratingCount: averages.get(q.id)?.ratingCount ?? 0 }));
      const rated = statements.filter((s) => s.average !== undefined && s.ratingCount > 0);
      const count = rated.reduce((n, s) => n + s.ratingCount, 0);
      const average = count > 0 ? rated.reduce((sum, s) => sum + s.average! * s.ratingCount, 0) / count : undefined;
      return { title: section.title, average, statements };
    })
    .filter((area) => area.statements.length > 0);
  return {
    leaderName: leader.name,
    jobRole: leader.jobRole,
    surveyName: leader.surveyName,
    responseCount: summary.responseCount,
    overallAverage: summary.overallAverage,
    scaleMax: Math.max(...Object.values(definition.scales).map((s) => s.max), 5),
    areas,
    comments: [
      ...summary.namedComments.map((c) => ({ text: c.comment, by: c.respondentName ?? c.respondentEmail })),
      ...summary.comments.map((text) => ({ text, by: "Anonymous" })),
    ],
  };
}

const PAGE = { width: 595.28, height: 841.89, margin: 48 };
const NAVY: [number, number, number] = [27, 34, 54];
const ORANGE: [number, number, number] = [241, 78, 35];
const TRACK: [number, number, number] = [232, 234, 238];
const INK: [number, number, number] = [33, 37, 41];
const MUTED: [number, number, number] = [108, 117, 125];
const PANEL: [number, number, number] = [246, 247, 249];

const score = (value: number | undefined) => (value === undefined ? "–" : value.toFixed(2));

/** Lays out a leader's Leadership 360° summary as a report and saves it. */
export function downloadLeadership360Pdf(report: Leadership360Report, filename: string): void {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const { width, height, margin } = PAGE;
  const content = width - margin * 2;
  let y = 0;

  // A new page when the next block wouldn't fit above the footer.
  const room = (needed: number) => {
    if (y + needed > height - margin - 24) {
      doc.addPage();
      y = margin;
    }
  };
  const bar = (x: number, top: number, w: number, value: number | undefined, h = 6) => {
    doc.setFillColor(...TRACK);
    doc.roundedRect(x, top, w, h, h / 2, h / 2, "F");
    if (value !== undefined && value > 0) {
      doc.setFillColor(...ORANGE);
      doc.roundedRect(x, top, Math.max(h, (w * Math.min(value, report.scaleMax)) / report.scaleMax), h, h / 2, h / 2, "F");
    }
  };

  // Header band.
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, width, 118, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text("LEADERSHIP 360° RESULTS", margin, 44);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text(report.leaderName, margin, 72);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const subtitle = [report.jobRole, report.surveyName].filter(Boolean).join("  ·  ");
  if (subtitle) doc.text(subtitle, margin, 92);
  doc.text(
    `${report.responseCount} ${report.responseCount === 1 ? "response" : "responses"}  ·  Generated ${formatShortDate(
      localDate(new Date()),
    )}`,
    margin,
    subtitle ? 106 : 92,
  );
  y = 118 + 28;

  // Overall.
  doc.setFillColor(...PANEL);
  doc.roundedRect(margin, y, content, 78, 8, 8, "F");
  doc.setTextColor(...MUTED);
  doc.setFontSize(10);
  doc.text("Overall Average Score", margin + 20, y + 26);
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(30);
  doc.text(score(report.overallAverage), margin + 20, y + 60);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...MUTED);
  doc.text(`out of ${report.scaleMax}`, margin + 96, y + 60);
  bar(margin + 180, y + 48, content - 200, report.overallAverage, 10);
  y += 78 + 30;

  // Each area: its average, then its statements.
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  room(40);
  doc.text("Summary by area", margin, y);
  y += 22;
  const labelWidth = content * 0.55;
  for (const area of report.areas) {
    room(44 + area.statements.length * 30);
    doc.setDrawColor(...TRACK);
    doc.line(margin, y, margin + content, y);
    y += 20;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(...INK);
    doc.text(area.title, margin, y);
    doc.text(score(area.average), margin + content, y, { align: "right" });
    y += 16;
    for (const s of area.statements) {
      const lines = doc.setFont("helvetica", "normal").setFontSize(10).splitTextToSize(s.text, labelWidth - 12) as string[];
      room(lines.length * 13 + 12);
      doc.setTextColor(...INK);
      doc.text(lines, margin, y);
      bar(margin + labelWidth, y - 7, content - labelWidth - 76, s.average);
      doc.setFont("helvetica", "bold");
      doc.text(score(s.average), margin + content - 34, y, { align: "right" });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(`${s.ratingCount} rating${s.ratingCount === 1 ? "" : "s"}`, margin + content, y, { align: "right" });
      y += lines.length * 13 + 8;
    }
    y += 8;
  }

  // Written comments.
  y += 10;
  room(60);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(...INK);
  doc.text("Additional comments", margin, y);
  y += 18;
  if (report.comments.length === 0) {
    doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...MUTED);
    doc.text("No written comments.", margin, y);
    y += 16;
  }
  // A comment longer than the room left goes on in further boxes on the next pages, its writer under the last part.
  const bottom = height - margin - 24;
  for (const c of report.comments) {
    let lines = doc.setFont("helvetica", "normal").setFontSize(10).splitTextToSize(c.text, content - 28) as string[];
    while (lines.length > 0) {
      const fit = Math.floor((bottom - y - 34) / 13);
      // At least a few lines together, unless that's all there is.
      if (fit < Math.min(lines.length, 3)) {
        doc.addPage();
        y = margin;
        continue;
      }
      const part = lines.slice(0, fit);
      lines = lines.slice(fit);
      const last = lines.length === 0;
      const boxHeight = part.length * 13 + (last ? 34 : 20);
      doc.setFillColor(...PANEL);
      doc.roundedRect(margin, y, content, boxHeight, 6, 6, "F");
      doc.setFillColor(...ORANGE);
      doc.rect(margin, y, 3, boxHeight, "F");
      doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...INK);
      doc.text(part, margin + 14, y + 18);
      if (last) {
        doc.setFontSize(9).setTextColor(...MUTED);
        doc.text(`— ${c.by}`, margin + 14, y + boxHeight - 10);
      }
      y += boxHeight + (last ? 10 : 6);
    }
  }

  // Footer on every page.
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...MUTED);
    doc.text(`${report.leaderName} · Leadership 360° results`, margin, height - 24);
    doc.text(`Page ${i} of ${pages}`, width - margin, height - 24, { align: "right" });
  }

  doc.save(filename);
}

// Today as YYYY-MM-DD in the browser's time zone, for the "Generated" date.
function localDate(now: Date): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/** The file name for a leader's Leadership 360° summary, without characters a file name can't hold. */
export function leadership360PdfFilename(leaderName: string, surveyName: string | undefined): string {
  const name = ["Leadership 360", leaderName, surveyName].filter(Boolean).join(" - ");
  return `${name.replace(/[\\/:*?"<>|]/g, "-")}.pdf`;
}
