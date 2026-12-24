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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AMPLIFY_CURRENT_POSTS_ITEM_ID,
  AMPLIFY_CAN_ADMIN_ITEM_IDS,
  AMPLIFY_DASHBOARD_ITEM_IDS,
  AMPLIFY_EDITOR_ITEM_IDS,
  AMPLIFY_MY_POINTS_ITEM_ID,
  AMPLIFY_NEW_POST_ITEM_ID,
  AMPLIFY_POINTS_ITEM_ID,
  PERSPECTIVES,
  PROMOTION_LEAD_PORTAL_ITEM_ID,
  SRI_LANKA_ONLY_ITEM_IDS,
  type PerspectiveSection,
} from "@constants/perspectives";
import {
  claimConflicts,
  claimOf,
  claimsForPerspective,
  foldVisibility,
  sectionIdsIn,
  type AdapterName,
  type VisibilityAdapter,
  type VisibilityShell,
} from "./visibilityFold";

function adapter(overrides: Partial<VisibilityAdapter> & Pick<VisibilityAdapter, "name">): VisibilityAdapter {
  return {
    claim: claimOf(overrides.name),
    canSee: () => true,
    resolving: false,
    retry: () => undefined,
    ...overrides,
  };
}

function shell(overrides: Partial<VisibilityShell> = {}): VisibilityShell {
  return {
    perspectiveKey: "people",
    sectionIds: new Set([PROMOTION_LEAD_PORTAL_ITEM_ID]),
    sriLankaOnlyIds: SRI_LANKA_ONLY_ITEM_IDS,
    isSriLankaEmployee: true,
    employeeRecordResolving: false,
    employeeRecordFailed: false,
    retryEmployeeRecord: () => undefined,
    capabilities: new Set(),
    ...overrides,
  };
}

