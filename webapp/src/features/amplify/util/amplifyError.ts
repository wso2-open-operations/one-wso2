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
import type { AmplifyProblem } from "../api/amplifyTypes";

/** The problem's `detail`, when the server sent one. */
export function amplifyProblemDetail(err: unknown): string | undefined {
  if (!(err instanceof HttpError) || !err.responseBody) return undefined;
  try {
    const body = JSON.parse(err.responseBody) as { detail?: unknown };
    return typeof body.detail === "string" && body.detail.trim() ? body.detail : undefined;
  } catch {
    return undefined;
  }
}

/** The stable `code` from an amplify-api problem body, or undefined for anything else. */
export function amplifyProblemCode(err: unknown): string | undefined {
  if (!(err instanceof HttpError) || !err.responseBody) return undefined;
  try {
    const body = JSON.parse(err.responseBody) as Partial<AmplifyProblem>;
    return typeof body.code === "string" ? body.code : undefined;
  } catch {
    return undefined;
  }
}

// Copy for the codes these screens can hit. Anything else falls back to a
// generic line: `detail` is for logs, not people.
const MESSAGES: Record<string, string> = {
  ROLE_NOT_PERMITTED: "You don't have access to do that.",
  CAMPAIGN_ALREADY_REGISTERED: "That post is already in Amplify.",
  NOT_WSO2_RESOURCE: "That post isn't on the Choreo Labs company page.",
  INVALID_POST_URN: "That doesn't look like a LinkedIn post link.",
  INVALID_CAMPAIGN: "Check the post details and try again.",
  INVALID_WINDOW: "The tracking end date has to be after the post date.",
  CLOSES_AT_REQUIRED: "An event post needs an end date. Set \"Track engagement until\" to the day the event ends.",
  VALIDATION_FAILED: "Check the post details and try again.",
  VERSION_CONFLICT: "Someone else changed this post. Reload and try again.",
  CAMPAIGN_ARCHIVED: "This post was archived.",
  CAMPAIGN_CLOSED: "This post isn't open for sharing anymore.",
  LINKEDIN_NOT_CONNECTED: "Link your LinkedIn account first.",
  NEEDS_RECONNECT: "Your LinkedIn link expired. Link it again to keep sharing.",
  DUPLICATE_ACTION: "You've already shared this post.",
  COMMENTARY_NOT_OWN_WORDS:
    "Add a few more words of your own. Words copied from the post don't count. Or share it without thoughts.",
  FEATURE_DISABLED: "Sharing is paused right now. Try again later.",
  OAUTH_STATE_INVALID: "That LinkedIn link expired. Start again from Celebrate.",
  MEMBER_ALREADY_LINKED: "That LinkedIn account is already linked to another employee.",
  MISSING_SCOPE: "LinkedIn didn't grant sharing permission. Try again and allow it.",
  DEPENDENCY_UNAVAILABLE: "Something went wrong, please try again.",
  EVIDENCE_ALREADY_CLAIMED: "This post has already been submitted.",
  POST_TEXT_REQUIRED: "Write your post first.",
  POST_TEXT_TOO_LONG: "Your post is longer than LinkedIn allows. Shorten it and try again.",
  POST_TEXT_TOO_SHORT: "Your post is too short. Add a few more words.",
  POST_TEXT_MISSING_REQUIRED: "Your post is missing the text every post needs. Check the hint under the box.",
  WEEKLY_LIMIT_REACHED: "You've posted this week's own posts through Amplify. Try again in a few days.",
  SELF_REVIEW: "You can't decide on your own post; another marketing team member will.",
  NOT_PENDING: "Someone has already decided on this post. Reload to see where it is now.",
  NOT_APPROVED: "Approve the post before featuring it.",
  ALREADY_AMPLIFIED: "This post is already featured.",
  REASON_REQUIRED: "Add a reason.",
  ALREADY_REVERSED: "This activity has already been reversed.",
  CANNOT_REVERSE_REVERSAL: "A reversal can't be reversed.",
  INVALID_LEDGER_REFERENCE: "That activity can't be found. Reload and try again.",
  INVALID_POINTS: "Check the points and try again.",
  RULE_VERSION_EXISTS: "Someone has just changed this value. Reload and try again.",
  INVALID_SETTING: "Check the values and try again.",
  UNKNOWN_SETTING: "That setting can't be changed here.",
  NOT_PAGE_ADMIN:
    "Your LinkedIn account isn't an administrator of the Choreo Labs page. Ask a page admin to connect it.",
  REACH_SCOPE_MISSING: "LinkedIn didn't allow Amplify to read your posts' reach. Try again and allow it.",
  NOT_REMOVABLE: "Only a LinkedIn activity can be removed. Reverse or adjust this one instead.",
  ALREADY_PAID: "These points have already become Coins. Reload to see where they are now.",
  PAID_NOT_ALLOWED: "Points become Coins only through the conversion.",
  OAUTH_REDIRECT_MISMATCH: "This LinkedIn sign-in didn't come back to Amplify's page. Start again.",
  NO_WALLET: "You don't have a WSO2 Coins wallet yet. Set one up to receive your Coins.",
  COINS_UNAVAILABLE: "The WSO2 Coins service isn't reachable right now. Your points keep counting.",
  INVALID_MONTH: "Pick a month that has ended, from October 2026 on.",
  TOO_MANY_MENTIONS: "Tag at most 5 people or pages in one post.",
  MENTION_NOT_ALLOWED: "Someone you tagged can't be tagged any more. Remove that tag and try again.",
};

