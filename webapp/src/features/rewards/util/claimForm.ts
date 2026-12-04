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

import type { RewardsCatalog, RewardsCatalogActivity, RewardsCreateClaim } from "../api/rewardsTypes";
import { claimableCategories, findActivity } from "./catalogView";
import { dateBounds, formatDate, yearOf } from "./civilDate";
import { messageForCode, type RewardsMessageValues } from "./rewardsError";

/** What the New claim form holds. The three pickers steer the form; the request carries the picked activity's id. */
export interface ClaimFormValues {
  categoryId: string;
  subcategoryId: string;
  activityId: string;
  /** "YYYY-MM-DD", or "" while none is picked. */
  dateCompleted: string;
  note: string;
  walletAddress: string;
  /** The link rows as typed, blank ones included. */
  links: string[];
  organizerEmail: string | null;
  /** Typed for any activity, but only sent for one with an event group (a hackathon). */
  eventName: string;
}

/** What the rules need besides the form: the activity, the claim rules from the catalog, and the uploads. */
export interface ClaimFormContext {
  readonly activity: RewardsCatalogActivity;
  /** The launch date, the earliest date a claim may name. */
  readonly launch: string;
  /** How many days back a claim may name; 0 means no window. */
  readonly windowDays: number;
  /** Today in the browser (`browserToday()`). */
  readonly today: string;
  /** How many of the form's files are finished, still uploading and failed. */
  readonly uploads: { readonly done: number; readonly pending: number; readonly failed: number };
}

/** Each broken rule's message, under the field it belongs to. Empty when the form is fit to send. */
export type ClaimFormErrors = Partial<Record<keyof ClaimFormValues | "evidence", string>>;

// The limits of the backend (backend-spec 6.1), which the form checks first so it never sends a claim that is
// refused for them. The note's and the links' are exported: the fields that show them count against the same ones.
export const MAX_NOTE = 500;
const MIN_EVENT_NAME = 3;
const MAX_EVENT_NAME = 120;
export const MAX_LINKS = 3;
const MAX_LINK_LENGTH = 2048;

// Messages the error copy table (frontend-spec 5.5) has no row for: the backend's own words for the same rules,
// and the form's own for what only the form can see.
const DATE_REQUIRED = "Pick the date you completed it.";
const NOTE_REQUIRED = "Add a note about what you did.";
const NOTE_TOO_LONG = `Keep the note to ${MAX_NOTE} characters or fewer.`;
const TOO_MANY_LINKS = `Add at most ${MAX_LINKS} links.`;
const UPLOADING = "Wait for your files to finish uploading.";
const UPLOAD_FAILED = "Remove or retry the file that did not upload.";

/** The error copy table's wording for a code. Every code asked for here has a row, so the fallback never shows. */
const copy = (code: string, values?: RewardsMessageValues): string => messageForCode(code, values) ?? code;

/** Characters as the backend counts them (runes): an emoji is one, though JavaScript's `length` says two. */
const runes = (text: string): number => Array.from(text).length;

const hasControlCharacter = (text: string): boolean =>
  Array.from(text).some((char) => {
    const code = char.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });

/** Whether the activity asks for an event name: both hackathon activities do, through their event group. */
const takesEventName = (activity: RewardsCatalogActivity): boolean => Boolean(activity.eventGroup);

/** The link rows that hold something, trimmed: a blank row is an unused one, not a mistake. */
const filledLinks = (links: readonly string[]): string[] => links.map((link) => link.trim()).filter(Boolean);

/**
 * Whether a link is one the backend takes: `https`, with a host, no user info, at most 2,048 characters and
 * nothing a URL parser would quietly repair. Spaces around it are ignored, as {@link toRequest} trims them.
 */