describe("foldVisibility", () => {
  it("treats a still-loading promotion answer as unresolved, so the landing cannot follow it", () => {
    const folded = foldVisibility(
      [
        adapter({
          name: "promotion",
          canSee: () => false,
          resolving: true,
        }),
      ],
      shell(),
    );

    expect(folded.resolving).toBe(true);
    expect(folded.canSee({ id: PROMOTION_LEAD_PORTAL_ITEM_ID })).toBe(false);
    expect(folded.failed).toBe(false);
  });

  it("hides a Sri Lanka section before the adapter is asked", () => {
    const shown = vi.fn(() => true);
    const folded = foldVisibility(
      [adapter({ name: "subscriptions", canSee: shown })],
      shell({
        perspectiveKey: "me",
        sectionIds: new Set(["people-subscriptions-mine"]),
        isSriLankaEmployee: false,
      }),
    );

    expect(folded.canSee({ id: "people-subscriptions-mine" })).toBe(false);
    expect(shown).not.toHaveBeenCalled();
  });

  it("asks the adapter for a Sri Lanka section when the employee is in Sri Lanka", () => {
    const folded = foldVisibility(
      [adapter({ name: "subscriptions", canSee: () => true })],
      shell({
        perspectiveKey: "me",
        sectionIds: new Set(["people-subscriptions-mine"]),
        isSriLankaEmployee: true,
      }),
    );

    expect(folded.canSee({ id: "people-subscriptions-mine" })).toBe(true);
  });

  it("uses people-app capabilities only when no adapter claims the section", () => {
    const folded = foldVisibility([], shell({ capabilities: new Set(["lead"]) }));

    expect(folded.canSee({ id: "me-my-team", requires: ["lead"] })).toBe(true);
    expect(folded.canSee({ id: "me-my-team", requires: ["admin"] })).toBe(false);
    expect(folded.canSee({ id: "open-section" })).toBe(true);
  });

  it("lets the Marketing Ops adapter answer a restricted section instead of people-app capabilities", () => {
    const folded = foldVisibility(
      [adapter({ name: "marketing", canSee: () => true })],
      shell({
        perspectiveKey: "marketing",
        sectionIds: new Set(["mops-email-create"]),
        capabilities: new Set(),
      }),
    );

    expect(folded.canSee({ id: "mops-email-create", requires: ["admin"] })).toBe(true);
  });

  it("asks the Marketing Ops adapter for a group, not only its leaves", () => {
    const group: PerspectiveSection = {
      id: "mops-email",
      label: "Email",
      requires: ["admin"],
      children: [{ id: "mops-email-create", label: "Create", requires: ["admin"] }],
    };
    const shown = vi.fn(() => true);
    const folded = foldVisibility(
      [adapter({ name: "marketing", canSee: shown })],
      shell({
        perspectiveKey: "marketing",
        sectionIds: sectionIdsIn([group]),
        capabilities: new Set(),
      }),
    );

    expect(folded.canSee(group)).toBe(true);
    expect(shown).toHaveBeenCalledWith("mops-email");
  });

  it("hides a Marketing Ops section the adapter does not allow", () => {
    const folded = foldVisibility(
      [adapter({ name: "marketing", canSee: () => false })],
      shell({
        perspectiveKey: "marketing",
        sectionIds: new Set(["mops-email-create"]),
        capabilities: new Set(["admin"]),
      }),
    );

    expect(folded.canSee({ id: "mops-email-create", requires: ["admin"] })).toBe(false);
  });

  it("claims the Amplify editor and dashboard rows, only on the Amplify perspective", () => {
    const claim = claimOf("amplify");
    expect(claim.kind).toBe("sections");
    for (const id of [...AMPLIFY_EDITOR_ITEM_IDS, ...AMPLIFY_DASHBOARD_ITEM_IDS, ...AMPLIFY_CAN_ADMIN_ITEM_IDS]) {
      expect(claim.kind === "sections" && claim.ids.has(id)).toBe(true);
    }
    expect(claimsForPerspective("amplify")).toContain("amplify");
    expect(claimsForPerspective("people")).not.toContain("amplify");
  });

  it("lets the Amplify adapter decide New Post and Dashboarding, and nothing else", () => {
    const allowed = new Set<string>([AMPLIFY_NEW_POST_ITEM_ID]);
    const folded = foldVisibility(
      [adapter({ name: "amplify", canSee: (id) => allowed.has(id) })],
      shell({
        perspectiveKey: "amplify",
        sectionIds: new Set([AMPLIFY_NEW_POST_ITEM_ID, AMPLIFY_CURRENT_POSTS_ITEM_ID, ...AMPLIFY_DASHBOARD_ITEM_IDS]),
        capabilities: new Set(["admin"]),
      }),
    );

    expect(folded.canSee({ id: AMPLIFY_NEW_POST_ITEM_ID })).toBe(true);
    // Held back by the adapter even though this caller holds the admin capability.
    expect(folded.canSee({ id: AMPLIFY_CURRENT_POSTS_ITEM_ID })).toBe(false);
    for (const id of AMPLIFY_DASHBOARD_ITEM_IDS) expect(folded.canSee({ id })).toBe(false);
  });

  it("holds the Amplify rows back while the adapter is resolving", () => {
    const folded = foldVisibility(
      [adapter({ name: "amplify", canSee: () => false, resolving: true })],
      shell({
        perspectiveKey: "amplify",
        sectionIds: new Set([AMPLIFY_NEW_POST_ITEM_ID]),
      }),
    );

    expect(folded.resolving).toBe(true);
    expect(folded.canSee({ id: AMPLIFY_NEW_POST_ITEM_ID })).toBe(false);
  });

  it("leaves My points & Coins open to every employee, like Celebrate", () => {
    const claim = claimOf("amplify");
    expect(claim.kind === "sections" && claim.ids.has(AMPLIFY_MY_POINTS_ITEM_ID)).toBe(false);
    const folded = foldVisibility(
      [adapter({ name: "amplify", canSee: () => false })],
      shell({ perspectiveKey: "amplify", sectionIds: new Set([AMPLIFY_MY_POINTS_ITEM_ID]) }),
    );
    expect(folded.canSee({ id: AMPLIFY_MY_POINTS_ITEM_ID })).toBe(true);
  });

  // The PO screens declare no `requires`; without the Amplify claim they would fall to the open default.
  it("claims the PO team's rows, so they stay hidden unless the Amplify gate allows them", () => {
    const poIds = [AMPLIFY_POINTS_ITEM_ID];
    const claim = claimOf("amplify");
    for (const id of poIds) expect(claim.kind === "sections" && claim.ids.has(id)).toBe(true);

    const folded = foldVisibility(
      [adapter({ name: "amplify", canSee: (id) => id === AMPLIFY_POINTS_ITEM_ID })],
      shell({ perspectiveKey: "amplify", sectionIds: new Set(poIds), capabilities: new Set(["admin"]) }),
    );
    expect(folded.canSee({ id: AMPLIFY_POINTS_ITEM_ID })).toBe(true);

    // Asked from another perspective, where the Amplify adapter is not in play: still hidden.
    const elsewhere = foldVisibility([], shell({ perspectiveKey: "me", sectionIds: new Set(poIds) }));
    for (const id of poIds) expect(elsewhere.canSee({ id })).toBe(false);
  });

  it("hides a claimed section when its adapter is not in play", () => {
    const folded = foldVisibility(
      claimsForPerspective("finance").map((name) => adapter({ name, canSee: () => true })),
      shell({
        perspectiveKey: "finance",
        sectionIds: new Set([PROMOTION_LEAD_PORTAL_ITEM_ID]),
        capabilities: new Set(),
      }),
    );

    expect(folded.canSee({ id: PROMOTION_LEAD_PORTAL_ITEM_ID })).toBe(false);
  });

  it("fails the authoring check when two adapters claim one section", () => {
    const overlapped = [
      adapter({ name: "finance", claim: { kind: "sections", ids: new Set(["shared"]) } }),
      adapter({ name: "due-diligence", claim: { kind: "sections", ids: new Set(["shared"]) } }),
    ];
    const overlappedShell = shell({ sectionIds: new Set(["shared"]) });

    expect(claimConflicts(overlapped, overlappedShell)).toEqual([
      "shared is claimed by finance and due-diligence",
    ]);
  });

  it("waits on the employee record, and names that failure ahead of an adapter failure", () => {
    const retryEmployeeRecord = vi.fn();
    const retryAdapter = vi.fn();
    const folded = foldVisibility(
      [adapter({ name: "sales", error: "sales", retry: retryAdapter })],
      shell({
        employeeRecordResolving: true,
        employeeRecordFailed: true,
        employeeRecordError: "record",
        retryEmployeeRecord,
      }),
    );

    expect(folded.resolving).toBe(true);
    expect(folded.failed).toBe(true);
    expect(folded.error).toBe("record");
    folded.retry();
    expect(retryEmployeeRecord).toHaveBeenCalledOnce();
    expect(retryAdapter).toHaveBeenCalledOnce();
  });

  it("names the first failed adapter, and retries every failed adapter", () => {
    const retrySales = vi.fn();
    const retrySubscriptions = vi.fn();
    const folded = foldVisibility(
      [
        adapter({ name: "sales", error: "sales", retry: retrySales }),
        adapter({ name: "subscriptions", error: "subscriptions", retry: retrySubscriptions }),
      ],
      shell(),
    );

    expect(folded.error).toBe("sales");
    folded.retry();
    expect(retrySales).toHaveBeenCalledOnce();
    expect(retrySubscriptions).toHaveBeenCalledOnce();
  });

  it("does not treat a feature that folds failure into not-allowed as a landing failure", () => {
    const folded = foldVisibility([adapter({ name: "finance", canSee: () => false })], shell());

    expect(folded.failed).toBe(false);
    expect(folded.canSee({ id: "claim-approval" })).toBe(false);
  });

  // THE bug this exists for: a finance item already decided must not stay
  // unreachable behind a backend it never read. `resolving: true` on the
  // adapter itself (e.g. CC still pending) must not leak into `sectionAnswered`
  // for an item `answered` says is already settled (e.g. finance-overview,
  // decided by OPD alone).
  describe("sectionAnswered", () => {
    it("falls back to !resolving when the adapter provides no answered override", () => {
      const folded = foldVisibility(
        [adapter({ name: "sales", resolving: true })],
        shell({ perspectiveKey: "sales", sectionIds: new Set(["sales-meetings"]) }),
      );

      expect(folded.sectionAnswered({ id: "sales-meetings" })).toBe(false);
    });

    it("defers to the adapter's own per-item answered when the aggregate is still resolving", () => {
      const answered = vi.fn((id: string) => id === "finance-overview");
      const folded = foldVisibility(
        [adapter({ name: "finance", resolving: true, answered })],
        shell({ perspectiveKey: "finance", sectionIds: new Set(["finance-overview", "claim-approval"]) }),
      );

      expect(folded.sectionAnswered({ id: "finance-overview" })).toBe(true);
      expect(folded.sectionAnswered({ id: "claim-approval" })).toBe(false);
      expect(answered).toHaveBeenCalledWith("finance-overview");
    });

    it("is true for a section no adapter claims, same as canSee's open default", () => {
      const folded = foldVisibility([], shell({ sectionIds: new Set(["open-section"]) }));
      expect(folded.sectionAnswered({ id: "open-section" })).toBe(true);
    });

    it("is false while the employee record is resolving, even for an adapter that has already answered", () => {
      const folded = foldVisibility(
        [adapter({ name: "finance", resolving: false, answered: () => true })],
        shell({
          perspectiveKey: "finance",
          sectionIds: new Set(["finance-overview"]),
          employeeRecordResolving: true,
        }),
      );

      expect(folded.sectionAnswered({ id: "finance-overview" })).toBe(false);
    });
  });
});

