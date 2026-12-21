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
import { HttpError, RequestTimeoutError } from "@api/http";
import { describeError, isNetworkFailure, serverMessage } from "@api/errors";
import { errorCodeOf, messageFor } from "@features/rewards/util/rewardsError";

/** The longest rejection reason, in characters (spec M9). The backend refuses more with `reason_too_long`. */
export const MAX_REASON = 500;

/** What the form says of a reason that is missing. The backend's `reason_required` shows the same words. */
export const REASON_REQUIRED_COPY = "Enter a reason. The employee sees it.";

/** What the form says of a reason that is too long. The backend's `reason_too_long` shows the same words. */
export const REASON_TOO_LONG_COPY = "Keep the reason to 500 characters or fewer.";

/** The words for each of the backend's reason codes: the one place the two refusals are worded. */
const REASON_COPY: Readonly<Record<string, string>> = {
  reason_required: REASON_REQUIRED_COPY,
  reason_too_long: REASON_TOO_LONG_COPY,
};

/** What a state conflict says to an approver: M1's words, about a claim that "can't be withdrawn", are not for one. */
const STATE_CONFLICT_COPY = "This claim changed since you opened it. Reload it and try again.";

/** How many characters a reason has once its blanks are trimmed, counting each code point once, as the backend does. */
export function reasonLength(raw: string): number {
  return [...raw.trim()].length;
}

/**
 * What is wrong with a reason before it is sent: the `reason_required` words for none (or only blanks), the
 * `reason_too_long` words for more than {@link MAX_REASON} characters, else undefined.
 */
export function checkReason(raw: string): string | undefined {
  const length = reasonLength(raw);
  if (length === 0) return REASON_COPY.reason_required;
  return length > MAX_REASON ? REASON_COPY.reason_too_long : undefined;
}

/**
 * The 409 codes of a decision that left the claim other than the reader opened it: decided first, withdrawn first,
 * changed since it was read, or rejected by the backend in place of the approval because HR no longer lists the
 * employee as Active or Marked leaver (`claimant_left`).
 */
const STALE_CONFLICTS: ReadonlySet<string> = new Set([
  "already_decided",
  "claim_withdrawn",
  "state_conflict",
  "claimant_left",
]);

/**
 * Whether a refused decision means the claim is no longer what the reader opened: a 409 `already_decided`,
 * `claim_withdrawn`, `state_conflict` or `claimant_left` (the claim is now rejected), or a 404 (it is no longer one
 * the reader may decide). Then the claim and the lists are read again. Any other refusal changes nothing: a 409
 * `claimant_not_found` (HR has no record of the employee) stored nothing and the claim still waits.
 */
export function isStaleDecision(err: unknown): boolean {
  if (!(err instanceof HttpError)) return false;
  if (err.status === 404) return true;
  return err.status === 409 && STALE_CONFLICTS.has(errorCodeOf(err) ?? "");
}

/**
 * What an approver is told when an approval may have been stored without their hearing of it (see
 * {@link isLostAnswer}). The claim is read again at once, and the drawer shows it as it now stands.
 */
export const APPROVAL_UNCLEAR_COPY =
  "We couldn't tell whether your approval went through. The claim is shown as it stands now.";

/** The statuses a gateway answers with when it gave up on, or lost, a request the backend may still have done. */
const GATEWAY_GAVE_UP: ReadonlySet<number> = new Set([408, 502, 503, 504]);

/**
 * The codes Rewards itself sends with one of those statuses, for a write it refused before storing anything: a 503
 * `hr_unavailable` is an approval refused because HR could not be read. A gateway's answer carries no Rewards code.
 */
const REFUSED_BEFORE_STORING: ReadonlySet<string> = new Set(["hr_unavailable"]);

/**
 * A failure before the request was sent: the access token could not be had, so nothing reached the backend and a
 * second try is safe. It keeps the failure as its `cause` and words itself as the cause would, so it shows as the
 * ordinary failure it is. It is what {@link tokenBeforeSend} throws, so that a failure of the token step is never
 * taken for a lost answer, whatever it reads like: a token refresh that could not reach the identity provider fails
 * with the browser's own "Failed to fetch", as a lost connection to Rewards does.
 */