export function isValidHttpsLink(link: string): boolean {
  const text = link.trim();
  if (runes(text) > MAX_LINK_LENGTH || hasControlCharacter(text)) return false;
  const scheme = /^https:\/\//i.exec(text);
  if (!scheme) return false;
  const authority = text.slice(scheme[0].length).split(/[/?#]/, 1)[0];
  if (authority === "" || authority.includes("@") || /\s/.test(authority)) return false;
  try {
    return new URL(text).hostname !== "";
  } catch {
    return false;
  }
}

function dateError(date: string, { launch, windowDays, today }: ClaimFormContext): string | undefined {
  if (Number.isNaN(yearOf(date))) return DATE_REQUIRED;
  const { min, max } = dateBounds(launch, windowDays, today);
  if (date < launch) return copy("date_before_launch", { launchDate: formatDate(launch) });
  if (date > max) return copy("date_in_future");
  if (date < min) return copy("date_outside_window", { windowDays });
  return undefined;
}

function noteError(note: string): string | undefined {
  const trimmed = note.trim();
  if (trimmed === "") return NOTE_REQUIRED;
  return runes(trimmed) > MAX_NOTE ? NOTE_TOO_LONG : undefined;
}

function linksError(links: readonly string[]): string | undefined {
  if (links.length > MAX_LINKS) return TOO_MANY_LINKS;
  return links.every(isValidHttpsLink) ? undefined : copy("invalid_link");
}

/** A running or failed upload blocks sending, even when a link would do, so a file is never left out unseen. */
function evidenceError(
  { done, pending, failed }: ClaimFormContext["uploads"],
  links: readonly string[],
): string | undefined {
  if (pending > 0) return UPLOADING;
  if (failed > 0) return UPLOAD_FAILED;
  return done === 0 && links.length === 0 ? copy("evidence_required") : undefined;
}

function eventNameError(name: string): string | undefined {
  const length = runes(name.trim());
  if (length < MIN_EVENT_NAME) return copy("event_name_required");
  return length > MAX_EVENT_NAME ? copy("event_name_too_long") : undefined;
}

/**
 * Every rule the backend would refuse the claim for that the form can see for itself (backend-spec 6.1), with
 * the words of frontend-spec 5.5. It leaves out what only the backend can know: the yearly limit, whether the
 * wallet is still the caller's, who the organizer is, and whether the hackathon was claimed before.
 */
export function validateClaim(values: ClaimFormValues, context: ClaimFormContext): ClaimFormErrors {
  const links = filledLinks(values.links);
  const found: ClaimFormErrors = {
    dateCompleted: dateError(values.dateCompleted, context),
    note: noteError(values.note),
    walletAddress: values.walletAddress === "" ? copy("no_wallet") : undefined,
    links: linksError(links),
    evidence: evidenceError(context.uploads, links),
    eventName: takesEventName(context.activity) ? eventNameError(values.eventName) : undefined,
  };
  return Object.fromEntries(Object.entries(found).filter(([, message]) => message !== undefined));
}

/**
 * The POST /claims body for a form that passed {@link validateClaim}. The activity decides what is sent: its id,
 * an event name only for a hackathon and an organizer only for an activity that takes one, whatever was typed
 * before the activity changed. The note and the links are trimmed and blank link rows are left out.
 *
 * @param values - The form
 * @param uploadIds - The ids of the finished uploads, and only those
 * @param clientRequestId - The id made once per form; a retry sends the same one
 * @param activity - The picked activity, whose id is the one sent: the form's own `activityId` only picks it
 */
export function toRequest(
  values: ClaimFormValues,
  uploadIds: readonly string[],
  clientRequestId: string,
  activity: RewardsCatalogActivity,
): RewardsCreateClaim {
  const organizerEmail = values.organizerEmail?.trim();
  return {
    clientRequestId,
    activityId: activity.id,
    dateCompleted: values.dateCompleted,
    note: values.note.trim(),
    walletAddress: values.walletAddress,
    evidenceIds: [...uploadIds],
    links: filledLinks(values.links),
    ...(activity.takesOrganizer && organizerEmail ? { organizerEmail } : {}),
    ...(takesEventName(activity) ? { eventName: values.eventName.trim() } : {}),
  };
}

/**
 * What the form starts on: the activity of `?activity=` when the catalog has it and it can be claimed, else the
 * first activity there is to claim (the first category's first sub-category's first), and nothing when there is
 * none. An unknown id and an automatic activity (tenure) are ignored, as the address may be stale or typed.
 *
 * @param catalog - The whole catalog
 * @param prefill - The `?activity=` of the address, or null when it has none
 */
export function initialClaimValues(catalog: RewardsCatalog, prefill: string | null): ClaimFormValues {
  const found = prefill ? findActivity(catalog, prefill) : undefined;
  const wanted = found && !found.activity.automatic ? found : undefined;
  const category = wanted?.category ?? claimableCategories(catalog)[0];
  const subcategory = wanted?.subcategory ?? category?.subcategories[0];
  const activity = wanted?.activity ?? subcategory?.activities[0];
  return {
    categoryId: category?.id ?? "",
    subcategoryId: subcategory?.id ?? "",
    activityId: activity?.id ?? "",
    dateCompleted: "",
    note: "",
    walletAddress: "",
    links: [],
    organizerEmail: null,
    eventName: "",
  };
}

/**
 * The form field a backend error code belongs on, or undefined when it is about no one field (or about a field
 * the picked activity's form does not show: `organizer_not_allowed` and `event_name_not_allowed` name an
 * organizer or an event name the form never offered it). The codes of POST /claims' 400 rules, by their family:
 * `date_*`, `note_*`, `evidence_*`, `organizer_*`, `event_name_*`, `invalid_link` and `too_many_*`.
 *
 * @param code - The `errorCode` of the refusal; undefined for a plain 400, which names its field in its message
 */
export function claimFieldOf(code: string | undefined): keyof ClaimFormErrors | undefined {
  if (!code) return undefined;
  if (code === "organizer_not_allowed" || code === "event_name_not_allowed") return undefined;
  if (code.startsWith("date_")) return "dateCompleted";
  if (code.startsWith("note_")) return "note";
  if (code === "invalid_link" || code === "too_many_links") return "links";
  if (code.startsWith("evidence_") || code === "too_many_files") return "evidence";
  if (code.startsWith("organizer_")) return "organizerEmail";
  if (code.startsWith("event_name_")) return "eventName";
  return undefined;
}
