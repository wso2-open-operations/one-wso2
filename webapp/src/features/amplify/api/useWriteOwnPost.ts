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

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { HttpError, authedPost, authedPostBlob } from "@api/http";
import { useAccessToken } from "@hooks/useAccessToken";
import { useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { amplifyServiceUrls } from "@config/apiConfig";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { clearOwnPostDraftIfSent } from "../util/ownPostDraft";
import {
  OWN_POST_MESSAGES,
  OWN_POST_UNSURE_MESSAGE,
  amplifyProblemCode,
  describeAmplifyError,
} from "../util/amplifyError";
import { PHOTO_MAX_BYTES, PHOTO_TYPES, photoRuleText, type PhotoLimits } from "../util/ownPosts";
import type { OwnPost } from "./amplifyTypes";
import { MY_OWN_POSTS, amplifyKey } from "./useAmplifyData";

/** The toast once the post is on its way to LinkedIn. */
export const OWN_POST_QUEUED_MESSAGE = "Your post is on its way to LinkedIn. Your points come once it's posted.";

/** POST /own-posts body. */
export interface OwnPostRequest {
  text: string;
  /**
   * One id per draft, kept across retries until a post succeeds: amplify-api replays the first answer for the same
   * id, so a retry after a lost answer never posts twice.
   */
  requestId: string;
  /** What the post is about: a category code from GET /categories (the PO team's campaign categories). */
  categoryCode?: string;
  /**
   * The photos in the order shown, each uploaded to LinkedIn first (POST /own-posts/photos, one call per photo), then
   * sent with the post by their ids.
   */
  photos?: { file: File; altText?: string }[];
  /** amplify-api's photo limits, so a refused upload names them as they are now (defaults when absent). */
  photoRules?: Pick<PhotoLimits, "types" | "maxBytes">;
}

/** POST /own-posts/photos answer. */
interface PhotoUploaded {
  linkedinImageUrn: string;
}

// Refusals after which the caller's own posts are read again: the answer may have been lost after the post was
// queued (network, 5xx), or the cached weekly count is out of date (WEEKLY_LIMIT_REACHED, DUPLICATE_ACTION).
/** The photo limits when the request doesn't carry amplify-api's own. */
const DEFAULT_PHOTO_RULES: Pick<PhotoLimits, "types" | "maxBytes"> = { types: PHOTO_TYPES, maxBytes: PHOTO_MAX_BYTES };

const REFRESH_CODES: ReadonlySet<string> = new Set(["WEEKLY_LIMIT_REACHED", "DUPLICATE_ACTION"]);

/** The photo upload failed, so the post was never sent: whatever went wrong, nothing is on its way. */
export class PhotoUploadError extends Error {
  /** What the upload failed with. */
  readonly failure: unknown;
  /** Which photo failed, from 1, in the order shown. */
  readonly index: number;
  /** How many photos the post had. */
  readonly total: number;

  constructor(failure: unknown, index = 1, total = 1) {
    super("The photo upload failed");
    this.name = "PhotoUploadError";
    this.failure = failure;
    this.index = index;
    this.total = total;
  }
}

/** When photo uploads are refused for being too many in a short time (429). */
export const PHOTO_UPLOAD_RATE_LIMITED_MESSAGE = "You've added a lot of photos recently. Try again later.";

/** When the photo upload fails without a refusal Amplify explains (no answer, a 5xx): the post wasn't sent. */
export const PHOTO_UPLOAD_FAILED_MESSAGE = "Your photo couldn't be uploaded, so the post wasn't sent. Try again.";

/** True when the post may have gone through though the call failed: no answer, or a 5xx, from POST /own-posts. */
export function outcomeUnknown(err: unknown): boolean {
  if (err instanceof PhotoUploadError) return false;
  return !(err instanceof HttpError) || err.status >= 500;
}

/**
 * Why a photo upload was refused, naming the photo when the post has several and the limits as amplify-api has them.
 *
 * @param err - the failed upload
 * @param rules - amplify-api's photo limits (types and size)
 */
export function photoUploadMessage(err: PhotoUploadError, rules: Pick<PhotoLimits, "types" | "maxBytes">): string {
  const failure = err.failure;
  if (!(failure instanceof HttpError) || failure.status >= 500) return PHOTO_UPLOAD_FAILED_MESSAGE;
  const which = err.total > 1 ? `Photo ${err.index}` : "That photo";
  const code = amplifyProblemCode(failure);
  if (failure.status === 429 || code === "RATE_LIMITED" || code === "PHOTO_UPLOAD_LIMIT_REACHED") {
    return PHOTO_UPLOAD_RATE_LIMITED_MESSAGE;
  }
  if (failure.status === 413 || code === "PAYLOAD_TOO_LARGE") {
    return `${which} is too large. Use ${photoRuleText(rules)}.`;
  }
  if (code === "INVALID_PHOTO") {
    return `${which} couldn't be added. Use ${photoRuleText(rules)}, or post without photos (photos may be off right now).`;
  }
  return describeAmplifyError(failure, OWN_POST_MESSAGES);
}

/** What the employee is told when posting failed. */
function failureMessage(err: unknown, rules: Pick<PhotoLimits, "types" | "maxBytes">): string {
  if (err instanceof PhotoUploadError) return photoUploadMessage(err, rules);
  return outcomeUnknown(err) ? OWN_POST_UNSURE_MESSAGE : describeAmplifyError(err, OWN_POST_MESSAGES);
}

/**
 * POST /own-posts: the caller's own post, which Amplify publishes on LinkedIn as them; its points come once it is
 * published, with no review. The toasts and the refetch of the caller's own posts are the hook's, so they run even
 * when the dialog has gone by the time the answer comes.
 */
export function useWriteOwnPost() {
  const getAccessToken = useAccessToken();
  const qc = useQueryClient();
  const { state } = useAsgardeoSub();
  const sub = state.status === "ready" ? state.sub : undefined;
  const { showError, showSuccess } = useNotifications();
  const refresh = () => qc.invalidateQueries({ queryKey: amplifyKey(MY_OWN_POSTS, sub), refetchType: "all" });
  return useMutation<OwnPost | null, Error, OwnPostRequest>({
    mutationFn: async ({ text, requestId, categoryCode, photos = [] }) => {
      const token = await getAccessToken();
      // Each photo goes to LinkedIn now, one at a time in order; only the ids travel with the post. A retry uploads them
      // again, which only leaves unused images at LinkedIn.
      const sent: { linkedinImageUrn: string; altText?: string }[] = [];
      for (const [i, photo] of photos.entries()) {
        let uploaded: PhotoUploaded | null;
        try {
          uploaded = await authedPostBlob<PhotoUploaded>(amplifyServiceUrls.ownPostPhotos, token, photo.file, photo.file.type);
        } catch (err) {
          throw new PhotoUploadError(err, i + 1, photos.length);
        }
        if (!uploaded?.linkedinImageUrn) {
          throw new PhotoUploadError(new Error("LinkedIn didn't return the photo"), i + 1, photos.length);
        }
        const alt = photo.altText?.trim();
        sent.push({ linkedinImageUrn: uploaded.linkedinImageUrn, ...(alt ? { altText: alt } : {}) });
      }
      return authedPost<OwnPost>(amplifyServiceUrls.ownPosts, token, {
        text,
        requestId,
        ...(categoryCode ? { categoryCode } : {}),
        ...(sent.length ? { photos: sent } : {}),
      });
    },
    onSuccess: async (_post, { text }) => {
      // Here, not in the dialog: it runs even when the dialog has closed before LinkedIn answered.
      clearOwnPostDraftIfSent(text);
      showSuccess(OWN_POST_QUEUED_MESSAGE);
      await refresh();
    },
    onError: async (err, request) => {
      showError(failureMessage(err, request.photoRules ?? DEFAULT_PHOTO_RULES));
      if (outcomeUnknown(err) || REFRESH_CODES.has(amplifyProblemCode(err) ?? "")) await refresh();
    },
  });
}
