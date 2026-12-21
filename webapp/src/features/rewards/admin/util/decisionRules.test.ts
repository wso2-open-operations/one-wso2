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
import { HttpError, RequestTimeoutError } from "@api/http";
import {
  APPROVAL_UNCLEAR_COPY,
  MAX_REASON,
  REASON_REQUIRED_COPY,
  REASON_TOO_LONG_COPY,
  RequestNotSentError,
  checkReason,
  approvalMessageFor,
  decisionMessageFor,
  isReasonRefusal,
  isStaleDecision,
  isLostAnswer,
  reasonLength,
  tokenBeforeSend,
} from "./decisionRules";

const URL = "https://rewards.example/v1/approvals/claims/RW-0012/rejection";
const failure = (status: number, body: unknown) =>
  new HttpError(URL, status, typeof body === "string" ? body : JSON.stringify(body));
const coded = (status: number, errorCode: string, message = "words the server chose") =>
  failure(status, { message, errorCode });

describe("the reason's limits", () => {
  it("are 500 characters, with the copy the form and the backend both say", () => {
    expect(MAX_REASON).toBe(500);
    expect(REASON_REQUIRED_COPY).toBe("Enter a reason. The employee sees it.");
    expect(REASON_TOO_LONG_COPY).toBe("Keep the reason to 500 characters or fewer.");
  });
});

describe("reasonLength", () => {
  it("counts the trimmed text", () => {
    expect(reasonLength("Not job-related")).toBe(15);
    expect(reasonLength("  Not job-related \n")).toBe(15);
    expect(reasonLength("   ")).toBe(0);
    expect(reasonLength("")).toBe(0);
  });

  it("counts characters, not UTF-16 units", () => {
    expect("😀".length).toBe(2);
    expect(reasonLength("😀")).toBe(1);
    expect(reasonLength("ශ".repeat(500))).toBe(500);
  });
});

describe("checkReason", () => {
  it("passes a reason, whatever is around it", () => {
    expect(checkReason("  Not job-related \n")).toBeUndefined();
  });

  it("asks for a reason when there is none, or only blanks", () => {
    expect(checkReason("")).toBe(REASON_REQUIRED_COPY);
    expect(checkReason("   ")).toBe(REASON_REQUIRED_COPY);
    expect(checkReason(" \n\t ")).toBe(REASON_REQUIRED_COPY);
  });

  it("passes 500 characters and refuses 501", () => {
    expect(checkReason("ශ".repeat(500))).toBeUndefined();
    expect(checkReason("ශ".repeat(501))).toBe(REASON_TOO_LONG_COPY);
  });

  it("counts characters, not UTF-16 units, as the backend does", () => {
    // 500 emoji are 1,000 UTF-16 units, and one reason of 500 characters.
    expect("😀".repeat(500).length).toBe(1000);
    expect(checkReason("😀".repeat(500))).toBeUndefined();
    expect(checkReason("😀".repeat(501))).toBe(REASON_TOO_LONG_COPY);
  });

  it("does not count the blanks around a reason", () => {
    expect(checkReason(`  ${"a".repeat(500)}  `)).toBeUndefined();
  });
});

describe("isStaleDecision", () => {
  it.each(["already_decided", "claim_withdrawn", "state_conflict", "claimant_left"])("is true for a 409 %s", (code) => {
    expect(isStaleDecision(coded(409, code))).toBe(true);
  });

  it("is true for a 404: the claim is no longer the reader's", () => {
    expect(isStaleDecision(failure(404, { message: "The requested resource was not found!" }))).toBe(true);
  });

  it("is false for a 409 with another code, or none", () => {
    expect(isStaleDecision(coded(409, "limit_reached"))).toBe(false);
    expect(isStaleDecision(coded(409, "claimant_not_found"))).toBe(false);
    expect(isStaleDecision(failure(409, {}))).toBe(false);
  });

  it("is false for a 400, a 403, a 5xx and anything that is not an HTTP failure", () => {
    expect(isStaleDecision(coded(400, "reason_required"))).toBe(false);
    expect(isStaleDecision(coded(403, "own_claim"))).toBe(false);
    expect(isStaleDecision(failure(503, {}))).toBe(false);
    expect(isStaleDecision(coded(503, "hr_unavailable"))).toBe(false);
    expect(isStaleDecision(new TypeError("Failed to fetch"))).toBe(false);
    expect(isStaleDecision(undefined)).toBe(false);
  });
});

