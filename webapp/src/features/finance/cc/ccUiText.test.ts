/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { describe, expect, it } from "vitest";
import {
  CC_SNACK,
  CC_SUPPLIER_BADGE,
  CC_SUPPLIER_SNACK,
  CC_SUPPLIER_WARNING,
  describeReminderConfirmation,
  describeRuleImportPlan,
  describeRuleImportProblem,
  describeRuleImportResult,
  ruleWording,
} from "./ccUiText";

// Behaviour tests don't catch a reworded message, so these pin each one word for word.
describe("card-expense success messages keep their wording", () => {
  it.each([
    ["updateCardLabel", "Successfully updated the label"],
    ["saveEdit", "Successfully saved the edited transaction"],
    ["uploadAttachment", "Successfully uploaded the attachment"],
    ["removeAttachment", "Successfully removed the attachment"],
    ["submitTransaction", "Successfully submitted the transaction"],
    ["approveSubmission", "Successfully approved the submission"],
    ["processBankStatement", "Successfully processed the bank statement"],
    ["uploadNewTransactions", "Successfully saved the new transactions"],
  ] as const)("%s", (key, expected) => {
    expect(CC_SNACK.success[key]).toBe(expected);
  });

  it("has no messages beyond these", () => {
    // A new message is added here too, so it's added deliberately.
    expect(Object.keys(CC_SNACK.success).sort()).toEqual([
      "approveSubmission",
      "processBankStatement",
      "removeAttachment",
      "saveEdit",
      "submitTransaction",
      "updateCardLabel",
      "uploadAttachment",
      "uploadNewTransactions",
    ]);
  });
});

describe("supplier name messages keep their wording", () => {
  it("badges unconfigured mappings", () => {
    expect(CC_SUPPLIER_BADGE.rail).toEqual({ label: "New", reason: "Some supplier mappings need a supplier name" });
    expect(CC_SUPPLIER_BADGE.tab(1)).toEqual({ label: "1", reason: "1 supplier mapping needs a supplier name" });
    expect(CC_SUPPLIER_BADGE.tab(3)).toEqual({ label: "3", reason: "3 supplier mappings need a supplier name" });
  });

  it("says what a supplier change did", () => {
    expect(CC_SUPPLIER_SNACK.saved).toBe("Supplier names saved");
    expect(CC_SUPPLIER_SNACK.partlySaved(2, 1)).toBe("2 saved, 1 failed");
    expect(CC_SUPPLIER_SNACK.enabled).toBe("Mapping enabled");
    expect(CC_SUPPLIER_SNACK.disabled).toBe("Mapping disabled");
    expect(CC_SUPPLIER_SNACK.deleted).toBe("Mapping deleted");
  });

  it("warns that a save or an enable renames suppliers for good", () => {
    expect(CC_SUPPLIER_WARNING.save).toBe(
      "Saving renames the supplier on new transactions that match. This cannot be undone.",
    );
    expect(CC_SUPPLIER_WARNING.enable).toBe(
      "Enabling renames the supplier on new transactions that match. This cannot be undone.",
    );
  });
});

// The backend says "tagging rule", and "auto tagging rule" for a system rule; the UI says neither.
describe("ruleWording", () => {
  it.each([
    [
      "A tagging rule with the same card, supplier and account has an overlapping amount range.",
      "A rule with the same card, supplier and account has an overlapping amount range.",
    ],
    [
      "An auto tagging rule can't be deleted. It can be deactivated instead.",
      "A system rule can't be deleted. It can be deactivated instead.",
    ],
    [
      "The card, supplier and account of an auto tagging rule can't be changed.",
      "The card, supplier and account of a system rule can't be changed.",
    ],
    ["Insufficient privileges to create an auto-tagging rule.", "Insufficient privileges to create a system rule."],
    ["Error retrieving the tagging rules.", "Error retrieving the rules."],
    ["Tagging rule not found.", "Rule not found."],
    ["Bad supplier.", "Bad supplier."],
  ])("rewords %j", (server, shown) => {
    expect(ruleWording(server)).toBe(shown);
  });
});

