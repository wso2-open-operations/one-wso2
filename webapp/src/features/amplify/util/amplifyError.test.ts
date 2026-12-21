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

import { describe, expect, it } from "vitest";
import { HttpError } from "@api/http";
import {
  OWN_POST_MESSAGES,
  PAGE_CONNECTION_MESSAGES,
  describeAmplifyError,
  SELF_CORRECTION_MESSAGE,
} from "./amplifyError";

const problem = (status: number, code: string) =>
  new HttpError("https://api.test/amplify/campaigns/c-1/shares", status, JSON.stringify({ status, code }));

describe("describeAmplifyError", () => {
  it("asks for words of their own when the thoughts only repeat the post", () => {
    expect(describeAmplifyError(problem(422, "COMMENTARY_NOT_OWN_WORDS"))).toBe(
      "Add a few more words of your own. Words copied from the post don't count. Or share it without thoughts.",
    );
  });

  it("explains a missing WSO2 Coins wallet and an unreachable Coins service", () => {
    expect(describeAmplifyError(problem(404, "NO_WALLET"))).toBe(
      "You don't have a WSO2 Coins wallet yet. Set one up to receive your Coins.",
    );
    expect(describeAmplifyError(problem(503, "COINS_UNAVAILABLE"))).toBe(
      "The WSO2 Coins service isn't reachable right now. Your points keep counting.",
    );
  });

  it("falls back to a generic line for a code it has no copy for", () => {
    expect(describeAmplifyError(problem(422, "SOMETHING_NEW"))).toBe("Something went wrong, please try again.");
    expect(describeAmplifyError(new Error("network"))).toBe("Something went wrong, please try again.");
  });
});

describe("own posts and corrections", () => {
  it("says a claim was already submitted (a PO approval can still answer it)", () => {
    expect(describeAmplifyError(problem(409, "EVIDENCE_ALREADY_CLAIMED"))).toBe("This post has already been submitted.");
  });

  it.each([
    ["POST_TEXT_REQUIRED", 422, "Write your post first."],
    ["POST_TEXT_TOO_LONG", 422, "Your post is longer than LinkedIn allows. Shorten it and try again."],
    ["POST_TEXT_TOO_SHORT", 422, "Your post is too short. Add a few more words."],
    ["POST_TEXT_MISSING_REQUIRED", 422, "Your post is missing the text every post needs. Check the hint under the box."],
    ["WEEKLY_LIMIT_REACHED", 429, "You've posted this week's own posts through Amplify. Try again in a few days."],
  ])("explains a refused own post: %s", (code, status, message) => {
    expect(describeAmplifyError(problem(status, code), OWN_POST_MESSAGES)).toBe(message);
  });

  it("says an own post sent twice is already on its way, and keeps the campaign share's meaning elsewhere", () => {
    expect(describeAmplifyError(problem(409, "DUPLICATE_ACTION"), OWN_POST_MESSAGES)).toBe(
      "This post is already on its way to LinkedIn.",
    );
    expect(describeAmplifyError(problem(409, "DUPLICATE_ACTION"))).toBe("You've already shared this post.");
  });

  it("no longer has copy for the retired paste-link checks", () => {
    for (const code of ["DAILY_LIMIT_REACHED", "CERTIFICATION_REQUIRED", "INVALID_EVIDENCE_URL", "EVIDENCE_URL_NOT_HTTPS"]) {
      expect(describeAmplifyError(problem(422, code))).toBe("Something went wrong, please try again.");
    }
  });

  it("tells a reviewer they can't decide on their own post", () => {
    expect(describeAmplifyError(problem(403, "SELF_REVIEW"))).toBe(
      "You can't decide on your own post; another marketing team member will.",
    );
  });

  it("lets a screen give a code its own meaning", () => {
    const err = problem(403, "SELF_REVIEW");
    expect(describeAmplifyError(err, { SELF_REVIEW: SELF_CORRECTION_MESSAGE })).toBe("You can't correct your own points.");
    // An override for another code leaves the shared message alone.
    expect(describeAmplifyError(problem(409, "ALREADY_REVERSED"), { SELF_REVIEW: SELF_CORRECTION_MESSAGE })).toBe(
      "This activity has already been reversed.",
    );
  });
});

describe("LinkedIn page connection", () => {
  it("tells an admin who isn't a page administrator to ask one", () => {
    expect(describeAmplifyError(problem(403, "NOT_PAGE_ADMIN"))).toBe(
      "Your LinkedIn account isn't an administrator of the Choreo Labs page. Ask a page admin to connect it.",
    );
  });

  it("sends an expired page sign-in back to Settings, and says when LinkedIn is down", () => {
    expect(describeAmplifyError(problem(409, "OAUTH_STATE_INVALID"), PAGE_CONNECTION_MESSAGES)).toBe(
      "That LinkedIn sign-in expired or was already used. Start again from Settings → Amplify settings.",
    );
    expect(describeAmplifyError(problem(503, "DEPENDENCY_UNAVAILABLE"), PAGE_CONNECTION_MESSAGES)).toBe(
      "LinkedIn couldn't be reached. Try again shortly.",
    );
    expect(describeAmplifyError(problem(422, "OAUTH_REDIRECT_MISMATCH"))).toBe(
      "This LinkedIn sign-in didn't come back to Amplify's page. Start again.",
    );
  });
});

describe("tags in a post", () => {
  const refused = (code: string, detail?: string) =>
    new HttpError("https://api.test/amplify/own-posts", 422, JSON.stringify({ status: 422, code, detail }));

  it("names who can't be tagged, as the server says", () => {
    expect(describeAmplifyError(refused("MENTION_NOT_ALLOWED", "Sam Silva can't be tagged. Only colleagues who allow tagging can be tagged."))).toBe(
      "Sam Silva can't be tagged. Only colleagues who allow tagging can be tagged.",
    );
    expect(describeAmplifyError(refused("MENTION_NOT_ALLOWED"))).toBe(
      "Someone you tagged can't be tagged any more. Remove that tag and try again.",
    );
    expect(describeAmplifyError(refused("TOO_MANY_MENTIONS"))).toBe("Tag at most 5 people or pages in one post.");
  });
});
