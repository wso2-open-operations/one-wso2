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
import { errorCodeOf, isOutsideWso2, messageFor, messageForCode, rewardsRetry } from "./rewardsError";

const failure = (status: number, body: unknown) =>
  new HttpError("https://rewards.example/x", status, typeof body === "string" ? body : JSON.stringify(body));

const coded = (errorCode: string, message = "server words") => failure(400, { message, errorCode });

const VALUES = { launchDate: "1 Dec 2026", windowDays: 90, year: 2026, used: 2, max: 2 };

describe("errorCodeOf", () => {
  it("reads the backend's errorCode", () => {
    expect(errorCodeOf(coded("limit_reached"))).toBe("limit_reached");
  });

  it("is undefined for a body with no code, a non-JSON body, or a non-HTTP error", () => {
    expect(errorCodeOf(failure(500, { message: "m" }))).toBeUndefined();
    expect(errorCodeOf(failure(502, "<html>gateway</html>"))).toBeUndefined();
    expect(errorCodeOf(new Error("Failed to fetch"))).toBeUndefined();
  });
});

describe("messageFor: the wording of each error code", () => {
  const fixed: ReadonlyArray<readonly [string, string]> = [
    ["date_in_future", "The date cannot be in the future."],
    ["evidence_required", "Add at least one file or link."],
    ["invalid_link", "Use a full link that starts with https://."],
    ["no_wallet", "You need a wallet to claim coins."],
    [
      "no_lead",
      "HR has no lead on your record, so no one can approve this claim. " +
        "Ask People Operations to add your lead, then send it again.",
    ],
    ["wallet_not_owned", "That wallet isn't one of yours any more. Pick another."],
    [
      "organizer_is_self",
      "You can't be the organizer of your own claim. Leave it blank if you organized it.",
    ],
    ["event_name_required", "Enter the hackathon's name."],
    ["event_name_too_long", "Keep the name to 120 characters or fewer."],
    [
      "organizer_not_found",
      "We couldn't find that person. Leave it blank and People Operations will review it.",
    ],
    ["unsupported_file", "Use a PDF, JPG or PNG."],
    [
      "upload_limit",
      "Too many of your files are waiting to be sent, perhaps from a claim you didn't finish. " +
        "Files that aren't sent are cleared within a day. Until then, add a link instead.",
    ],
    ["not_active_employee", "Only current employees can claim coins."],
    ["hr_unavailable", "We can't check your employee record right now. Try again in a minute."],
    ["evidence_not_configured", "File uploads aren't working right now. You can add a link instead."],
    ["evidence_unavailable", "File uploads aren't working right now. You can add a link instead."],
    ["state_conflict", "This claim is no longer waiting, so it can't be withdrawn."],
    // coins_unavailable and rate_limited use the same retry-in-a-minute wording as hr_unavailable.
    ["coins_unavailable", "We can't check your wallets right now. Try again in a minute."],
    ["rate_limited", "Too many requests. Wait a minute, then try again."],
  ];

  it.each(fixed)("%s", (code, copy) => {
    expect(messageFor(coded(code, "words the server chose"))).toBe(copy);
  });

  it("date_before_launch names the launch date", () => {
    expect(messageFor(coded("date_before_launch"), VALUES)).toBe(
      "Pick a date on or after 1 Dec 2026. That is when Rewards launched, and earlier activities do not earn coins.",
    );
  });

  it("date_outside_window names the window, twice", () => {
    expect(messageFor(coded("date_outside_window"), VALUES)).toBe(
      "This is older than 90 days. Claims must be sent within 90 days of the activity.",
    );
  });

  it("limit_reached names the year and the slots used", () => {
    expect(messageFor(coded("limit_reached"), VALUES)).toBe(
      "You have already claimed this for 2026 (2 of 2). If a claim is rejected or withdrawn, you can claim again.",
    );
  });

  it("event_already_claimed is the server's message, which names the earlier claim", () => {
    expect(
      messageFor(coded("event_already_claimed", "You already claimed this hackathon in RW-0009.")),
    ).toBe("You already claimed this hackathon in RW-0009.");
  });

  it("waiting_limit_reached is the server's message, which names the backend's cap", () => {
    const words = "You have 20 claims waiting for a decision. Withdraw one or wait for a decision, then send this claim.";
    expect(messageFor(coded("waiting_limit_reached", words))).toBe(words);
  });
});

describe("messageFor: a templated code without its values", () => {
  it("falls back to the server's message rather than showing an empty slot", () => {
    expect(messageFor(coded("date_before_launch", "Date is before launch."))).toBe("Date is before launch.");
    expect(messageFor(coded("date_outside_window", "Too old."), { launchDate: "1 Dec 2026" })).toBe("Too old.");
    expect(messageFor(coded("limit_reached", "Limit used."), { year: 2026 })).toBe("Limit used.");
  });

  it("accepts a used count of zero", () => {
    expect(messageFor(coded("limit_reached"), { year: 2026, used: 0, max: 1 })).toBe(
      "You have already claimed this for 2026 (0 of 1). If a claim is rejected or withdrawn, you can claim again.",
    );
  });
});

describe("messageFor: a code that is not in the table", () => {
  it("falls back to the server's own message", () => {
    expect(messageFor(coded("activity_inactive", "That activity was retired."))).toBe("That activity was retired.");
    expect(messageFor(failure(400, { message: "year must be a whole number." }))).toBe("year must be a whole number.");
  });

  it("never shows a raw body", () => {
    expect(messageFor(failure(502, "<html>stack trace</html>"))).toBe("Something went wrong (HTTP 502).");
  });

  it("does not resolve an inherited property name as a code", () => {
    expect(messageFor(coded("toString", "server words"))).toBe("server words");
    expect(messageFor(coded("constructor", "server words"))).toBe("server words");
  });
});

describe("messageForCode", () => {
  it("is the same wording messageFor gives a failure with that code", () => {
    expect(messageForCode("evidence_required")).toBe("Add at least one file or link.");
    expect(messageForCode("date_before_launch", VALUES)).toBe(messageFor(coded("date_before_launch"), VALUES));
    expect(messageForCode("limit_reached", VALUES)).toBe(messageFor(coded("limit_reached"), VALUES));
  });

  it("is undefined for a code with no wording, or while a number it names is missing", () => {
    expect(messageForCode("event_already_claimed")).toBeUndefined();
    expect(messageForCode("toString")).toBeUndefined();
    expect(messageForCode("date_outside_window")).toBeUndefined();
  });
});

describe("isOutsideWso2", () => {
  it("is true only for the 403 not_wso2 answer", () => {
    expect(isOutsideWso2(failure(403, { message: "m", errorCode: "not_wso2" }))).toBe(true);
    expect(isOutsideWso2(failure(403, { message: "Forbidden" }))).toBe(false);
    expect(isOutsideWso2(failure(503, { message: "m", errorCode: "not_wso2" }))).toBe(false);
    expect(isOutsideWso2(new Error("Failed to fetch"))).toBe(false);
  });
});

describe("rewardsRetry", () => {
  it("never retries a 4xx, and retries a 5xx once", () => {
    expect(rewardsRetry(0, failure(404, {}))).toBe(false);
    expect(rewardsRetry(0, failure(503, {}))).toBe(true);
    expect(rewardsRetry(1, failure(503, {}))).toBe(false);
  });
});