describe("isReasonRefusal", () => {
  it("is true for a 400 reason_required or reason_too_long", () => {
    expect(isReasonRefusal(coded(400, "reason_required"))).toBe(true);
    expect(isReasonRefusal(coded(400, "reason_too_long"))).toBe(true);
  });

  it("is false for any other failure", () => {
    expect(isReasonRefusal(coded(400, "bad_request"))).toBe(false);
    expect(isReasonRefusal(failure(400, { message: "version is required and must be 1 or more." }))).toBe(false);
    expect(isReasonRefusal(coded(409, "already_decided"))).toBe(false);
    expect(isReasonRefusal(new Error("reason_required"))).toBe(false);
  });
});

describe("decisionMessageFor", () => {
  it("shows who decided first for already_decided, in the server's words", () => {
    const err = coded(409, "already_decided", "This claim was already approved by Nimal Perera.");
    expect(decisionMessageFor(err)).toBe("This claim was already approved by Nimal Perera.");
  });

  it("shows the server's words for claim_withdrawn", () => {
    expect(decisionMessageFor(coded(409, "claim_withdrawn", "The employee withdrew this claim."))).toBe(
      "The employee withdrew this claim.",
    );
  });

  it.each([
    ["claimant_left", 409, "This employee has left WSO2, so the claim was rejected and no coins will be paid."],
    ["claimant_not_found", 409, "HR has no record of this employee, so the claim can't be approved now. It is still waiting; check with People Operations."],
    ["hr_unavailable", 503, "The employee's HR record can't be read right now, so the claim can't be approved. Please try again later."],
  ])("shows the server's words for %s, not the employee-facing wording", (code, status, message) => {
    expect(decisionMessageFor(coded(status, code, message))).toBe(message);
  });

  it("shows the server's words for own_claim", () => {
    expect(decisionMessageFor(coded(403, "own_claim", "You can't decide your own claim."))).toBe(
      "You can't decide your own claim.",
    );
  });

  it("words state_conflict for an approver, not as M1's words about a claim that can't be withdrawn", () => {
    expect(decisionMessageFor(coded(409, "state_conflict"))).toBe(
      "This claim changed since you opened it. Reload it and try again.",
    );
    expect(decisionMessageFor(coded(409, "state_conflict"))).not.toMatch(/withdrawn|already been decided/);
  });

  it("gives the form's own copy for the two reason codes, whatever the server said", () => {
    expect(decisionMessageFor(coded(400, "reason_required", "Add a reason for rejecting this claim."))).toBe(
      REASON_REQUIRED_COPY,
    );
    expect(decisionMessageFor(coded(400, "reason_too_long"))).toBe(REASON_TOO_LONG_COPY);
  });

  it("shows the server's words for a code M1 words differently", () => {
    expect(decisionMessageFor(coded(429, "rate_limited", "Slow down for a minute."))).toBe("Slow down for a minute.");
  });

  it("shows the server's message for a failure with no code", () => {
    expect(decisionMessageFor(failure(503, { message: "Rewards is busy." }))).toBe("Rewards is busy.");
    expect(decisionMessageFor(failure(404, { message: "The requested resource was not found!" }))).toBe(
      "The requested resource was not found!",
    );
  });

  it("falls back to messageFor: M1's wording for a code with no message, a status line for a body with neither", () => {
    expect(decisionMessageFor(failure(429, { errorCode: "rate_limited" }))).toBe(
      "Too many requests. Wait a minute, then try again.",
    );
    expect(decisionMessageFor(failure(500, {}))).toBe("Something went wrong (HTTP 500).");
    expect(decisionMessageFor(failure(502, "<html>gateway</html>"))).toBe("Something went wrong (HTTP 502).");
    expect(decisionMessageFor(new TypeError("Failed to fetch"))).toBe("Failed to fetch");
  });
});