describe("claimsForPerspective", () => {
  // Each test sets the preview flags it needs; whatever it did, the page's own config comes back for the next test.
  let previous: Window["config"];
  beforeEach(() => {
    previous = window.config;
  });
  afterEach(() => {
    window.config = previous;
  });

  it("includes Finance MIS on Finance with no preview config", () => {
    window.config = { ...(previous ?? {}), ONE_WSO2_PREVIEW_FEATURES: {} } as Window["config"];
    expect(claimsForPerspective("finance")).toContain("mis");
    expect(claimsForPerspective("me")).not.toContain("mis");
  });

  it("asks the Swag Store admin gate on People Ops only while the store is switched on", () => {
    window.config = { ...(previous ?? {}), ONE_WSO2_PREVIEW_FEATURES: { swagStore: true } } as Window["config"];
    expect(claimsForPerspective("people")).toContain("swag-store-admin");
    expect(claimsForPerspective("me")).not.toContain("swag-store-admin");
    window.config = { ...(previous ?? {}), ONE_WSO2_PREVIEW_FEATURES: {} } as Window["config"];
    expect(claimsForPerspective("people")).not.toContain("swag-store-admin");
  });

  it("claims the Swag Store admin group and every one of its rows", () => {
    const claim = claimOf("swag-store-admin");
    expect(claim.kind).toBe("sections");
    if (claim.kind === "sections") {
      expect([...claim.ids]).toEqual(expect.arrayContaining(["swag-store-admin", "swag-store-admin-dashboard"]));
    }
  });

  it("asks the Rewards admin gate on People Ops only while Rewards is switched on", () => {
    window.config = { ...(previous ?? {}), ONE_WSO2_PREVIEW_FEATURES: { rewards: true } } as Window["config"];
    expect(claimsForPerspective("people")).toContain("rewards-admin");
    expect(claimsForPerspective("me")).not.toContain("rewards-admin");
    window.config = { ...(previous ?? {}), ONE_WSO2_PREVIEW_FEATURES: {} } as Window["config"];
    expect(claimsForPerspective("people")).not.toContain("rewards-admin");
  });

  it("claims the Rewards admin group and every one of its rows", () => {
    const claim = claimOf("rewards-admin");
    expect(claim.kind).toBe("sections");
    if (claim.kind === "sections") {
      expect([...claim.ids]).toEqual(
        expect.arrayContaining(["rewards-admin", "rewards-admin-approvals", "rewards-admin-catalog"]),
      );
    }
  });

  it("includes promotion on People Ops and Me", () => {
    expect(claimsForPerspective("people")).toContain("promotion");
    expect(claimsForPerspective("me")).toContain("promotion");
    expect(claimsForPerspective("finance")).not.toContain("promotion");
  });

  it("puts the claiming adapter in play for every section of each real perspective", () => {
    const names = [
      "par",
      "marketing",
      "due-diligence",
      "finance",
      "mis",
      "leave",
      "banking",
      "banking-admin",
      "infra",
      "sales",
      "promotion",
      "security",
      "umt",
      "subscriptions",
      "swag-store-admin",
      "rewards-admin",
    ] as const;
    for (const perspective of PERSPECTIVES) {
      const sectionIds = sectionIdsIn(perspective.sections ?? []);
      const inPlay = new Set(claimsForPerspective(perspective.key));
      for (const id of sectionIds) {
        for (const name of names) {
          const claim = claimOf(name);
          const covers =
            claim.kind === "sections"
              ? claim.ids.has(id)
              : claim.key === perspective.key && sectionIds.has(id);
          if (covers) expect(inPlay.has(name), `${perspective.key} ${id} claimed by ${name}`).toBe(true);
        }
      }
    }
  });

  // UMT's rows sit in Engineering, so UMT's gate must be in play there or
  // every UMT row is hidden.
  it("covers Engineering with UMT, which is not a perspective of its own", () => {
    expect(PERSPECTIVES.map((perspective) => perspective.key)).not.toContain("umt");
    const engineering = PERSPECTIVES.find((perspective) => perspective.key === "engineering");
    expect(sectionIdsIn(engineering?.sections ?? []).has("umt-products")).toBe(true);
    expect(claimsForPerspective("engineering")).toEqual(expect.arrayContaining(["engineering", "umt"]));
  });

  it("covers infra and promotion", () => {
    expect(PERSPECTIVES.map((perspective) => perspective.key)).toEqual(
      expect.arrayContaining(["infra", "engineering"]),
    );
    const people = PERSPECTIVES.find((perspective) => perspective.key === "people");
    expect(sectionIdsIn(people?.sections ?? []).has("promotion-lead-portal")).toBe(true);
    expect(claimsForPerspective("people")).toContain("promotion");

    const names = [
      "par",
      "marketing",
      "due-diligence",
      "finance",
      "mis",
      "leave",
      "banking",
      "banking-admin",
      "infra",
      "sales",
      "promotion",
      "security",
      "umt",
      "subscriptions",
      "engineering",
    ] as const;
    for (const perspective of PERSPECTIVES) {
      const sectionIds = sectionIdsIn(perspective.sections ?? []);
      const inPlay = new Set(claimsForPerspective(perspective.key));
      for (const id of sectionIds) {
        for (const name of names) {
          const claim = claimOf(name);
          const covers =
            claim.kind === "sections"
              ? claim.ids.has(id)
              : claim.key === perspective.key && sectionIds.has(id);
          if (covers) expect(inPlay.has(name), `${perspective.key} ${id} claimed by ${name}`).toBe(true);
        }
      }
      const adapters = claimsForPerspective(perspective.key).map((name) => adapter({ name }));
      expect(claimConflicts(adapters, shell({ perspectiveKey: perspective.key, sectionIds })), perspective.key).toEqual(
        [],
      );
    }
  });

  it("gives every real perspective a single owner per section", () => {
    const keys = new Set<string>([
      ...PERSPECTIVES.map((perspective) => perspective.key),
      "people",
      "me",
      "finance",
      "legal",
      "marketing",
      "sales",
      "security",
      "infra",
      "engineering",
    ]);

    for (const key of keys) {
      const perspective = PERSPECTIVES.find((candidate) => candidate.key === key);
      const sectionIds = sectionIdsIn(perspective?.sections ?? []);
      const adapters = claimsForPerspective(key).map((name) => adapter({ name }));
      expect(claimConflicts(adapters, shell({ perspectiveKey: key, sectionIds })), key).toEqual([]);
    }
  });

  it("claims Marketing Ops as a whole perspective", () => {
    expect(claimOf("marketing")).toEqual({ kind: "perspective", key: "marketing" });
  });
});

describe("claimOf", () => {
  it("is exhaustive", () => {
    const names: AdapterName[] = [
      "par",
      "marketing",
      "due-diligence",
      "finance",
      "mis",
      "leave",
      "banking",
      "banking-admin",
      "infra",
      "sales",
      "promotion",
      "security",
      "umt",
      "subscriptions",
      "engineering",
    ];
    for (const name of names) {
      expect(claimOf(name)).toBeTruthy();
    }
  });
});
