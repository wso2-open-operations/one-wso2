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
import type { RewardsApprover, RewardsCatalogActivity } from "../api/rewardsTypes";
import { activity, automaticActivity, catalog, fullCatalog, hackathonActivity, me } from "../testing/fixtures";
import {
  activitiesViewCodec,
  approverLabel,
  approverLine,
  claimableCategories,
  coinRange,
  coinsLabel,
  findActivity,
  limitLabel,
  resolveSelection,
} from "./catalogView";

describe("coinRange", () => {
  it("is the one value when every activity pays the same", () => {
    expect(coinRange([activity({ coins: 10 })])).toBe("10");
    expect(coinRange([activity({ coins: 5 }), activity({ coins: 5 })])).toBe("5");
  });

  it("spans the lowest to the highest with an en dash, whatever the order", () => {
    expect(coinRange([activity({ coins: 8 }), activity({ coins: 10 })])).toBe("8–10");
    expect(coinRange([activity({ coins: 10 }), activity({ coins: 3 }), activity({ coins: 8 })])).toBe("3–10");
  });

  it("is empty for no activities", () => {
    expect(coinRange([])).toBe("");
  });
});

describe("coinsLabel", () => {
  it("says coin for one and coins for everything else", () => {
    expect(coinsLabel(1)).toBe("1 coin");
    expect(coinsLabel(10)).toBe("10 coins");
    expect(coinsLabel("8–10")).toBe("8–10 coins");
    expect(coinsLabel("1")).toBe("1 coin");
  });
});

describe("limitLabel", () => {
  it("names the yearly limit", () => {
    expect(limitLabel(activity({ maxPerYear: 1 }))).toBe("Once a year");
    expect(limitLabel(activity({ maxPerYear: 2 }))).toBe("Up to twice a year");
    expect(limitLabel(activity({ maxPerYear: null }))).toBe("No yearly limit");
  });

  it("counts a larger limit rather than inventing a word for it", () => {
    expect(limitLabel(activity({ maxPerYear: 4 }))).toBe("Up to 4 times a year");
  });

  it("lets limitText replace the wording", () => {
    expect(limitLabel(automaticActivity({ limitText: "Every anniversary" }))).toBe("Every anniversary");
    expect(limitLabel(activity({ maxPerYear: 1, limitText: "Once" }))).toBe("Once");
  });

  it("ignores a blank limitText", () => {
    expect(limitLabel(activity({ maxPerYear: 1, limitText: "" }))).toBe("Once a year");
  });
});

describe("approverLabel", () => {
  it.each([
    ["LEAD", "Approved by your lead"],
    ["PEOPLE_OPS", "Approved by People Operations"],
    ["HOUSE_OR_PEOPLE_OPS", "Approved by your House organizer or People Operations"],
    ["ORGANIZER", "Approved by the organizer"],
    ["ORGANIZER_OR_PEOPLE_OPS", "Approved by the organizer or People Operations"],
  ] as const)("words %s as %s", (approver, label) => {
    expect(approverLabel(activity({ approver }))).toBe(label);
  });

  it("says an automatic activity is added, not approved", () => {
    expect(approverLabel(automaticActivity())).toBe("Added automatically");
  });
});

const byApprover = (approver: RewardsApprover): RewardsCatalogActivity => activity({ approver });

