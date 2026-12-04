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
import { activity, catalog, employee, fullCatalog, hackathonActivity, wallet } from "../testing/fixtures";
import {
  claimFieldOf,
  initialClaimValues,
  isValidHttpsLink,
  toRequest,
  validateClaim,
  type ClaimFormContext,
  type ClaimFormValues,
} from "./claimForm";

const REQUEST_ID = "6f1c0e5e-6a1d-4b0e-9a8e-0f6c2a3d9b11";

/** A form that passes every rule, on 2 March 2027 with a 90-day window and one finished file. */
function values(overrides: Partial<ClaimFormValues> = {}): ClaimFormValues {
  return {
    categoryId: "learning",
    subcategoryId: "certifications",
    activityId: "external-certification",
    dateCompleted: "2027-03-01",
    note: "Passed the exam on the first attempt.",
    walletAddress: wallet().walletAddress,
    links: [],
    organizerEmail: null,
    eventName: "",
    ...overrides,
  };
}

function context(overrides: Partial<ClaimFormContext> = {}): ClaimFormContext {
  return {
    activity: activity(),
    launch: "2026-12-01",
    windowDays: 90,
    today: "2027-03-02",
    uploads: { done: 1, pending: 0, failed: 0 },
    ...overrides,
  };
}

describe("validateClaim", () => {
  it("passes a complete form", () => {
    expect(validateClaim(values(), context())).toEqual({});
  });

  describe("date", () => {
    it("refuses a date before launch, naming the launch date", () => {
      expect(validateClaim(values({ dateCompleted: "2026-11-30" }), context()).dateCompleted).toBe(
        "Pick a date on or after 1 Dec 2026. That is when Rewards launched, and earlier activities do not earn coins.",
      );
    });

    it("accepts the launch day itself", () => {
      expect(validateClaim(values({ dateCompleted: "2026-12-01" }), context({ windowDays: 0 }))).toEqual({});
    });

    it("refuses a date after today", () => {
      expect(validateClaim(values({ dateCompleted: "2027-03-03" }), context()).dateCompleted).toBe(
        "The date cannot be in the future.",
      );
    });

    it("accepts today", () => {
      expect(validateClaim(values({ dateCompleted: "2027-03-02" }), context())).toEqual({});
    });

    it("refuses a date older than the window, naming the days", () => {
      // 2027-03-02 less 90 days is 2026-12-02, so the 1st is one day too old.
      expect(validateClaim(values({ dateCompleted: "2026-12-01" }), context()).dateCompleted).toBe(
        "This is older than 90 days. Claims must be sent within 90 days of the activity.",
      );
    });

    it("accepts the oldest day the window allows", () => {
      expect(validateClaim(values({ dateCompleted: "2026-12-02" }), context())).toEqual({});
    });

    it("uses the window's own length in the message", () => {
      const errors = validateClaim(values({ dateCompleted: "2027-01-30" }), context({ windowDays: 30 }));
      expect(errors.dateCompleted).toBe(
        "This is older than 30 days. Claims must be sent within 30 days of the activity.",
      );
    });

    it("puts no limit on how old a date is when there is no window", () => {
      const ctx = context({ windowDays: 0, today: "2031-06-01" });
      expect(validateClaim(values({ dateCompleted: "2026-12-01" }), ctx)).toEqual({});
    });

    it("tells launch from the window when both are passed", () => {
      const errors = validateClaim(values({ dateCompleted: "2026-11-01" }), context());
      expect(errors.dateCompleted).toContain("on or after 1 Dec 2026");
    });

    it("asks for a date when there is none or it is not a real one", () => {
      expect(validateClaim(values({ dateCompleted: "" }), context()).dateCompleted).toBe(
        "Pick the date you completed it.",
      );
      expect(validateClaim(values({ dateCompleted: "2027-02-30" }), context()).dateCompleted).toBe(
        "Pick the date you completed it.",
      );
    });
  });

  describe("note", () => {
    it("refuses a note that is blank once trimmed", () => {
      expect(validateClaim(values({ note: "" }), context()).note).toBe("Add a note about what you did.");
      expect(validateClaim(values({ note: "  \n\t " }), context()).note).toBe("Add a note about what you did.");
    });

    it("counts characters after trimming, and accepts 500", () => {
      expect(validateClaim(values({ note: `  ${"a".repeat(500)}  ` }), context())).toEqual({});
    });

    it("refuses 501 characters", () => {
      expect(validateClaim(values({ note: "a".repeat(501) }), context()).note).toBe(
        "Keep the note to 500 characters or fewer.",
      );
    });

    it("counts runes, not UTF-16 units: 500 emoji fit and 501 do not", () => {
      expect(validateClaim(values({ note: "😀".repeat(500) }), context())).toEqual({});
      expect(validateClaim(values({ note: "😀".repeat(501) }), context()).note).toBe(
        "Keep the note to 500 characters or fewer.",
      );
    });
  });

  describe("wallet", () => {
    it("needs a wallet", () => {
      expect(validateClaim(values({ walletAddress: "" }), context()).walletAddress).toBe(
        "You need a wallet to claim coins.",
      );
    });
  });

  describe("evidence", () => {
    it("needs a file or a link", () => {
      const errors = validateClaim(values(), context({ uploads: { done: 0, pending: 0, failed: 0 } }));
      expect(errors.evidence).toBe("Add at least one file or link.");
    });

    it("does not count blank link rows", () => {
      const errors = validateClaim(
        values({ links: ["", "   "] }),
        context({ uploads: { done: 0, pending: 0, failed: 0 } }),
      );
      expect(errors.evidence).toBe("Add at least one file or link.");
      expect(errors.links).toBeUndefined();
    });

    it("is met by a link alone", () => {
      const errors = validateClaim(
        values({ links: ["https://example.com/badge/123"] }),
        context({ uploads: { done: 0, pending: 0, failed: 0 } }),
      );
      expect(errors).toEqual({});
    });

    it("counts a link that is wrong as a link, so the link's own message is the only one", () => {
      const errors = validateClaim(
        values({ links: ["http://example.com"] }),
        context({ uploads: { done: 0, pending: 0, failed: 0 } }),
      );
      expect(errors.evidence).toBeUndefined();
      expect(errors.links).toBe("Use a full link that starts with https://.");
    });

    it("is met by a file alone", () => {
      expect(validateClaim(values({ links: [] }), context({ uploads: { done: 1, pending: 0, failed: 0 } }))).toEqual(
        {},
      );
    });

    it("refuses a fourth link", () => {
      const links = ["https://a.example", "https://b.example", "https://c.example", "https://d.example"];
      expect(validateClaim(values({ links }), context()).links).toBe("Add at most 3 links.");
    });

    it("accepts three links", () => {
      const links = ["https://a.example", "https://b.example", "https://c.example"];
      expect(validateClaim(values({ links }), context())).toEqual({});
    });

    it("refuses a link that is not https", () => {
      expect(validateClaim(values({ links: ["http://example.com"] }), context()).links).toBe(
        "Use a full link that starts with https://.",
      );
    });

    it("blocks while a file is still uploading, even with a link to send", () => {
      const errors = validateClaim(
        values({ links: ["https://example.com/badge/123"] }),
        context({ uploads: { done: 0, pending: 1, failed: 0 } }),
      );
      expect(errors.evidence).toBe("Wait for your files to finish uploading.");
    });

    it("blocks while a file has failed, so a failed upload is never quietly left out", () => {
      const errors = validateClaim(values(), context({ uploads: { done: 1, pending: 0, failed: 1 } }));
      expect(errors.evidence).toBe("Remove or retry the file that did not upload.");
    });

    it("waits for a running upload before it speaks of a failed one", () => {
      const errors = validateClaim(values(), context({ uploads: { done: 0, pending: 1, failed: 1 } }));
      expect(errors.evidence).toBe("Wait for your files to finish uploading.");
    });
  });

  describe("hackathon name", () => {
    const hackathon = hackathonActivity();
    const withName = (eventName: string) => validateClaim(values({ eventName }), context({ activity: hackathon }));

    it("is required for a hackathon activity", () => {
      expect(withName("").eventName).toBe("Enter the hackathon's name.");
      expect(withName("   ").eventName).toBe("Enter the hackathon's name.");
    });

    it("needs three characters after trimming", () => {
      expect(withName(" ab ").eventName).toBe("Enter the hackathon's name.");
      expect(withName(" abc ")).toEqual({});
    });

    it("accepts 120 characters and refuses 121", () => {
      expect(withName("a".repeat(120))).toEqual({});
      expect(withName("a".repeat(121)).eventName).toBe("Keep the name under 120 characters.");
    });

    it("counts runes, not UTF-16 units", () => {
      expect(withName("😀".repeat(120))).toEqual({});
      expect(withName("😀".repeat(121)).eventName).toBe("Keep the name under 120 characters.");
    });

    it("is ignored for an activity that takes no event name", () => {
      expect(validateClaim(values({ eventName: "" }), context())).toEqual({});
      expect(validateClaim(values({ eventName: "a".repeat(500) }), context())).toEqual({});
    });
  });

  it("reports every broken rule at once, each under its own field", () => {
    const errors = validateClaim(
      values({ dateCompleted: "2027-03-03", note: " ", walletAddress: "", links: ["http://x.example"], eventName: "" }),
      context({ activity: hackathonActivity(), uploads: { done: 0, pending: 1, failed: 0 } }),
    );
    expect(Object.keys(errors).sort()).toEqual(
      ["dateCompleted", "eventName", "evidence", "links", "note", "walletAddress"].sort(),
    );
  });

  it("never judges the organizer, who is optional", () => {
    const ctx = context({ activity: activity({ approver: "ORGANIZER", takesOrganizer: true }) });
    expect(validateClaim(values({ organizerEmail: null }), ctx)).toEqual({});
    expect(validateClaim(values({ organizerEmail: employee().email }), ctx)).toEqual({});
  });
});

