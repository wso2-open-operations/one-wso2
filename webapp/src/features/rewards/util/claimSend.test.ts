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
  earlierClaimNo,
  earlierSendMessage,
  mayHaveBeenStored,
  sendFailureOf,
  uncertainOrganizerMessage,
} from "./claimSend";

const URL = "https://rewards.example/v1/claims";
const failure = (status: number, body: unknown) =>
  new HttpError(URL, status, typeof body === "string" ? body : JSON.stringify(body));
const values = { launchDate: "1 Dec 2026", windowDays: 90 };

describe("sendFailureOf", () => {
  describe("a 400 that names a field", () => {
    it("puts it on that field, in Rewards' words, naming the launch date and the window", () => {
      const early = sendFailureOf(failure(400, { message: "no", errorCode: "date_before_launch" }), values);
      expect(early).toMatchObject({ field: "dateCompleted", retryable: false });
      expect(early.message).toBe(
        "Pick a date on or after 1 Dec 2026. That is when Rewards launched, and earlier activities do not earn coins.",
      );
      expect(sendFailureOf(failure(400, { message: "no", errorCode: "date_outside_window" }), values).message).toBe(
        "This is older than 90 days. Claims must be sent within 90 days of the activity.",
      );
    });

    it.each([
      ["invalid_link", "links"],
      ["too_many_links", "links"],
      ["organizer_not_found", "organizerEmail"],
      ["organizer_is_self", "organizerEmail"],
      ["evidence_required", "evidence"],
      ["evidence_not_usable", "evidence"],
      ["too_many_files", "evidence"],
      ["event_name_required", "eventName"],
      ["event_name_too_long", "eventName"],
      ["note_required", "note"],
      ["note_too_long", "note"],
    ])("puts %s on %s", (code, field) => {
      expect(sendFailureOf(failure(400, { message: "Server words.", errorCode: code }), values).field).toBe(field);
    });

    it("says the server's own words for a code Rewards has no wording for", () => {
      const body = { message: "note must be 500 characters or fewer", errorCode: "note_too_long" };
      expect(sendFailureOf(failure(400, body), values).message).toBe("note must be 500 characters or fewer");
    });

    it("leaves the two codes whose field is not on the form for the picked activity above the button", () => {
      for (const code of ["organizer_not_allowed", "event_name_not_allowed"]) {
        const result = sendFailureOf(failure(400, { message: "Not for this activity.", errorCode: code }), values);
        expect(result.field).toBeUndefined();
        expect(result.message).toBe("Not for this activity.");
      }
    });

    it("has no field for a plain 400 with no code: the message names the field itself", () => {
      const result = sendFailureOf(failure(400, { message: "walletAddress is required" }), values);
      expect(result).toEqual({ message: "walletAddress is required", retryable: false });
    });
  });

  it("puts event_already_claimed on the hackathon name, with the server's message naming the earlier claim", () => {
    const message = "You already claimed this hackathon in RW-0009.";
    const result = sendFailureOf(failure(409, { message, errorCode: "event_already_claimed" }), values);
    expect(result).toMatchObject({ field: "eventName", message, retryable: false });
    expect(result.refetch).toBeUndefined();
  });

  it("asks for the limits again on limit_reached, and puts the message on no field", () => {
    const result = sendFailureOf(failure(409, { message: "Limit used.", errorCode: "limit_reached" }), values);
    expect(result).toMatchObject({ code: "limit_reached", refetch: "limits", retryable: false });
    expect(result.field).toBeUndefined();
  });

  it("puts waiting_limit_reached above the button in the server's words, with nothing to ask for again", () => {
    const message = "You have 20 claims waiting for a decision. Withdraw one or wait for a decision, then send this claim.";
    const result = sendFailureOf(failure(409, { message, errorCode: "waiting_limit_reached" }), values);
    expect(result).toEqual({ message, retryable: false, code: "waiting_limit_reached" });
  });

  it.each([
    [403, "wallet_not_owned", "That wallet isn't one of yours any more. Pick another."],
    [409, "no_wallet", "You need a wallet to claim coins."],
  ])("asks for the wallets again on %s %s, and puts Rewards' words on the wallet field", (status, code, text) => {
    const result = sendFailureOf(failure(status, { message: "Server words.", errorCode: code }), values);
    expect(result).toMatchObject({ field: "walletAddress", message: text, refetch: "wallets", retryable: false });
  });

  it("says only current employees can claim for not_active_employee, with no retry", () => {
    const result = sendFailureOf(failure(403, { message: "Server words.", errorCode: "not_active_employee" }), values);
    expect(result).toMatchObject({ message: "Only current employees can claim coins.", retryable: false });
    expect(result.field).toBeUndefined();
  });

  it("asks for a lead in HR for no_lead, with no field and no retry", () => {
    const result = sendFailureOf(failure(409, { message: "Server words.", errorCode: "no_lead" }), values);
    expect(result).toMatchObject({
      message:
        "HR has no lead on your record, so no one can approve this claim. " +
        "Ask People Operations to add your lead, then send it again.",
      retryable: false,
      code: "no_lead",
    });
    expect(result.field).toBeUndefined();
    expect(result.refetch).toBeUndefined();
  });

  it("offers a retry for a 503, in Rewards' words for hr_unavailable", () => {
    const result = sendFailureOf(failure(503, { message: "Server words.", errorCode: "hr_unavailable" }), values);
    expect(result).toMatchObject({
      message: "We can't check your employee record right now. Try again in a minute.",
      retryable: true,
    });
  });

  it("offers a retry for any 5xx", () => {
    const result = sendFailureOf(failure(500, { message: "Boom." }), values);
    expect(result).toMatchObject({ message: "Boom.", retryable: true });
  });

  it("offers a retry for a lost connection, and says so in words rather than the browser's", () => {
    const result = sendFailureOf(new TypeError("Failed to fetch"), values);
    expect(result.retryable).toBe(true);
    expect(result.message).toBe(
      "We couldn't reach Rewards. Check your connection and try again. Retry sends the same claim, never a second one.",
    );
    expect(result.field).toBeUndefined();
  });

  it("offers no retry for a 4xx it has no row for, such as a retired activity", () => {
    const body = { message: "That activity is no longer available.", errorCode: "activity_inactive" };
    expect(sendFailureOf(failure(409, body), values)).toEqual({
      message: "That activity is no longer available.",
      retryable: false,
      code: "activity_inactive",
    });
  });

  it("offers Retry for a 429: the rate limit lets the same claim through a moment later", () => {
    const body = { message: "Too many requests. Please wait a moment and try again.", errorCode: "rate_limited" };
    expect(sendFailureOf(failure(429, body), values)).toEqual({
      message: "Too many requests. Wait a minute, then try again.",
      retryable: true,
      code: "rate_limited",
    });
  });

  it("never shows a raw body", () => {
    const result = sendFailureOf(failure(502, "<html>Bad gateway</html>"), values);
    expect(result.message).toBe("Something went wrong (HTTP 502).");
  });
});