describe("approverLine: the approver table of frontend-spec 6.2", () => {
  describe("a lead activity", () => {
    it("names the lead when HR was read", () => {
      expect(approverLine(byApprover("LEAD"), me({ leadName: "Nimal Perera" }))).toBe("Your lead, Nimal Perera");
    });
    it("says only 'Your lead' when HR was read but names no lead (the backend refuses with no_lead)", () => {
      expect(approverLine(byApprover("LEAD"), me({ leadName: null }))).toBe("Your lead");
    });
    it("says only 'Your lead' when HR could not be read", () => {
      const unread = me({ hrAvailable: false, leadName: null, house: null, employeeStatus: null, canClaim: null });
      expect(approverLine(byApprover("LEAD"), unread)).toBe("Your lead");
    });
  });

  describe("a House organizer or People Operations activity", () => {
    it("names the House when HR was read", () => {
      const line = approverLine(byApprover("HOUSE_OR_PEOPLE_OPS"), me({ house: { id: 3, name: "Phoenix" } }));
      expect(line).toBe("The Phoenix organizer or People Operations");
    });
    it("says People Operations when HR was read and has no House", () => {
      expect(approverLine(byApprover("HOUSE_OR_PEOPLE_OPS"), me({ house: null }))).toBe("People Operations");
    });
    it("asks for 'Your House organizer or People Operations' when HR could not be read", () => {
      const unread = me({ hrAvailable: false, leadName: null, house: null, employeeStatus: null, canClaim: null });
      expect(approverLine(byApprover("HOUSE_OR_PEOPLE_OPS"), unread)).toBe(
        "Your House organizer or People Operations",
      );
    });
  });

  describe.each(["ORGANIZER", "ORGANIZER_OR_PEOPLE_OPS"] as const)("an %s activity", (approver) => {
    it("points at the organizer to name below, with HR read or not", () => {
      const unread = me({ hrAvailable: false, leadName: null, house: null, employeeStatus: null, canClaim: null });
      expect(approverLine(byApprover(approver), me())).toBe("The organizer you name below");
      expect(approverLine(byApprover(approver), unread)).toBe("The organizer you name below");
    });
    it("says People Operations when the organizer is left blank, as the backend resolves it", () => {
      expect(approverLine(byApprover(approver), me(), false)).toBe("People Operations");
      const unread = me({ hrAvailable: false, leadName: null, house: null, employeeStatus: null, canClaim: null });
      expect(approverLine(byApprover(approver), unread, false)).toBe("People Operations");
    });
  });

  describe("a People Operations activity", () => {
    it("says People Operations, with HR read or not", () => {
      const unread = me({ hrAvailable: false, leadName: null, house: null, employeeStatus: null, canClaim: null });
      expect(approverLine(byApprover("PEOPLE_OPS"), me())).toBe("People Operations");
      expect(approverLine(byApprover("PEOPLE_OPS"), unread)).toBe("People Operations");
      expect(approverLine(hackathonActivity(), me())).toBe("People Operations");
    });
  });

  it("does not let a named organizer, or a blank one, change an activity that takes none", () => {
    expect(approverLine(byApprover("LEAD"), me(), false)).toBe("Your lead, Nimal Perera");
    expect(approverLine(byApprover("PEOPLE_OPS"), me(), false)).toBe("People Operations");
  });

  it("reads 'Added automatically' for an activity nobody claims", () => {
    expect(approverLine(automaticActivity(), me())).toBe("Added automatically");
  });

  it("never carries an email address", () => {
    const line = approverLine(byApprover("LEAD"), me({ email: "sam.shopper@wso2.com" }));
    expect(line).not.toMatch(/@/);
  });
});

describe("findActivity", () => {
  it("finds an activity with the category and sub-category it sits in", () => {
    const found = findActivity(fullCatalog(), "hackathon-win");
    expect(found?.activity.name).toBe("Win a hackathon");
    expect(found?.subcategory.id).toBe("hackathons");
    expect(found?.category.id).toBe("learning");
  });

  it("finds the first and the last activity of the shelf", () => {
    expect(findActivity(fullCatalog(), "house-role")?.category.id).toBe("house");
    expect(findActivity(fullCatalog(), "inter-company-competition")?.category.id).toBe("achievements");
  });

  it("finds an automatic activity too, so the caller decides what to do with it", () => {
    expect(findActivity(fullCatalog(), "tenure-anniversary")?.activity.automatic).toBe(true);
  });

  it("is undefined for an id the catalog does not hold", () => {
    expect(findActivity(fullCatalog(), "nope")).toBeUndefined();
    expect(findActivity(fullCatalog(), "")).toBeUndefined();
    expect(findActivity(catalog({ categories: [] }), "external-certification")).toBeUndefined();
  });
});