/** What the page connection's failures mean on the Amplify settings, checked before the shared messages. */
export const PAGE_CONNECTION_MESSAGES: Readonly<Record<string, string>> = {
  OAUTH_STATE_INVALID: "That LinkedIn sign-in expired or was already used. Start again from Settings → Amplify settings.",
  DEPENDENCY_UNAVAILABLE: "LinkedIn couldn't be reached. Try again shortly.",
};

/** What `DEPENDENCY_UNAVAILABLE` means on Disconnect: LinkedIn didn't confirm the revoke, so the page stays connected. */
export const PAGE_DISCONNECT_UNAVAILABLE =
  "LinkedIn couldn't be reached, so the page is still connected. Try again shortly.";

/**
 * What a refused POST /own-posts means in Write a post, checked before the shared messages. A refused photo upload
 * (POST /own-posts/photos) is worded by `useWriteOwnPost` instead, from the server's photo limits and naming the photo.
 */
export const OWN_POST_MESSAGES: Readonly<Record<string, string>> = {
  DUPLICATE_ACTION: "This post is already on its way to LinkedIn.",
  INVALID_PHOTO: "A photo couldn't be attached to the post. Remove the photos, add them again and post.",
  INVALID_CATEGORY: "That topic isn't available any more. Choose what your post is about again.",
  PAYLOAD_TOO_LARGE: "Your post is too large to send. Shorten it and try again.",
};

/** What a lost answer (no response, or a 5xx) to Write a post means: the post may have been queued anyway. */
export const OWN_POST_UNSURE_MESSAGE = "It may already be on its way. Check Your posts before posting again.";

/** What a failed Reach call means, checked before the shared messages. */
export const REACH_MESSAGES: Readonly<Record<string, string>> = {
  OAUTH_STATE_INVALID: "That LinkedIn sign-in expired or was already used. Allow reach again from My points & Coins.",
  DEPENDENCY_UNAVAILABLE: "LinkedIn couldn't be reached. Try again shortly.",
};

/** What the removal's failures mean on Points & corrections, checked before the shared messages. */
export const REMOVAL_MESSAGES: Readonly<Record<string, string>> = {
  SELF_REVIEW: "You can't remove your own activity.",
  ALREADY_REVERSED: "This activity has already been reversed or removed. Reload to see where it is now.",
  REASON_REQUIRED: "Pick a reason, and add a note when it's Other.",
};

/** What `SELF_REVIEW` means on Points & corrections, where the refused change is to the caller's own points. */
export const SELF_CORRECTION_MESSAGE = "You can't correct your own points.";

/** What `VERSION_CONFLICT` means on the Amplify settings' settings, which show the latest values once it happens. */
export const SETTINGS_CONFLICT_MESSAGE =
  "Someone else changed these settings just now. The latest values are shown; check them and save again.";

/**
 * A sentence a person can act on, for a failed Amplify call.
 *
 * @param overrides - copy for codes whose meaning depends on the screen (`SELF_REVIEW` on Points & corrections),
 *   checked before the shared messages
 */
export function describeAmplifyError(err: unknown, overrides?: Readonly<Record<string, string>>): string {
  const code = amplifyProblemCode(err);
  if (code && overrides?.[code]) return overrides[code];
  // The server names who can't be tagged; that says more than the shared sentence.
  if (code === "MENTION_NOT_ALLOWED") return amplifyProblemDetail(err) ?? MESSAGES[code];
  if (code && MESSAGES[code]) return MESSAGES[code];
  return "Something went wrong, please try again.";
}

/** React Query retry: never retry a 4xx (a final answer), retry other failures once. */
export function amplifyRetry(failureCount: number, err: unknown): boolean {
  if (err instanceof HttpError && err.status >= 400 && err.status < 500) return false;
  return failureCount < 1;
}
