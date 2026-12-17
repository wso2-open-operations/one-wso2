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

// Pure rules for the responsibility handover and emergency contact number on
// the apply forms.

import type { Handover } from "../api/leaveTypes";

/** Most people the work can be handed over to. */
export const MAX_HANDOVERS = 10;
/** Longest handover note, in characters. */
export const HANDOVER_NOTE_MAX = 200;
/** Longest emergency contact number, in characters, spaces and symbols included. */
export const EMERGENCY_CONTACT_MAX = 30;
const MIN_CONTACT_DIGITS = 6;
const MAX_CONTACT_DIGITS = 15;

/** A handover row as it is being filled in: the person may not be chosen yet. */
export interface HandoverDraft {
  /** Work email of the person taking over, or null while no one is chosen. */
  email: string | null;
  /** The work they take over, as typed. */
  note: string;
}

/** A new, empty handover row. */
export const EMPTY_HANDOVER: HandoverDraft = { email: null, note: "" };

/**
 * Returns a message describing what is missing or wrong in the handover rows,
 * or "" when they can be sent. At least one person is required, each with a
 * note, and not the applicant.
 */
export function handoverProblem(drafts: HandoverDraft[], applicantEmail: string | null | undefined): string {
  const applicant = (applicantEmail ?? "").trim().toLowerCase();
  if (drafts.length === 0) return "Add at least one person to take over your work.";
  if (drafts.length > MAX_HANDOVERS) return `You can add at most ${MAX_HANDOVERS} people.`;
  const seen = new Set<string>();
  for (const draft of drafts) {
    const email = (draft.email ?? "").trim().toLowerCase();
    if (!email) return "Choose the person taking over each piece of work.";
    if (email === applicant) return "You can't hand over your work to yourself.";
    if (seen.has(email)) return "Each person can be added only once.";
    seen.add(email);
    const note = draft.note.trim();
    if (!note) return "Add a note on the work each person will take over.";
    if (note.length > HANDOVER_NOTE_MAX) return `A note can be at most ${HANDOVER_NOTE_MAX} characters.`;
  }
  return "";
}

/**
 * Returns a message when the emergency contact number is invalid, or "" when it is acceptable (including empty).
 * A valid number has at most one leading +, 6 to 15 digits and at most 30 characters.
 */
export function emergencyContactProblem(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const message = "Enter a phone number, using digits, spaces, a leading +, hyphens and brackets.";
  if (trimmed.length > EMERGENCY_CONTACT_MAX || !/^\+?[0-9 ()-]+$/.test(trimmed)) return message;
  const digits = trimmed.replace(/[^0-9]/g, "").length;
  if (digits < MIN_CONTACT_DIGITS || digits > MAX_CONTACT_DIGITS) return message;
  return "";
}

/** The rows as the leave request takes them, trimmed. Only call once `handoverProblem` returns "". */
export function toHandoverPayload(drafts: HandoverDraft[]): Handover[] {
  return drafts.map((draft) => ({ email: (draft.email ?? "").trim(), note: draft.note.trim() }));
}

/** The emergency contact number as the leave request takes it: trimmed, or null when empty. */
export function toEmergencyContactPayload(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** The chosen emails, for the availability check. */
export function chosenHandoverEmails(drafts: HandoverDraft[]): string[] {
  return drafts.map((draft) => (draft.email ?? "").trim()).filter(Boolean);
}

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