describe("isValidHttpsLink", () => {
  it.each([
    "https://example.com",
    "https://example.com/badge/123?ref=a&b=c#top",
    "https://sub.example.co.uk:8443/path",
    "HTTPS://Example.com/Path",
    "  https://example.com  ",
  ])("accepts %j", (link) => {
    expect(isValidHttpsLink(link)).toBe(true);
  });

  it.each([
    ["an empty string", ""],
    ["a blank string", "   "],
    ["http", "http://example.com"],
    ["no scheme", "example.com"],
    ["another scheme", "ftp://example.com"],
    ["a script", "javascript:alert(1)"],
    ["no host", "https://"],
    ["an empty host", "https:///path"],
    ["a scheme without slashes", "https:example.com"],
    ["user info", "https://user@example.com"],
    ["user info with a password", "https://user:secret@example.com"],
    ["empty user info", "https://@example.com"],
    ["a space in the host", "https://exa mple.com"],
    ["a control character", "https://example.com/a\tb"],
    ["a new line", "https://example.com/\nmore"],
  ])("refuses %s", (_name, link) => {
    expect(isValidHttpsLink(link)).toBe(false);
  });

  it("allows 2,048 characters and refuses 2,049", () => {
    const base = "https://example.com/";
    expect(isValidHttpsLink(base + "a".repeat(2048 - base.length))).toBe(true);
    expect(isValidHttpsLink(base + "a".repeat(2049 - base.length))).toBe(false);
  });

  it("allows an at sign in the path or query", () => {
    expect(isValidHttpsLink("https://example.com/@me")).toBe(true);
    expect(isValidHttpsLink("https://example.com/?mail=a@b.example")).toBe(true);
  });
});

