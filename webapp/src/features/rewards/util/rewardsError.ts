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

import { HttpError } from "@api/http";
import { describeError, httpRetry } from "@api/errors";

/** The numbers a few messages name. Each is the caller's to supply, because the error itself does not carry them. */
export interface RewardsMessageValues {
  /** The launch date, already formatted for display. */
  readonly launchDate?: string;
  /** How many days back a claim may name. */
  readonly windowDays?: number;
  /** The year whose limit was used. */
  readonly year?: number;
  /** Claims that hold a slot of the limit in that year. */
  readonly used?: number;
  /** The yearly limit. */
  readonly max?: number;
}

/**
 * Rewards' wording for a backend error code. A message that names a number returns undefined while any
 * number it needs is missing, so the caller falls back to the server's own message rather than showing a
 * blank. `event_already_claimed` and `waiting_limit_reached` have no entry on purpose: the server's message names
 * the earlier claim, or how many claims may wait at once, which is the backend's setting.
 * None of it names a balance or a person.
 */
const MESSAGES: Readonly<Record<string, (values: RewardsMessageValues) => string | undefined>> = {
  date_before_launch: ({ launchDate }) =>
    launchDate === undefined
      ? undefined
      : `Pick a date on or after ${launchDate}. ` +
        "That is when Rewards launched, and earlier activities do not earn coins.",
  date_in_future: () => "The date cannot be in the future.",
  date_outside_window: ({ windowDays }) =>
    windowDays === undefined
      ? undefined
      : `This is older than ${windowDays} days. Claims must be sent within ${windowDays} days of the activity.`,
  evidence_required: () => "Add at least one file or link.",
  invalid_link: () => "Use a full link that starts with https://.",
  limit_reached: ({ year, used, max }) =>
    year === undefined || used === undefined || max === undefined
      ? undefined
      : `You have already claimed this for ${year} (${used} of ${max}). ` +
        "If a claim is rejected or withdrawn, you can claim again.",
  no_wallet: () => "You need a wallet to claim coins.",
  no_lead: () =>
    "HR has no lead on your record, so no one can approve this claim. " +
    "Ask People Operations to add your lead, then send it again.",
  wallet_not_owned: () => "That wallet isn't one of yours any more. Pick another.",
  organizer_is_self: () => "You can't be the organizer of your own claim. Leave it blank if you organized it.",
  event_name_required: () => "Enter the hackathon's name.",
  event_name_too_long: () => "Keep the name to 120 characters or fewer.",
  organizer_not_found: () =>
    "We couldn't find that person. Leave it blank and People Operations will review it.",
  unsupported_file: () => "Use a PDF, JPG or PNG.",
  upload_limit: () =>
    "Too many of your files are waiting to be sent, perhaps from a claim you didn't finish. " +
    "Files that aren't sent are cleared within a day. Until then, add a link instead.",
  not_active_employee: () => "Only current employees can claim coins.",
  hr_unavailable: () => "We can't check your employee record right now. Try again in a minute.",
  evidence_not_configured: () => "File uploads aren't working right now. You can add a link instead.",
  evidence_unavailable: () => "File uploads aren't working right now. You can add a link instead.",
  state_conflict: () => "This claim is no longer waiting, so it can't be withdrawn.",
  coins_unavailable: () => "We can't check your wallets right now. Try again in a minute.",
  rate_limited: () => "Too many requests. Wait a minute, then try again.",
};

/** The `errorCode` of a failed Rewards request, or undefined when the body carries none. */
export function errorCodeOf(err: unknown): string | undefined {
  if (!(err instanceof HttpError) || !err.responseBody) return undefined;
  try {
    const parsed = JSON.parse(err.responseBody) as { errorCode?: unknown };
    return typeof parsed?.errorCode === "string" && parsed.errorCode ? parsed.errorCode : undefined;
  } catch {
    return undefined;
  }
}

/**
 * What to tell an employee about a failed Rewards request: Rewards' wording for a known `errorCode`, else
 * the server's own message, else a status line. Never the raw body.
 *
 * @param err - The failure
 * @param values - The numbers the templated messages name (launch date, window, year, limit)
 */
export function messageFor(err: unknown, values: RewardsMessageValues = {}): string {
  const code = errorCodeOf(err);
  return (code && messageForCode(code, values)) || describeError(err);
}

/**
 * Rewards' wording for an `errorCode`, for a rule the form checks itself before the backend is asked. Undefined
 * when the code has no wording here, or while a number its message names is missing.
 *
 * @param code - A backend `errorCode`, such as "date_before_launch"
 * @param values - The numbers the templated messages name
 */
export function messageForCode(code: string, values: RewardsMessageValues = {}): string | undefined {
  return Object.prototype.hasOwnProperty.call(MESSAGES, code) ? MESSAGES[code](values) : undefined;
}

/** True for the backend's refusal of someone outside WSO2 (403 `not_wso2`): a denial, not a failure. */
export function isOutsideWso2(err: unknown): boolean {
  return err instanceof HttpError && err.status === 403 && errorCodeOf(err) === "not_wso2";
}

/** Query retry for Rewards reads: no retry on 4xx, one retry otherwise. */
export const rewardsRetry = httpRetry;
