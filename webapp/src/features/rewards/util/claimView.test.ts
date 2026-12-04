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
import { claimSummary } from "../testing/fixtures";
import type { RewardsClaimApprover } from "../api/rewardsTypes";
import {
  approverLabel,
  claimsViewCodec,
  FROM_LIST_STATE,
  isClaimNumber,
  openedFromList,
  sentApproverFrom,
  sentState,
  STATUS_FILTERS,
  statusLabel,
  waitingFor,
  whereItStands,
} from "./claimView";

/** A moment at noon on the viewer's own calendar date, so a test reads the same in every timezone. */
const noon = (year: number, month: number, day: number): string => new Date(year, month - 1, day, 12).toISOString();

describe("waitingFor", () => {
  it.each<[string, RewardsClaimApprover, string]>([
    ["the lead", { kind: "LEAD", name: "Nimal Perera", house: null }, "your lead, Nimal Perera"],
    ["a lead without a name", { kind: "LEAD", name: null, house: null }, "your lead"],
    ["People Operations", { kind: "PEOPLE_OPS", name: null, house: null }, "People Operations"],
    [
      "a House",
      { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" },
      "the Phoenix organizer or People Operations",
    ],
    [
      "a House without a name",
      { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: null },
      "your House organizer or People Operations",
    ],
    ["the organizer", { kind: "ORGANIZER", name: "Amaya Silva", house: null }, "the organizer, Amaya Silva"],
    ["an organizer without a name", { kind: "ORGANIZER", name: null, house: null }, "the organizer"],
  ])("names who decides: %s", (_what, approver, expected) => {
    expect(waitingFor(approver)).toBe(expected);
  });

  it("is what Where it stands says after 'Waiting for', so the two cannot word an approver differently", () => {
    const approvers: RewardsClaimApprover[] = [
      { kind: "LEAD", name: "Nimal Perera", house: null },
      { kind: "PEOPLE_OPS", name: null, house: null },
      { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" },
      { kind: "ORGANIZER", name: "Amaya Silva", house: null },
    ];
    for (const approver of approvers) {
      expect(whereItStands(claimSummary({ approver }))).toBe(`Waiting for ${waitingFor(approver)}`);
    }
  });

  it("never carries an email address", () => {
    const approver = { kind: "LEAD", name: "Nimal Perera", house: null, email: "nimal@wso2.com" };
    expect(waitingFor(approver as RewardsClaimApprover)).not.toContain("@");
  });
});

describe("whereItStands", () => {
  it("names the lead a claim waits for", () => {
    const claim = claimSummary({ approver: { kind: "LEAD", name: "Nimal Perera", house: null } });
    expect(whereItStands(claim)).toBe("Waiting for your lead, Nimal Perera");
  });

  it("says a lead without a name", () => {
    expect(whereItStands(claimSummary({ approver: { kind: "LEAD", name: null, house: null } }))).toBe(
      "Waiting for your lead",
    );
  });

  it("names the House whose organizer, or People Operations, will decide", () => {
    const claim = claimSummary({ approver: { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" } });
    expect(whereItStands(claim)).toBe("Waiting for the Phoenix organizer or People Operations");
  });

  it("says a House organizer without a House name", () => {
    const claim = claimSummary({ approver: { kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: null } });
    expect(whereItStands(claim)).toBe("Waiting for your House organizer or People Operations");
  });

  it("says People Operations", () => {
    const claim = claimSummary({ approver: { kind: "PEOPLE_OPS", name: null, house: null } });
    expect(whereItStands(claim)).toBe("Waiting for People Operations");
  });

  it("names the organizer a claim waits for", () => {
    const claim = claimSummary({ approver: { kind: "ORGANIZER", name: "Amaya Silva", house: null } });
    expect(whereItStands(claim)).toBe("Waiting for the organizer, Amaya Silva");
  });

  it("says an organizer without a name", () => {
    const claim = claimSummary({ approver: { kind: "ORGANIZER", name: null, house: null } });
    expect(whereItStands(claim)).toBe("Waiting for the organizer");
  });

  it("gives the date a claim was approved", () => {
    const claim = claimSummary({
      status: "APPROVED",
      decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: noon(2027, 2, 14) },
    });
    expect(whereItStands(claim)).toBe("Approved 14 Feb 2027");
  });

  it("names who rejected a claim, and when", () => {
    const claim = claimSummary({
      status: "REJECTED",
      decision: {
        outcome: "REJECTED",
        reason: "Certificate is not job-related",
        byName: "Nimal Perera",
        at: noon(2027, 2, 6),
      },
    });
    expect(whereItStands(claim)).toBe("Rejected by Nimal Perera on 6 Feb 2027");
  });

  it("leaves the reason to the page, so it is never part of the line", () => {
    const claim = claimSummary({
      status: "REJECTED",
      decision: { outcome: "REJECTED", reason: "Not enough detail", byName: "Nimal Perera", at: noon(2027, 2, 6) },
    });
    expect(whereItStands(claim)).not.toContain("Not enough detail");
  });

  it("rejects without a name when the decision has none", () => {
    const claim = claimSummary({
      status: "REJECTED",
      decision: { outcome: "REJECTED", reason: "No", byName: null, at: noon(2027, 2, 6) },
    });
    expect(whereItStands(claim)).toBe("Rejected on 6 Feb 2027");
  });

  it("gives the date the caller withdrew a claim", () => {
    const claim = claimSummary({ status: "WITHDRAWN", decision: null, updatedAt: noon(2027, 1, 10) });
    expect(whereItStands(claim)).toBe("You withdrew it on 10 Jan 2027");
  });

  it("still says what happened when a decided claim lacks its decision", () => {
    expect(whereItStands(claimSummary({ status: "APPROVED", decision: null }))).toBe("Approved");
    expect(whereItStands(claimSummary({ status: "REJECTED", decision: null }))).toBe("Rejected");
  });

  it("never carries an email address", () => {
    const lines = [
      claimSummary(),
      claimSummary({ approver: { kind: "ORGANIZER", name: "Amaya Silva", house: null } }),
      claimSummary({ status: "WITHDRAWN" }),
    ].map(whereItStands);
    for (const line of lines) expect(line).not.toMatch(/@/);
  });
});

describe("claimsViewCodec", () => {
  it.each([
    ["waiting", "WAITING"],
    ["approved", "APPROVED"],
    ["rejected", "REJECTED"],
    ["withdrawn", "WITHDRAWN"],
  ])("reads status=%s as the backend's %s", (param, status) => {
    expect(claimsViewCodec.parse(`status=${param}`)).toEqual({ status });
  });

  it("reads no status as All", () => {
    expect(claimsViewCodec.parse("")).toEqual({ status: undefined });
    expect(claimsViewCodec.parse("status=")).toEqual({ status: undefined });
  });

  it("reads a status it does not know as All, without complaint", () => {
    expect(claimsViewCodec.parse("status=bogus")).toEqual({ status: undefined });
    expect(claimsViewCodec.parse("status=%3Cb%3E")).toEqual({ status: undefined });
    expect(claimsViewCodec.parse("status=WAITING")).toEqual({ status: undefined });
  });

  it("ignores the other parameters", () => {
    expect(claimsViewCodec.parse("sent=RW-0012&status=approved")).toEqual({ status: "APPROVED" });
  });

  it("writes the status in lower case, and nothing for All, so All is a bare address", () => {
    expect(claimsViewCodec.serialize({ status: "WAITING" })).toBe("status=waiting");
    expect(claimsViewCodec.serialize({ status: undefined })).toBe("");
  });

  it("round-trips every status", () => {
    for (const { status } of STATUS_FILTERS) {
      expect(claimsViewCodec.parse(claimsViewCodec.serialize({ status }))).toEqual({ status });
    }
  });
});

describe("STATUS_FILTERS and statusLabel", () => {
  it("offers All and the four states in the order the page shows them", () => {
    expect(STATUS_FILTERS.map((f) => [f.status, f.label])).toEqual([
      [undefined, "All"],
      ["WAITING", "Waiting"],
      ["APPROVED", "Approved"],
      ["REJECTED", "Rejected"],
      ["WITHDRAWN", "Withdrawn"],
    ]);
  });

  it("words each state the way its filter does", () => {
    expect(statusLabel("WAITING")).toBe("Waiting");
    expect(statusLabel("APPROVED")).toBe("Approved");
    expect(statusLabel("REJECTED")).toBe("Rejected");
    expect(statusLabel("WITHDRAWN")).toBe("Withdrawn");
  });
});

describe("isClaimNumber", () => {
  it.each(["RW-0012", "RW-1000", "RW-123456"])("accepts %s", (value) => {
    expect(isClaimNumber(value)).toBe(true);
  });

  it.each(["", "RW-12", "RW-123", "rw-0012", "RW0012", "RW-0012 ", " RW-0012", "RW-0012x", "<b>RW-0012</b>"])(
    "refuses %j",
    (value) => {
      expect(isClaimNumber(value)).toBe(false);
    },
  );

  it("refuses what is not there", () => {
    expect(isClaimNumber(undefined)).toBe(false);
    expect(isClaimNumber(null)).toBe(false);
  });
});

describe("approverLabel", () => {
  it("names the lead", () => {
    expect(approverLabel({ kind: "LEAD", name: "Nimal Perera", house: null })).toBe("Your lead, Nimal Perera");
    expect(approverLabel({ kind: "LEAD", name: null, house: null })).toBe("Your lead");
  });

  it("names the House whose organizer, or People Operations, decides", () => {
    expect(approverLabel({ kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: "Phoenix" })).toBe(
      "The Phoenix organizer or People Operations",
    );
    expect(approverLabel({ kind: "HOUSE_OR_PEOPLE_OPS", name: null, house: null })).toBe(
      "Your House organizer or People Operations",
    );
  });

  it("names the organizer", () => {
    expect(approverLabel({ kind: "ORGANIZER", name: "Amaya Silva", house: null })).toBe("Organizer, Amaya Silva");
    expect(approverLabel({ kind: "ORGANIZER", name: null, house: null })).toBe("Organizer");
  });

  it("says People Operations", () => {
    expect(approverLabel({ kind: "PEOPLE_OPS", name: null, house: null })).toBe("People Operations");
  });
});

describe("sentState and sentApproverFrom", () => {
  const lead: RewardsClaimApprover = { kind: "LEAD", name: "Nimal Perera", house: null };

  it("hands the approver of the claim just sent to My claims, and reads it back for that claim", () => {
    const state = sentState({ claimNo: "RW-0012", approver: lead });
    expect(state).toEqual({ sentClaim: { claimNo: "RW-0012", approver: lead } });
    expect(sentApproverFrom(state, "RW-0012")).toEqual(lead);
  });

  it("reads none for another claim, so state left by one send is never read for another", () => {
    expect(sentApproverFrom(sentState({ claimNo: "RW-0012", approver: lead }), "RW-0013")).toBeNull();
  });

  it.each([
    ["no state", null],
    ["a string", "RW-0012"],
    ["state without a sent claim", {}],
    ["a sent claim without an approver", { sentClaim: { claimNo: "RW-0012" } }],
    ["an approver of a kind it does not know", { sentClaim: { claimNo: "RW-0012", approver: { kind: "BOSS" } } }],
    [
      "a name that is not text",
      { sentClaim: { claimNo: "RW-0012", approver: { kind: "LEAD", name: 7, house: null } } },
    ],
  ])("reads none from %s", (_what, state) => {
    expect(sentApproverFrom(state, "RW-0012")).toBeNull();
  });

  it("keeps only the kind, the name and the House of the approver", () => {
    const state = { sentClaim: { claimNo: "RW-0012", approver: { ...lead, email: "nimal@wso2.com" } } };
    expect(sentApproverFrom(state, "RW-0012")).toEqual(lead);
  });
});

describe("openedFromList", () => {
  it("is true for the state a claim's link in the list carries", () => {
    expect(openedFromList(FROM_LIST_STATE)).toBe(true);
  });

  it.each([null, undefined, "fromList", {}, { fromList: false }, { fromList: "yes" }, { sentClaim: {} }])(
    "is false for %j, as for a claim opened by its address",
    (state) => {
      expect(openedFromList(state)).toBe(false);
    },
  );
});