describe("toRequest", () => {
  const ids = ["0192f3a4-0000-7000-8000-0000000000e2"];

  it("builds the POST /claims body from the form", () => {
    const body = toRequest(
      values({ note: "  Passed on the first attempt.  ", links: [" https://example.com/badge/123 ", ""] }),
      ids,
      REQUEST_ID,
      activity(),
    );
    expect(body).toEqual({
      clientRequestId: REQUEST_ID,
      activityId: "external-certification",
      dateCompleted: "2027-03-01",
      note: "Passed on the first attempt.",
      walletAddress: wallet().walletAddress,
      evidenceIds: ids,
      links: ["https://example.com/badge/123"],
    });
  });

  it("sends the id of the activity it was given, whatever the form's own activity id says", () => {
    const body = toRequest(values({ activityId: "external-certification" }), ids, REQUEST_ID, hackathonActivity());
    expect(body.activityId).toBe("hackathon-win");
  });

  it("leaves out the pickers that only steer the form", () => {
    const body = toRequest(values(), ids, REQUEST_ID, activity());
    expect(body).not.toHaveProperty("categoryId");
    expect(body).not.toHaveProperty("subcategoryId");
  });

  it("sends the event name, trimmed, for a hackathon", () => {
    const body = toRequest(values({ eventName: "  WSO2 Hackathon 2027 " }), ids, REQUEST_ID, hackathonActivity());
    expect(body.eventName).toBe("WSO2 Hackathon 2027");
  });

  it("drops an event name left on a non-hackathon activity", () => {
    const body = toRequest(values({ eventName: "WSO2 Hackathon 2027" }), ids, REQUEST_ID, activity());
    expect(body).not.toHaveProperty("eventName");
  });

  it("sends the organizer for an activity that takes one", () => {
    const organizing = activity({ approver: "ORGANIZER", takesOrganizer: true });
    const body = toRequest(values({ organizerEmail: employee().email }), ids, REQUEST_ID, organizing);
    expect(body.organizerEmail).toBe("kamal.silva@wso2.com");
  });

  it("leaves the organizer out when none was named", () => {
    const organizing = activity({ approver: "ORGANIZER", takesOrganizer: true });
    expect(toRequest(values({ organizerEmail: null }), ids, REQUEST_ID, organizing)).not.toHaveProperty(
      "organizerEmail",
    );
    expect(toRequest(values({ organizerEmail: "  " }), ids, REQUEST_ID, organizing)).not.toHaveProperty(
      "organizerEmail",
    );
  });

  it("drops an organizer left on an activity that takes none", () => {
    const body = toRequest(values({ organizerEmail: employee().email }), ids, REQUEST_ID, activity());
    expect(body).not.toHaveProperty("organizerEmail");
  });

  it("omits blank link rows and sends only the finished uploads it was given", () => {
    const body = toRequest(values({ links: ["", "  ", "https://a.example"] }), [], REQUEST_ID, activity());
    expect(body.links).toEqual(["https://a.example"]);
    expect(body.evidenceIds).toEqual([]);
  });

  it("does not change the form it was given", () => {
    const form = values({ note: " note ", links: [" https://a.example ", ""] });
    const copy = structuredClone(form);
    toRequest(form, ids, REQUEST_ID, activity());
    expect(form).toEqual(copy);
  });
});