export class RequestNotSentError extends Error {
  constructor(cause: unknown) {
    super(describeError(cause), { cause });
    this.name = "RequestNotSentError";
  }
}

/**
 * The access token for a write, a failure to get it marked as a {@link RequestNotSentError}. A write's function
 * calls it before it sends anything, so what it throws is known to have sent nothing.
 *
 * @param getToken - The access-token function of `useAccessToken`
 */
export async function tokenBeforeSend(getToken: () => Promise<string>): Promise<string> {
  try {
    return await getToken();
  } catch (cause) {
    throw new RequestNotSentError(cause);
  }
}

/** Whether a failure of the browser's own is the abort of a request, which the page never asks for itself. */
const isAbort = (err: unknown): boolean => (err as { name?: unknown } | null)?.name === "AbortError";

/** The browser's words for a response whose body broke off, which {@link isNetworkFailure} does not know. */
const isBrokenBody = (err: unknown): boolean => err instanceof TypeError && /network error/i.test(err.message);

/**
 * Whether a write's failure leaves it unknown whether it was done: for an approval and for a payment's Retry alike.
 * Both answer at once, but the answer can still be lost after the request was sent: the connection drops or the
 * body breaks off, the request gives up or is aborted (none of these is an `HttpError`), a gateway gives up on the
 * backend (408, 502, 503 or 504; the backend's own failure is a 500), or a success arrives that cannot be read (an
 * `HttpError` with a 2xx status). The backend's own 503 `hr_unavailable` is no lost answer: it refused the approval
 * before storing anything, so it is shown as the failure it is. The write may be done, so what it changed is read again and shown as it now is,
 * not as a plain failure that invites a second try on something that may be done. A refusal (4xx) stored nothing, and
 * the backend's own 500 says it failed: both are shown as the failures they are, where a second try is safe (an
 * approval already stored is refused as already decided, and a Retry already queued is answered as before).
 *
 * Nothing else is a lost answer: a failure before the request was sent (the access token missing, a
 * {@link RequestNotSentError}, a bug in the page) sent nothing, so it is the ordinary failure, with a second try safe.
 */
export function isLostAnswer(err: unknown): boolean {
  if (err instanceof HttpError) {
    if (err.status < 300) return true;
    return GATEWAY_GAVE_UP.has(err.status) && !REFUSED_BEFORE_STORING.has(errorCodeOf(err) ?? "");
  }
  if (err instanceof RequestNotSentError) return false;
  return err instanceof RequestTimeoutError || isAbort(err) || isNetworkFailure(err) || isBrokenBody(err);
}

/**
 * What to tell an approver about an approval that did not go through: {@link APPROVAL_UNCLEAR_COPY} when it may
 * have been stored, else {@link decisionMessageFor}.
 */
export function approvalMessageFor(err: unknown): string {
  return isLostAnswer(err) ? APPROVAL_UNCLEAR_COPY : decisionMessageFor(err);
}

/** Whether the backend refused the reason itself: a 400 `reason_required` or `reason_too_long`. */
export function isReasonRefusal(err: unknown): boolean {
  if (!(err instanceof HttpError) || err.status !== 400) return false;
  const code = errorCodeOf(err);
  return code !== undefined && Object.hasOwn(REASON_COPY, code);
}

/**
 * What to tell an approver about a refused decision: the form's own words for the two reason codes, Rewards' for
 * `state_conflict`, and the server's own message for every other code (so `already_decided` names who decided);
 * with no message in the answer, `messageFor`'s wording.
 */
export function decisionMessageFor(err: unknown): string {
  const code = errorCodeOf(err);
  if (code === "state_conflict") return STATE_CONFLICT_COPY;
  if (code !== undefined && Object.hasOwn(REASON_COPY, code)) return REASON_COPY[code];
  return serverMessage(err) ?? messageFor(err);
}