describe("isLostAnswer", () => {
  it.each([
    ["a lost connection", new TypeError("Failed to fetch")],
    ["a lost connection in Firefox's words", new TypeError("NetworkError when attempting to fetch resource.")],
    ["a lost connection in Safari's words", new TypeError("Load failed")],
    ["a body that did not arrive in full", new TypeError("network error")],
    ["a request that gave up", new RequestTimeoutError(URL, 45_000)],
    ["a request the browser aborted", new DOMException("The operation was aborted.", "AbortError")],
    ["a gateway timeout", failure(504, "<html>Gateway Timeout</html>")],
    ["a bad gateway", failure(502, "")],
    ["a connection reset at the gateway", failure(503, "upstream connect error or disconnect/reset before headers")],
    ["a request timeout", failure(408, "")],
    ["a success that cannot be read", failure(200, "not json")],
  ])("is true for %s: the write may be done", (_name, err) => {
    expect(isLostAnswer(err)).toBe(true);
  });

  it.each([
    ["a 400", failure(400, "")],
    ["a refusal of an own claim", coded(403, "own_claim")],
    ["a claim decided first", coded(409, "already_decided")],
    ["a claim rejected because the employee has left", coded(409, "claimant_left")],
    ["an employee HR has no record of", coded(409, "claimant_not_found")],
    ["the backend's own refusal while HR is down", coded(503, "hr_unavailable")],
    ["a claim that is gone", failure(404, { message: "The requested resource was not found!" })],
    ["a rate limit", coded(429, "rate_limited")],
    ["the backend's own failure", failure(500, { message: "Something went wrong." })],
  ])("is false for %s: nothing was stored, or the answer says what is", (_name, err) => {
    expect(isLostAnswer(err)).toBe(false);
  });

  it.each([
    ["a missing access token", new Error("No access_token available from Asgardeo")],
    ["an error that is no Error at all, as Asgardeo throws", { name: "AsgardeoAuthException" }],
    ["a bug in the page, whatever it throws", new TypeError("Cannot read properties of undefined (reading 'version')")],
    ["a token failure that reads like a lost connection", new RequestNotSentError(new TypeError("Failed to fetch"))],
    ["a token failure that is no Error", new RequestNotSentError({ name: "AsgardeoAuthException" })],
  ])("is false for %s: nothing was sent, so nothing can be done", (_name, err) => {
    expect(isLostAnswer(err)).toBe(false);
  });
});

describe("tokenBeforeSend", () => {
  it("gives the token the access-token function gives", async () => {
    await expect(tokenBeforeSend(async () => "access-token")).resolves.toBe("access-token");
  });

  it("marks any failure to get it as one before the request was sent, keeping the cause and its words", async () => {
    const cause = new Error("No access_token available from Asgardeo");
    const err = await tokenBeforeSend(async () => Promise.reject(cause)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(RequestNotSentError);
    expect((err as RequestNotSentError).cause).toBe(cause);
    expect((err as RequestNotSentError).message).toBe("No access_token available from Asgardeo");
  });

  it("words a cause that is no Error by its name, as an error message does, never as [object Object]", async () => {
    const err = await tokenBeforeSend(async () => Promise.reject({ name: "AsgardeoAuthException" })).catch(
      (e: unknown) => e,
    );
    expect((err as RequestNotSentError).message).toBe("AsgardeoAuthException");
  });
});

describe("approvalMessageFor", () => {
  it("says it could not tell for an approval that may have been stored, never the browser's words", () => {
    expect(APPROVAL_UNCLEAR_COPY).toBe(
      "We couldn't tell whether your approval went through. The claim is shown as it stands now.",
    );
    expect(approvalMessageFor(new TypeError("Failed to fetch"))).toBe(APPROVAL_UNCLEAR_COPY);
    expect(approvalMessageFor(failure(504, "<html>Gateway Timeout</html>"))).toBe(APPROVAL_UNCLEAR_COPY);
  });

  it("shows the ordinary failure for one before anything was sent, as a failure that a second try can fix", () => {
    expect(approvalMessageFor(new Error("No access_token available from Asgardeo"))).toBe(
      "No access_token available from Asgardeo",
    );
    expect(approvalMessageFor(new RequestNotSentError(new TypeError("Failed to fetch")))).toBe("Failed to fetch");
  });

  it("gives a decision's own words for any other failure", () => {
    expect(approvalMessageFor(coded(409, "already_decided", "This claim was already rejected by Nimal Perera."))).toBe(
      "This claim was already rejected by Nimal Perera.",
    );
    expect(approvalMessageFor(coded(409, "state_conflict"))).toBe(decisionMessageFor(coded(409, "state_conflict")));
    expect(approvalMessageFor(failure(500, {}))).toBe("Something went wrong (HTTP 500).");
  });
});