describe("earlierClaimNo", () => {
  it("finds the claim number a message names", () => {
    expect(earlierClaimNo("You already claimed this hackathon in RW-0009.")).toBe("RW-0009");
    expect(earlierClaimNo("Already sent as RW-12345.")).toBe("RW-12345");
  });

  it("finds none in a message that names no claim", () => {
    expect(earlierClaimNo("You already claimed this hackathon.")).toBeUndefined();
    expect(earlierClaimNo("See RW-9 or rw-0009.")).toBeUndefined();
  });
});

describe("mayHaveBeenStored", () => {
  it("is true when no answer came, or the server failed", () => {
    expect(mayHaveBeenStored(new TypeError("Failed to fetch"))).toBe(true);
    expect(mayHaveBeenStored(new Error("We didn't get a clear answer from Rewards."))).toBe(true);
    expect(mayHaveBeenStored(failure(500, { message: "Boom." }))).toBe(true);
    expect(mayHaveBeenStored(failure(504, "<html>Gateway timeout</html>"))).toBe(true);
  });

  it("is false for a refusal, which stores nothing", () => {
    expect(mayHaveBeenStored(failure(400, { message: "no", errorCode: "invalid_link" }))).toBe(false);
    expect(mayHaveBeenStored(failure(409, { message: "no", errorCode: "limit_reached" }))).toBe(false);
    expect(mayHaveBeenStored(failure(429, { message: "Slow down.", errorCode: "rate_limited" }))).toBe(false);
  });
});

describe("earlierSendMessage", () => {
  it("names the claim the earlier send made, and how to send the form as another", () => {
    expect(earlierSendMessage("RW-0012")).toBe(
      "Your earlier send went through as RW-0012, so the changes you made since weren't sent. " +
        "To send this form as another claim, press Submit claim.",
    );
  });
});

describe("uncertainOrganizerMessage", () => {
  it("names the claim, says the organizer it went to is not known, and sends the claimant to My Claims", () => {
    expect(uncertainOrganizerMessage("RW-0012")).toBe(
      "Your claim was sent as RW-0012, but we can't tell which organizer it went to. " +
        "Check it in My Claims before you send anything else.",
    );
  });

  it("does not ask for another Submit, nor say that changes were left out", () => {
    const message = uncertainOrganizerMessage("RW-0012");
    expect(message).not.toMatch(/Submit/);
    expect(message).not.toMatch(/weren't sent/);
  });
});