describe("claimableCategories", () => {
  it("drops a category whose activities are all automatic", () => {
    const ids = claimableCategories(fullCatalog()).map((c) => c.id);
    expect(ids).toEqual(["house", "learning", "sustainability", "culture", "achievements"]);
  });

  it("keeps every claimable activity of the seeded catalog", () => {
    const all = claimableCategories(fullCatalog()).flatMap((c) => c.subcategories.flatMap((s) => s.activities));
    expect(all).toHaveLength(14);
    expect(all.some((a) => a.automatic)).toBe(false);
  });

  it("drops the automatic activities, and a sub-category they leave empty, from a mixed category", () => {
    const mixed = catalog({
      categories: [
        {
          id: "mixed",
          name: "Mixed",
          caption: "Both",
          subcategories: [
            { id: "claim", name: "Claim", activities: [activity(), automaticActivity({ id: "auto-a" })] },
            { id: "auto", name: "Auto", activities: [automaticActivity({ id: "auto-b" })] },
          ],
        },
      ],
    });
    const [category] = claimableCategories(mixed);
    expect(category.subcategories.map((s) => s.id)).toEqual(["claim"]);
    expect(category.subcategories[0].activities.map((a) => a.id)).toEqual(["external-certification"]);
  });

  it("does not change the catalog it was given", () => {
    const source = fullCatalog();
    claimableCategories(source);
    expect(source.categories).toHaveLength(6);
    expect(source.categories[4].subcategories[0].activities).toHaveLength(1);
  });

  it("is empty for an empty catalog", () => {
    expect(claimableCategories(catalog({ categories: [] }))).toEqual([]);
  });
});

describe("activitiesViewCodec", () => {
  it("reads the category and sub-category slugs", () => {
    expect(activitiesViewCodec.parse("category=learning&sub=hackathons")).toEqual({
      category: "learning",
      sub: "hackathons",
    });
  });

  it("reads an empty address as no selection", () => {
    expect(activitiesViewCodec.parse("")).toEqual({ category: "", sub: "" });
  });

  it("reads anything that is not a slug as no selection", () => {
    expect(activitiesViewCodec.parse("category=Learning Stuff&sub=%3Cb%3E")).toEqual({ category: "", sub: "" });
    expect(activitiesViewCodec.parse(`category=${"a".repeat(80)}`)).toEqual({ category: "", sub: "" });
  });

  it("writes only what is chosen, so the default view is a bare address", () => {
    expect(activitiesViewCodec.serialize({ category: "", sub: "" })).toBe("");
    expect(activitiesViewCodec.serialize({ category: "learning", sub: "" })).toBe("category=learning");
    expect(activitiesViewCodec.serialize({ category: "learning", sub: "hackathons" })).toBe(
      "category=learning&sub=hackathons",
    );
  });

  it("round-trips a view", () => {
    const view = { category: "sustainability", sub: "green-office" };
    expect(activitiesViewCodec.parse(activitiesViewCodec.serialize(view))).toEqual(view);
  });
});

describe("resolveSelection", () => {
  const { categories } = fullCatalog();

  it("selects the named category and sub-category", () => {
    const { category, subcategory } = resolveSelection(categories, { category: "learning", sub: "hackathons" });
    expect(category?.id).toBe("learning");
    expect(subcategory?.id).toBe("hackathons");
  });

  it("selects the first category and All when the address names none", () => {
    const { category, subcategory } = resolveSelection(categories, { category: "", sub: "" });
    expect(category?.id).toBe("house");
    expect(subcategory).toBeUndefined();
  });

  it("falls back to the first category for an unknown one", () => {
    expect(resolveSelection(categories, { category: "nope", sub: "" }).category?.id).toBe("house");
  });

  it("falls back to All for a sub-category the category does not hold", () => {
    expect(resolveSelection(categories, { category: "learning", sub: "nope" }).subcategory).toBeUndefined();
    // A real sub-category, but of another category.
    expect(resolveSelection(categories, { category: "learning", sub: "house-roles" }).subcategory).toBeUndefined();
    // A sub-category with no category falls back with it.
    expect(resolveSelection(categories, { category: "", sub: "hackathons" }).subcategory).toBeUndefined();
  });

  it("selects nothing when there are no categories", () => {
    expect(resolveSelection([], { category: "learning", sub: "" })).toEqual({
      category: undefined,
      subcategory: undefined,
    });
  });
});