describe("claimFieldOf", () => {
  it.each([
    ["date_before_launch", "dateCompleted"],
    ["date_in_future", "dateCompleted"],
    ["date_outside_window", "dateCompleted"],
    ["note_required", "note"],
    ["note_too_long", "note"],
    ["invalid_link", "links"],
    ["too_many_links", "links"],
    ["organizer_not_found", "organizerEmail"],
    ["organizer_is_self", "organizerEmail"],
    ["evidence_required", "evidence"],
    ["evidence_not_usable", "evidence"],
    ["too_many_files", "evidence"],
    ["event_name_required", "eventName"],
    ["event_name_too_long", "eventName"],
  ])("puts %s on the %s field", (code, field) => {
    expect(claimFieldOf(code)).toBe(field);
  });

  it.each([
    // The field these two name is not on the form for the picked activity, so there is nothing to mark.
    "organizer_not_allowed",
    "event_name_not_allowed",
    // Not about one field.
    "limit_reached",
    "event_already_claimed",
    "wallet_not_owned",
    "no_wallet",
    "not_active_employee",
    "hr_unavailable",
    "activity_inactive",
    "activity_not_claimable",
    "some_future_code",
  ])("puts %s on no field", (code) => {
    expect(claimFieldOf(code)).toBeUndefined();
  });

  it("puts a plain 400, which has no code, on no field", () => {
    expect(claimFieldOf(undefined)).toBeUndefined();
  });
});

describe("initialClaimValues", () => {
  const blank = { dateCompleted: "", note: "", walletAddress: "", links: [], organizerEmail: null, eventName: "" };

  it("starts on the first activity there is to claim, with everything else blank", () => {
    expect(initialClaimValues(fullCatalog(), null)).toEqual({
      ...blank,
      categoryId: "house",
      subcategoryId: "house-roles",
      activityId: "house-role",
    });
  });

  it("starts on the activity the address names, with the category and sub-category it sits in", () => {
    expect(initialClaimValues(fullCatalog(), "hackathon-win")).toEqual({
      ...blank,
      categoryId: "learning",
      subcategoryId: "hackathons",
      activityId: "hackathon-win",
    });
  });

  it.each([
    ["one the shelf does not have", "no-such-activity"],
    ["an automatic one, which nobody claims", "tenure-anniversary"],
    ["an empty one", ""],
    ["none", null],
  ])("starts on the first activity for %s", (_what, prefill) => {
    expect(initialClaimValues(fullCatalog(), prefill)).toMatchObject({
      categoryId: "house",
      subcategoryId: "house-roles",
      activityId: "house-role",
    });
  });

  it("skips an automatic category in front of the claimable ones", () => {
    const shelf = catalog();
    const [learning, tenure] = shelf.categories;
    const first = initialClaimValues({ ...shelf, categories: [tenure, learning] }, null);
    expect(first.categoryId).toBe("learning");
  });

  it("starts on nothing when there is nothing to claim", () => {
    const onlyTenure = catalog().categories.filter((c) => c.id === "tenure");
    expect(initialClaimValues(catalog({ categories: onlyTenure }), null)).toEqual({
      ...blank,
      categoryId: "",
      subcategoryId: "",
      activityId: "",
    });
  });
});