// The dialog is the only thing between a click and an email that cannot be recalled,
// so what it says about the recipient and the window is pinned here.
describe("describeReminderConfirmation", () => {
  const lead = { leadName: "Yukthi Hewagamage", leadEmail: "yukthi@wso2.com" };
  // What the dialog renders, the recipient set apart between the other two parts.
  const sentence = (parts: { before: string; recipient: string; after: string }) =>
    `${parts.before} ${parts.recipient} ${parts.after}`;

  it("names the lead and the date the window starts", () => {
    const parts = describeReminderConfirmation(lead, "2026-05-19");
    expect(parts.title).toBe("Send this reminder?");
    expect(parts.recipient).toBe("Yukthi Hewagamage (yukthi@wso2.com)");
    expect(sentence(parts)).toBe(
      "An email goes to Yukthi Hewagamage (yukthi@wso2.com) about unsubmitted transactions from " +
        "19 May 2026 onwards, copying the card holders with outstanding items.",
    );
  });

  it("says there is no lower bound when the period is All time", () => {
    const parts = describeReminderConfirmation(lead);
    expect(parts.after).toContain("every unsubmitted transaction on record");
    expect(parts.after).not.toContain("onwards");
  });

  it("falls back to the email for a lead master data holds no name for", () => {
    const parts = describeReminderConfirmation({ leadName: "", leadEmail: "yukthi@wso2.com" }, "2026-05-19");
    expect(parts.recipient).toBe("yukthi@wso2.com");
    expect(parts.recipient).not.toContain("()");
  });

  it("reads the date as a local one, not as UTC", () => {
    // A bare ISO date through `new Date(iso)` is UTC midnight, which is the day
    // before in any negative offset — the dialog would name the wrong start date.
    expect(describeReminderConfirmation(lead, "2026-01-01").after).toContain("01 Jan 2026");
  });

  it("always says the copied card holders are not listed here", () => {
    for (const dateFrom of ["2026-05-19", undefined]) {
      expect(describeReminderConfirmation(lead, dateFrom).after).toContain(
        "copying the card holders with outstanding items",
      );
    }
  });
});

describe("describeRuleImportPlan", () => {
  it.each([
    [{ create: 2, update: 1, skip: 10 }, "2 to add · 1 to update · 10 unchanged"],
    [{ create: 0, update: 1, skip: 0 }, "1 to update · 0 unchanged"],
    [{ create: 3, update: 0, skip: 4 }, "3 to add · 4 unchanged"],
    [{ create: 0, update: 0, skip: 5 }, "5 unchanged"],
  ])("describes %j as %j", (counts, shown) => {
    expect(describeRuleImportPlan(counts)).toBe(shown);
  });
});

describe("describeRuleImportResult", () => {
  const failed = (n: number) => Array.from({ length: n }, (_, i) => ({ rowNumber: i + 2, message: "No." }));

  it.each([
    [{ created: 2, updated: 1, skipped: 10, failed: failed(1) }, "2 added · 1 updated · 10 unchanged · 1 failed"],
    [{ created: 0, updated: 3, skipped: 0, failed: [] }, "3 updated · 0 unchanged"],
    [{ created: 0, updated: 0, skipped: 2, failed: failed(2) }, "2 unchanged · 2 failed"],
    [
      { created: 1, updated: 0, skipped: 0, failed: [], stopped: { unsent: 3 } },
      "1 added · 0 unchanged · 3 not sent",
    ],
  ])("describes %j as %j", (result, shown) => {
    expect(describeRuleImportResult(result)).toBe(shown);
  });
});

describe("describeRuleImportProblem", () => {
  it("leads with the row number", () => {
    expect(describeRuleImportProblem({ rowNumber: 4, message: "Card Number: Enter the card number." })).toBe(
      "Row 4: Card Number: Enter the card number.",
    );
  });

  it("is the message alone for a problem with the whole file", () => {
    expect(describeRuleImportProblem({ rowNumber: null, message: "Only .csv files can be imported." })).toBe(
      "Only .csv files can be imported.",
    );
  });
});
