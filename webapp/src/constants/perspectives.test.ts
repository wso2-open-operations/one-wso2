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
import { activeItemId } from "@components/side-rail/railActive";

// Several perspectives and rail groups are behind preview flags, so the
// registry depends on `window.config` and has to be imported fresh per state
// rather than once at the top of the file.
type Perspectives = typeof import("./perspectives");

async function load(
  preview: {
    quickquote?: boolean | "preview";
    nda?: boolean;
    flightDeck?: boolean | "preview";
    salesDashboard?: boolean | "preview";
  } = {},
): Promise<Perspectives> {
  vi.resetModules();
  window.config = {
    ...(window.config ?? {}),
    ONE_WSO2_PREVIEW_FEATURES: preview,
  } as Window["config"];
  return import("./perspectives");
}

const originalConfig = window.config;
beforeEach(() => vi.resetModules());
afterEach(() => {
  window.config = originalConfig;
});

const keys = (perspectives: readonly { key: string }[]) => perspectives.map((p) => p.key);

// Finance MIS shipped out of preview. The ARR Dashboard and Portfolio are
// part of Finance with no preview config, which is what production looks like.
// Quarterly and Monthly stay routes of the dashboard, not rows of their own.
describe("Finance MIS's rail entries", () => {
  const misIdsIn = (perspectives: Perspectives) =>
    (perspectives.findPerspectiveByKey("finance")?.sections ?? [])
      .flatMap((section) => [section, ...(section.children ?? [])])
      .map((section) => section.id)
      .filter((id) => id.startsWith("mis-"));

  it("are present with no preview flags set", async () => {
    expect(misIdsIn(await load({}))).toEqual(["mis-arr-build", "mis-analysis", "mis-top-line"]);
  });
});

// PAR shipped out of preview once the Lead Portal, Admin Portal, Report
// Chain and F2F all followed the Employee Portal over. Its rail entry is
// unconditional now, so there's nothing left to gate-test here.
describe("PAR's People Ops rail entry", () => {
  it("is always present", async () => {
    const { PEOPLE_OPS_SECTIONS } = await load();
    expect(PEOPLE_OPS_SECTIONS.map((s) => s.id)).toContain("people-par");
  });

  it("leaves the sections that are not gated alone", async () => {
    const { PEOPLE_OPS_SECTIONS } = await load();
    expect(PEOPLE_OPS_SECTIONS.map((s) => s.id)).toContain("people-org-chart");
  });
});

// Sales shipped out of preview: its entry is unconditional now, so it must be
// there with no flags set at all -- which is exactly what production's config
// looks like.
describe("the Sales perspective", () => {
  it("is present, built and routable with no preview flags set", async () => {
    const {
      PERSPECTIVES,
      FUNCTIONAL_PERSPECTIVES,
      reachablePerspectives,
      findPerspectiveByKey,
      findPerspectiveByPath,
    } = await load();
    expect(keys(PERSPECTIVES)).toContain("sales");
    expect(keys(FUNCTIONAL_PERSPECTIVES)).toContain("sales");
    expect(keys(reachablePerspectives())).toContain("sales");
    expect(findPerspectiveByKey("sales")?.path).toBe("/sales");
    expect(findPerspectiveByPath("/sales")?.key).toBe("sales");
  });

  it("brings its rail, not just the tile", async () => {
    // The rail is what a deep link lands beside.
    const { findPerspectiveByKey } = await load();
    expect(findPerspectiveByKey("sales")?.sections?.map((section) => section.id)).toContain("sales-echo");
  });

  // Opportunities is the first row, where Sales lands; Echo is a group of Calls and, for
  // admins, Stats.
  it("puts Opportunities first, then Echo as a group with Calls and Stats inside it", async () => {
    const { findPerspectiveByKey } = await load();
    const sections = findPerspectiveByKey("sales")?.sections ?? [];
    expect(sections[0]).toMatchObject({ id: "sales-deals", label: "Opportunities", path: "/sales/deals" });
    expect(sections[0]?.children).toBeUndefined();
    const echo = sections.find((s) => s.id === "sales-echo");
    expect(echo?.label).toBe("Echo");
    expect(echo?.alwaysGroup).toBe(true);
    expect(echo?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["sales-meetings", "Calls", "/sales/meetings"],
      ["sales-echo-stats", "Stats", "/sales/echo-stats"],
    ]);
  });
});

// CadO2 lands behind its own flag, as a whole, inside the Sales perspective.
describe("Procurement's rail entries", () => {
  it("are one Procurement entry under Me", async () => {
    const entry = (await load({}))
      .findPerspectiveByKey("me")
      ?.sections?.find((s) => s.id === "sec-app-procurement");
    expect(entry?.label).toBe("Procurement");
    expect(entry?.children?.map((c) => [c.label, c.path, c.requires])).toEqual([
      ["Procurement", "/me/procurement", undefined],
    ]);
  });
});

describe("the Procurement perspective", () => {
  it("is a perspective of its own, with the team's queue", async () => {
    const perspective = (await load({})).findPerspectiveByKey("procurement");
    expect(perspective).toMatchObject({ label: "Procurement", path: "/procurement", externallyGated: true, forwardsToFirstItem: true });
    expect(perspective?.sections?.flatMap((s) => s.children ?? []).map((c) => [c.label, c.path])).toEqual([
      ["Requests", "/procurement/requests"],
      ["Approvals", "/procurement/approvals"],
      ["Settings", "/procurement/settings"],
    ]);
  });
});

describe("Echo's Stats rail entry", () => {
  // Admin-only is decided by useSalesRailGate, which only sees the ids the Sales adapter claims.
  it("is decided by the Sales gate", async () => {
    const { SALES_ITEM_IDS, SALES_ECHO_STATS_ITEM_ID } = await load({});
    expect(SALES_ECHO_STATS_ITEM_ID).toBe("sales-echo-stats");
    expect(SALES_ITEM_IDS.has(SALES_ECHO_STATS_ITEM_ID)).toBe(true);
  });
});

describe("CadO2's rail entries", () => {
  const salesIdsIn = (perspectives: Perspectives) =>
    (perspectives.findPerspectiveByKey("sales")?.sections ?? [])
      .flatMap((section) => [section, ...(section.children ?? [])])
      .map((section) => section.id);

  it("are a CadO2 group under Sales once the flag is on", async () => {
    const perspectives = await load({ quickquote: true });
    const group = perspectives.findPerspectiveByKey("sales")?.sections?.find((s) => s.id === "sec-app-cado2");
    expect(group?.label).toBe("QuickQuote");
    expect(group?.alwaysGroup).toBe(true);
    expect(group?.children?.map((c) => [c.label, c.path])).toEqual([
      ["Quotes", "/sales/quickquote/quotes"],
      ["Deal Desk", "/sales/quickquote/desk"], // D130
      ["My Approvals", "/sales/quickquote/approvals"],
      ["Insights", "/sales/quickquote/insights/operations"],
      ["Admin", "/sales/quickquote/admin"],
    ]);
  });

  it("are gone when the flag is off, or never mentioned", async () => {
    for (const preview of [{ quickquote: false }, {}]) {
      expect(salesIdsIn(await load(preview))).toEqual([
        "sales-deals",
        "sales-echo",
        "sales-meetings",
        "sales-echo-stats",
        "sales-pitstop",
        "sales-library",
      ]);
    }
  });

  it("never join the Echo gate's ids", async () => {
    const { SALES_ITEM_IDS } = await load({ quickquote: true });
    // Opportunities and Echo are the Sales rows gated through ONE_WSO2_REVOPS_BACKEND_URL;
    // nothing of CadO2's joins them.
    expect([...SALES_ITEM_IDS]).toEqual(["sales-deals", "sales-echo", "sales-meetings", "sales-echo-stats", "sales-trackers"]);
  });
});

describe("the Ask Sales rail entry", () => {
  const salesIdsIn = (perspectives: Perspectives) =>
    (perspectives.findPerspectiveByKey("sales")?.sections ?? []).map((section) => section.id);

  it("is an Ask Sales row in a Sales Pitstop group, after Echo, with no preview flags set", async () => {
    const perspectives = await load({});
    const group = perspectives.findPerspectiveByKey("sales")?.sections?.find((s) => s.id === "sales-pitstop");
    expect(group?.label).toBe("Sales Pitstop");
    expect(group?.alwaysGroup).toBe(true);
    expect(group?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["sales-library", "Ask Sales", "/sales/library"],
    ]);
    expect(salesIdsIn(perspectives)).toEqual(["sales-deals", "sales-echo", "sales-pitstop"]);
  });

  it("carries the Choreo Labs mark, not the Flight Deck mark, while Flight Deck is off", async () => {
    for (const preview of [{ flightDeck: false }, {}]) {
      const group = (await load(preview)).findPerspectiveByKey("sales")?.sections?.find((s) => s.id === "sales-pitstop");
      expect(group?.icon?.name).toBe("ChoreoLabsLogoIcon");
    }
  });

  it("stays the same when Flight Deck is switched off or never mentioned", async () => {
    for (const preview of [{ flightDeck: false }, {}]) {
      expect(salesIdsIn(await load(preview))).toEqual(["sales-deals", "sales-echo", "sales-pitstop"]);
    }
  });

  it("sits before CadO2 when its flag is on", async () => {
    expect(salesIdsIn(await load({ quickquote: true }))).toEqual([
      "sales-deals",
      "sales-echo",
      "sales-pitstop",
      "sec-app-cado2",
    ]);
  });

  it("is not affected by the other preview flags being off", async () => {
    expect(salesIdsIn(await load({ quickquote: false }))).toEqual(["sales-deals", "sales-echo", "sales-pitstop"]);
  });

  it("never joins the Echo gate's ids", async () => {
    const { SALES_ITEM_IDS } = await load({});
    // Opportunities and Echo are gated through ONE_WSO2_REVOPS_BACKEND_URL; the Library is decided by its own backend.
    expect([...SALES_ITEM_IDS]).toEqual(["sales-deals", "sales-echo", "sales-meetings", "sales-echo-stats", "sales-trackers"]);
  });
});

describe("Flight Deck in the Sales rail, behind its flag", () => {
  const salesIdsIn = (perspectives: Perspectives) =>
    (perspectives.findPerspectiveByKey("sales")?.sections ?? []).map((section) => section.id);

  it("replaces the Sales Pitstop group with a Flight Deck group of Home, Library and AI Wingman, and an Admin Panel group after it", async () => {
    const perspectives = await load({ flightDeck: true });
    expect(salesIdsIn(perspectives)).toEqual(["sales-deals", "sales-echo", "sales-flight-deck", "sales-admin-panel"]);
    const sections = perspectives.findPerspectiveByKey("sales")?.sections ?? [];
    const group = sections.find((s) => s.id === "sales-flight-deck");
    expect(group?.label).toBe("Flight Deck");
    expect(group?.icon?.name).toBe("SalesFlightDeckLogoIcon");
    expect(group?.alwaysGroup).toBe(true);
    expect(group?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["sales-flight-deck-home", "Home", "/sales/flight-deck"],
      ["sales-flight-deck-library", "Library", "/sales/flight-deck/library"],
      ["sales-library", "AI Wingman", "/sales/flight-deck/search"],
    ]);
    const admin = sections.find((s) => s.id === "sales-admin-panel");
    expect(admin?.label).toBe("Admin Panel");
    expect(admin?.alwaysGroup).toBe(true);
    expect(admin?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["sales-admin-panel-editor", "Flight Deck Editor", "/sales/admin-panel/flight-deck-editor"],
      ["sales-admin-panel-search-index", "Smart Search Index", "/sales/admin-panel/smart-search-index"],
      ["sales-admin-panel-insights", "Insights", "/sales/admin-panel/insights"],
    ]);
  });

  it("lights the Library row, not Home, on the Library and on every page inside it", async () => {
    const sections = (await load({ flightDeck: true })).findPerspectiveByKey("sales")?.sections ?? [];
    const lit = (pathname: string) => activeItemId({ sections, pathname, overviewPath: "/sales", overviewId: "overview" });
    expect(lit("/sales/flight-deck")).toBe("sales-flight-deck-home");
    expect(lit("/sales/flight-deck/library")).toBe("sales-flight-deck-library");
    expect(lit("/sales/flight-deck/library/page")).toBe("sales-flight-deck-library");
    expect(lit("/sales/flight-deck/search")).toBe("sales-library");
  });

  it("sits before CadO2 when that flag is on too, and never joins the Echo gate's ids", async () => {
    const perspectives = await load({ flightDeck: true, quickquote: true });
    expect(salesIdsIn(perspectives)).toEqual(["sales-deals", "sales-echo", "sales-flight-deck", "sales-admin-panel", "sec-app-cado2"]);
    expect([...perspectives.SALES_ITEM_IDS]).toEqual(["sales-deals", "sales-echo", "sales-meetings", "sales-echo-stats", "sales-trackers"]);
  });
});

// The Sales rail has one shape per combination of its two flags. With both off it is what it was
// before either existed.
describe("The Sales rail across the `flightDeck` and `salesDashboard` flags", () => {
  const sectionsOf = (perspectives: Perspectives) => perspectives.findPerspectiveByKey("sales")?.sections ?? [];
  const idsOf = (perspectives: Perspectives) => sectionsOf(perspectives).map((section) => section.id);

  it("is unchanged with both flags off, or with the dashboard flag false or never mentioned", async () => {
    for (const preview of [{}, { salesDashboard: false }, { flightDeck: false, salesDashboard: false }]) {
      const perspectives = await load(preview);
      expect(idsOf(perspectives)).toEqual(["sales-deals", "sales-echo", "sales-pitstop"]);
      const paths = sectionsOf(perspectives).flatMap((section) => [section.path, ...(section.children ?? []).map((c) => c.path)]);
      expect(paths).not.toContain("/sales/overview");
      expect([...perspectives.SALES_ITEM_IDS]).toEqual(["sales-deals", "sales-echo", "sales-meetings", "sales-echo-stats", "sales-trackers"]);
    }
  });

  it("with only `flightDeck` on keeps Opportunities and Echo, as before the dashboard", async () => {
    expect(idsOf(await load({ flightDeck: true }))).toEqual([
      "sales-deals",
      "sales-echo",
      "sales-flight-deck",
      "sales-admin-panel",
    ]);
  });

  it("with only `salesDashboard` on opens on the Overview, then Opportunities, Echo, then the Sales Pitstop group", async () => {
    const perspectives = await load({ salesDashboard: true });
    expect(idsOf(perspectives)).toEqual(["sales-dashboard", "sales-deals", "sales-echo", "sales-pitstop"]);
    const dashboard = sectionsOf(perspectives)[0];
    expect([dashboard.label, dashboard.path]).toEqual(["Overview", "/sales/overview"]);
    expect(dashboard.children).toBeUndefined();
    // Sales forwards to its first visible row, so with the flag on that is the Overview.
    expect(perspectives.findPerspectiveByKey("sales")?.forwardsToFirstItem).toBe(true);
  });

  it("with both on is Overview, Opportunities, Echo, Flight Deck, then QuickQuote", async () => {
    expect(idsOf(await load({ flightDeck: true, salesDashboard: true, quickquote: true }))).toEqual([
      "sales-dashboard",
      "sales-deals",
      "sales-echo",
      "sales-flight-deck",
      "sec-app-cado2",
    ]);
  });

  it("keeps Opportunities as a row of its own and Calls and Insights in Echo, with the ids they always had", async () => {
    const sections = sectionsOf(await load({ salesDashboard: true }));
    expect(sections.find((s) => s.id === "sales-deals")).toMatchObject({ label: "Opportunities", path: "/sales/deals" });
    const echo = sections.find((s) => s.id === "sales-echo");
    expect(echo?.label).toBe("Echo");
    expect(echo?.alwaysGroup).toBe(true);
    expect(echo?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["sales-meetings", "Calls", "/sales/meetings"],
      ["sales-echo-stats", "Insights", "/sales/echo-stats"],
    ]);
  });

  it("puts Home, Library, AI Wingman, Insights and Admin in Flight Deck, with no Admin Panel group", async () => {
    const sections = sectionsOf(await load({ flightDeck: true, salesDashboard: true }));
    expect(sections.find((s) => s.id === "sales-admin-panel")).toBeUndefined();
    const group = sections.find((s) => s.id === "sales-flight-deck");
    expect(group?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["sales-flight-deck-home", "Home", "/sales/flight-deck"],
      ["sales-flight-deck-library", "Library", "/sales/flight-deck/library"],
      ["sales-library", "AI Wingman", "/sales/flight-deck/search"],
      ["sales-admin-panel-insights", "Insights", "/sales/admin-panel/insights"],
      ["sales-admin-panel-admin", "Admin", "/sales/admin-panel"],
    ]);
  });

  it("lights Admin on both admin screens and Insights on its own", async () => {
    const sections = sectionsOf(await load({ flightDeck: true, salesDashboard: true }));
    const lit = (pathname: string) => activeItemId({ sections, pathname, overviewPath: "/sales", overviewId: "overview" });
    expect(lit("/sales/admin-panel/flight-deck-editor")).toBe("sales-admin-panel-admin");
    expect(lit("/sales/admin-panel/smart-search-index")).toBe("sales-admin-panel-admin");
    expect(lit("/sales/admin-panel/insights")).toBe("sales-admin-panel-insights");
  });

  it("gates Opportunities and Echo through the Sales gate whichever shape the rail has, and leaves the Overview to nobody's gate", async () => {
    const { SALES_ITEM_IDS } = await load({ salesDashboard: true, flightDeck: true, quickquote: true });
    expect([...SALES_ITEM_IDS]).toEqual(["sales-deals", "sales-echo", "sales-meetings", "sales-echo-stats", "sales-trackers"]);
    expect(SALES_ITEM_IDS.has("sales-dashboard")).toBe(false);
    expect(SALES_ITEM_IDS.has("sales-flight-deck")).toBe(false);
  });

  it("lights the Overview on its own address and Opportunities on a deal, not the other way round", async () => {
    const sections = sectionsOf(await load({ salesDashboard: true }));
    const lit = (pathname: string) => activeItemId({ sections, pathname, overviewPath: "/sales", overviewId: "overview" });
    expect(lit("/sales/overview")).toBe("sales-dashboard");
    expect(lit("/sales/deals")).toBe("sales-deals");
    expect(lit("/sales/deals/006A")).toBe("sales-deals");
    expect(lit("/sales/meetings/12")).toBe("sales-meetings");
    expect(lit("/sales/echo-stats")).toBe("sales-echo-stats");
  });

  it("sits before CadO2 when that flag is on too", async () => {
    expect(idsOf(await load({ salesDashboard: true, quickquote: true }))).toEqual([
      "sales-dashboard",
      "sales-deals",
      "sales-echo",
      "sales-pitstop",
      "sec-app-cado2",
    ]);
  });
});

describe("The Sales rail with a flag set to \"preview\"", () => {
  type Membership = "member" | "non-member" | "unresolved";

  /** The registry, with the signed-in person's Sales preview membership recorded. */
  async function loadAs(preview: Parameters<typeof load>[0], membership: Membership) {
    const perspectives = await load(preview);
    const store = await import("@config/salesPreview");
    store.setSalesPreviewMembership(membership === "unresolved" ? null : { sub: "user-1", member: membership === "member" });
    return { perspectives, store };
  }
  const allIdsOf = (perspectives: Perspectives) =>
    (perspectives.findPerspectiveByKey("sales")?.sections ?? []).flatMap((s) => [s.id, ...(s.children ?? []).map((c) => c.id)]);

  it("shows the Overview to a member of the preview group", async () => {
    const { perspectives } = await loadAs({ salesDashboard: "preview" }, "member");
    expect(allIdsOf(perspectives)[0]).toBe("sales-dashboard");
  });

  it.each<Membership>(["non-member", "unresolved"])("keeps the rail as it was for a %s", async (membership) => {
    const { perspectives } = await loadAs({ salesDashboard: "preview", flightDeck: "preview" }, membership);
    expect(perspectives.findPerspectiveByKey("sales")?.sections?.map((s) => s.id)).toEqual([
      "sales-deals",
      "sales-echo",
      "sales-pitstop",
    ]);
  });

  it("follows the membership once it is known, without reloading the registry", async () => {
    const { perspectives, store } = await loadAs({ flightDeck: "preview" }, "unresolved");
    expect(allIdsOf(perspectives)).not.toContain("sales-flight-deck");
    store.setSalesPreviewMembership({ sub: "user-1", member: true });
    expect(allIdsOf(perspectives)).toContain("sales-flight-deck");
    expect(allIdsOf(perspectives)).not.toContain("sales-pitstop");
  });

  it("keeps one array per combination of flags, so the rail is not rebuilt on every render", async () => {
    const { perspectives } = await loadAs({ flightDeck: "preview" }, "member");
    const sales = perspectives.findPerspectiveByKey("sales");
    expect(sales?.sections).toBe(sales?.sections);
  });

  // The badge map and the rail must agree, in both directions. For each feature: what its flag adds
  // to the rail (the member's rail minus the non-member's), less the rows inside a group the table
  // lists by its own id, is exactly its railIds. So a row that appears only with the flag on but is
  // missing from the table fails, and so does a table entry the rail never shows.
  it("has, for every Sales preview feature, exactly the rail ids its flag adds in SALES_PREVIEW_SURFACES", async () => {
    const { SALES_PREVIEW_SURFACES } = await import("@components/preview-badge/salesPreviewSurfaces");
    const features = Object.keys(SALES_PREVIEW_SURFACES) as (keyof typeof SALES_PREVIEW_SURFACES)[];
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) {
      const member = await loadAs({ [feature]: "preview" }, "member");
      const outsider = await loadAs({ [feature]: "preview" }, "non-member");
      const railIds = SALES_PREVIEW_SURFACES[feature].railIds;

      const outsiderIds = new Set(allIdsOf(outsider.perspectives));
      const added = allIdsOf(member.perspectives).filter((id) => !outsiderIds.has(id));
      const sections = member.perspectives.findPerspectiveByKey("sales")?.sections ?? [];
      const insideListedGroups = new Set(
        sections.filter((s) => railIds.includes(s.id)).flatMap((s) => (s.children ?? []).map((c) => c.id)),
      );
      const top = added.filter((id) => !insideListedGroups.has(id));
      expect([...top].sort(), feature).toEqual([...railIds].sort());
    }
  });

  it("builds a different Sales rail when any flag that has rail rows flips", async () => {
    const { SALES_PREVIEW_SURFACES } = await import("@components/preview-badge/salesPreviewSurfaces");
    const features = (Object.keys(SALES_PREVIEW_SURFACES) as (keyof typeof SALES_PREVIEW_SURFACES)[]).filter(
      (feature) => SALES_PREVIEW_SURFACES[feature].railIds.length > 0,
    );
    expect(features.length).toBeGreaterThan(0);
    for (const feature of features) {
      const { perspectives, store } = await loadAs({ [feature]: "preview" }, "unresolved");
      const closed = perspectives.findPerspectiveByKey("sales")?.sections;
      store.setSalesPreviewMembership({ sub: "user-1", member: true });
      const open = perspectives.findPerspectiveByKey("sales")?.sections;
      expect(open, feature).not.toBe(closed);
      // A row inside a group counts: Trackers is Echo's, not a section of its own.
      const idsOf = (sections: typeof open) =>
        (sections ?? []).flatMap((s) => [s.id, ...(s.children ?? []).map((c) => c.id)]);
      expect(idsOf(open), feature).not.toEqual(idsOf(closed));
    }
  });
});

describe("UMT inside Engineering", () => {
  const umtGroupOf = (perspectives: Perspectives) =>
    perspectives.findPerspectiveByKey("engineering")?.sections?.find((s) => s.id === "engineering-umt");

  it("is not a perspective of its own", async () => {
    const { PERSPECTIVES } = await load();
    expect(keys(PERSPECTIVES)).not.toContain("umt");
  });

  it("is a group in the Engineering rail", async () => {
    const perspectives = await load();
    const group = umtGroupOf(perspectives);
    expect(group?.label).toBe("UMT");
    expect(group?.children?.map((c) => [c.label, c.path])).toEqual([
      ["Overview", "/engineering/umt"],
      ["Updates", "/engineering/umt/updates"],
      ["Products", "/engineering/umt/products"],
      ["Release Chunks", "/engineering/umt/release-chunks"],
      ["Statistics", "/engineering/umt/statistics"],
      ["Documentation", undefined],
    ]);
    // Documentation leaves the app, so the rail marks it as opening a new tab.
    expect(group?.children?.find((c) => c.id === "umt-documentation")?.opensInNewTab).toBe(true);
    expect(perspectives.findPerspectiveByPath("/engineering/umt/updates/42")?.key).toBe("engineering");
  });

  // usePerspectiveVisibility falls through to sectionAllowed(s.requires, caps)
  // for any id not in a gate's own set — and umt-products deliberately sets no
  // `requires`, so that fallback answers "visible to everyone". Dropping this
  // id from the set would open the admin-only rail entry to every UMT user
  // with a green suite and no compile error; this fails loudly instead. See
  // useFinanceGate.test.tsx's "no longer carries the retired approval ids" for
  // the same shape of guard.
  it("keeps Product Management in the UMT admin gate set", async () => {
    const { UMT_ADMIN_ITEM_IDS } = await load();
    expect(UMT_ADMIN_ITEM_IDS.has("umt-products")).toBe(true);
  });

  // Every UMT row is decided by UMT's own roles. An id missing from this set
  // would fall back to `requires`, which none of them sets: visible to all.
  it("gates every UMT row, the group included, on UMT's roles", async () => {
    const perspectives = await load();
    const group = umtGroupOf(perspectives);
    const ids = [group?.id, ...(group?.children ?? []).map((c) => c.id)];
    expect(new Set(ids)).toEqual(perspectives.UMT_ITEM_IDS);
  });
});

describe("perspectives whose landing forwards to the first rail item", () => {
  // The flag is only meaningful on a perspective that HAS a landing route and
  // HAS rows to forward to. Set on one without sections it would mean everyone
  // sees "Nothing here for you yet", permanently, with no way to tell that
  // from a privilege problem.
  it("only ever sits on a perspective with a route and sections", async () => {
    const { PERSPECTIVES } = await load();
    const forwarding = PERSPECTIVES.filter((p) => p.forwardsToFirstItem);
    expect(forwarding.length).toBeGreaterThan(0);
    for (const p of forwarding) {
      expect(p.path, `${p.key} forwards but has no route`).toBeTruthy();
      expect(p.sections?.length, `${p.key} forwards but has no sections`).toBeTruthy();
    }
  });

  // Me's landing is the person's own profile — a page someone stops and reads,
  // so it keeps its Overview row. This fails if a later pass sweeps it up with
  // the rest.
  it("leaves Me alone", async () => {
    const { PERSPECTIVES } = await load();
    expect(PERSPECTIVES.find((p) => p.key === "me")?.forwardsToFirstItem).toBeUndefined();
  });

  describe("the Infra Portal perspective", () => {
    it("is present, built and routable with no preview flag", async () => {
      const { PERSPECTIVES, reachablePerspectives, findPerspectiveByPath } = await load();
      expect(keys(PERSPECTIVES)).toContain("infra");
      expect(keys(reachablePerspectives())).toContain("infra");
      expect(findPerspectiveByPath("/infra")?.key).toBe("infra");
      expect(findPerspectiveByPath("/infra")?.label).toBe("Digital Operations");
    });
  });

  // Engineering shipped out of preview. Download Stats is its first app. UMT
  // is the second. The waffle, favourites, and landing choices all read this
  // registry.
  describe("the Engineering perspective", () => {
    it("offers Download Stats and its six screens with no preview flags set", async () => {
      const { PERSPECTIVES, reachablePerspectives, findPerspectiveByPath } = await load();
      expect(keys(PERSPECTIVES)).toContain("engineering");
      expect(keys(reachablePerspectives())).toContain("engineering");
      const engineering = findPerspectiveByPath("/engineering");
      expect(engineering?.label).toBe("Engineering");
      const labels = (engineering?.sections ?? []).flatMap((section) => [
        section.label,
        ...(section.children ?? []).map((child) => child.label),
      ]);
      expect(labels).toContain("Download Stats");
      expect(labels).not.toContain("Product Download Stats");
      expect(labels).toContain("Overview");
      expect(labels).toContain("Downloads");
      expect(labels).toContain("Versions");
      expect(labels).toContain("Packages");
      expect(labels).toContain("Repository Stats");
      expect(labels).toContain("Admin");
    });
  });
});

// A rail row does exactly one thing when chosen: go to a page (`path`), open a
// site (`externalUrl`), or run an action (`onSelect`). Only this test stops a
// row from carrying two. SideRail hands every click, links included, to its
// `onSelect`, so a row with a `path` or an `externalUrl` and an action would
// follow its link and run the action.
describe("a rail row does one thing", () => {
  type Row = NonNullable<Perspectives["PERSPECTIVES"][number]["sections"]>[number];
  const rowsOf = (rows: readonly Row[] | undefined): Row[] =>
    (rows ?? []).flatMap((row) => [row, ...rowsOf(row.children)]);

  it.each([[true], [false]])("across every perspective, with the preview flags on = %s", async (previewOn) => {
    vi.resetModules();
    window.config = {
      ...(window.config ?? {}),
      ONE_WSO2_PREVIEW_FEATURES: previewOn
        ? { quickquote: true, nda: true }
        : {},
      // ISAC and CSM are only in the registry once their addresses are set.
      ONE_WSO2_MARKETINGOPS_ISAC_URL: "https://isac.example",
      ONE_WSO2_CSM_URL: "https://csm.example",
    } as Window["config"];
    const { PERSPECTIVES } = await import("./perspectives");

    const rows = PERSPECTIVES.flatMap((perspective) => rowsOf(perspective.sections));
    const ids = rows.map((row) => row.id);
    // Guards against this walking nothing and passing for the wrong reason.
    expect(ids).toContain("mops-isac");
    expect(ids).toContain("umt-documentation");

    const doingMoreThanOne = rows
      .filter((row) => [row.path, row.externalUrl, row.onSelect].filter((field) => field !== undefined).length > 1)
      .map((row) => row.id);
    expect(doingMoreThanOne).toEqual([]);
  });
});

// Due Diligence lives under the Legal prefix, so the URL alone selects the
// Legal rail, whichever rail the link was clicked in.
describe("Due Diligence", () => {
  it("is under /legal, so its pages open the Legal rail", async () => {
    const perspectives = await load();
    expect(perspectives.findPerspectiveByPath("/legal/due-diligence/partners")?.key).toBe("legal");
    expect(perspectives.findPerspectiveByPath("/legal/due-diligence/partners/12/finance")?.key).toBe("legal");
  });

  it("links every rail item to /legal/due-diligence", async () => {
    const { DUE_DILIGENCE_APPS } = await import("./dueDiligenceApps");
    const paths = DUE_DILIGENCE_APPS.flatMap((app) => app.items.map((item) => item.path));
    expect(paths).toEqual([
      "/legal/due-diligence/partners",
      "/legal/due-diligence/trade-references",
      "/legal/due-diligence/preferences",
    ]);
  });
});

describe("the Marketing Ops rail", () => {
  it("leads with the Marketing Calendar, then ISAC, when the calendar's preview flag is on", async () => {
    vi.resetModules();
    window.config = {
      ...(window.config ?? {}),
      ONE_WSO2_PREVIEW_FEATURES: { marketingCalendar: true },
      ONE_WSO2_MARKETINGOPS_ISAC_URL: "https://isac.example",
    } as Window["config"];
    const { PERSPECTIVES } = await import("./perspectives");

    const ids = PERSPECTIVES.find((perspective) => perspective.key === "marketing")?.sections?.map(
      (section) => section.id,
    );
    expect(ids?.slice(0, 3)).toEqual(["sec-app-marketing-calendar", "mops-isac", "sec-app-email-workbench"]);
  });

  async function marketingSections(preview: Record<string, boolean>) {
    vi.resetModules();
    window.config = {
      ...(window.config ?? {}),
      ONE_WSO2_PREVIEW_FEATURES: preview,
      ONE_WSO2_MARKETINGOPS_ISAC_URL: "https://isac.example",
    } as Window["config"];
    const { PERSPECTIVES } = await import("./perspectives");
    return PERSPECTIVES.find((perspective) => perspective.key === "marketing")?.sections ?? [];
  }

  it("keeps the outbound ISAC link, and no hosted ISAC, while the isac flag is off", async () => {
    const ids = (await marketingSections({})).map((section) => section.id);
    expect(ids).toContain("mops-isac");
    expect(ids).not.toContain("sec-app-isac");
  });

  it("swaps the outbound link for the hosted ISAC group, in the same place, when the flag is on", async () => {
    const sections = await marketingSections({ isac: true });
    const ids = sections.map((section) => section.id);
    expect(ids).not.toContain("mops-isac");
    expect(ids[0]).toBe("sec-app-isac");
    const isac = sections.find((section) => section.id === "sec-app-isac");
    expect(isac?.children?.map((child) => child.path)).toEqual([
      "/marketing-ops/isac/dashboard",
      "/marketing-ops/isac/ask",
      "/marketing-ops/isac/companies",
      "/marketing-ops/isac/leads",
      "/marketing-ops/isac/advanced-search",
      "/marketing-ops/isac/reo-leads",
      "/marketing-ops/isac/g2-intelligence",
      "/marketing-ops/isac/ingestion",
      "/marketing-ops/isac/signals",
    ]);
  });

  it("adds ISAC's admin pages to Marketing Admin, admin-only, only while the isac flag is on", async () => {
    const adminPaths = (sections: Awaited<ReturnType<typeof marketingSections>>) =>
      (sections.find((section) => section.children?.some((c) => c.path === "/marketing-ops/admin/utm"))?.children ?? []).map((c) => c.path);
    expect(adminPaths(await marketingSections({}))).not.toContain("/marketing-ops/admin/isac-data");
    const on = adminPaths(await marketingSections({ isac: true }));
    expect(on.slice(-3)).toEqual([
      "/marketing-ops/admin/isac-data",
      "/marketing-ops/admin/isac-activity",
      "/marketing-ops/admin/isac-industry-mapping",
    ]);
  });
});

describe("the Swag Store perspective", () => {
  async function loadWithStore(on: boolean): Promise<Perspectives> {
    vi.resetModules();
    window.config = {
      ...(window.config ?? {}),
      ONE_WSO2_PREVIEW_FEATURES: on ? { swagStore: true } : {},
    } as Window["config"];
    return import("./perspectives");
  }

  it("is absent while its preview flag is off, so /store opens no rail", async () => {
    const perspectives = await loadWithStore(false);
    expect(perspectives.findPerspectiveByKey("store")).toBeUndefined();
    expect(perspectives.findPerspectiveByPath("/store")).toBeUndefined();
  });

  it("is reachable at /store with the Shop row first once the flag is on", async () => {
    const perspectives = await loadWithStore(true);
    const store = perspectives.findPerspectiveByKey("store");
    expect(store?.path).toBe("/store");
    expect(perspectives.reachablePerspectives().map((p) => p.key)).toContain("store");
    expect(store?.sections?.[0]).toMatchObject({ id: "swag-store-shop", label: "Shop", path: "/store" });
  });

  it("puts the store's admin group in People Ops only while the flag is on", async () => {
    const off = await loadWithStore(false);
    expect(off.findPerspectiveByKey("people")?.sections?.some((s) => s.id === "swag-store-admin")).toBe(false);

    const on = await loadWithStore(true);
    const people = on.findPerspectiveByKey("people");
    const group = people?.sections?.find((s) => s.id === "swag-store-admin");
    expect(group).toMatchObject({ label: "Swag Store", alwaysGroup: true });
    expect(group?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["swag-store-admin-dashboard", "Dashboard", "/people-ops/swag-store/dashboard"],
      ["swag-store-admin-orders", "Orders", "/people-ops/swag-store/orders"],
      ["swag-store-admin-products", "Products", "/people-ops/swag-store/products"],
      ["swag-store-admin-demand", "Demand", "/people-ops/swag-store/demand"],
      ["swag-store-admin-locations", "Locations", "/people-ops/swag-store/locations"],
      ["swag-store-admin-reports", "Reports", "/people-ops/swag-store/reports"],
    ]);
    expect(on.findPerspectiveByPath("/people-ops/swag-store/dashboard")?.key).toBe("people");
  });

  it("owns every store page, so product pages keep the store rail", async () => {
    const perspectives = await loadWithStore(true);
    expect(perspectives.findPerspectiveByPath("/store/p/hoodie")?.key).toBe("store");
  });

  it("lists Shop, Cart, Orders and Alerts as flat rows, with checkout under Cart", async () => {
    const perspectives = await loadWithStore(true);
    const rows = perspectives.findPerspectiveByKey("store")?.sections ?? [];
    expect(rows.map((r) => [r.label, r.path])).toEqual([
      ["Shop", "/store"],
      ["Cart", "/store/cart"],
      ["Orders", "/store/orders"],
      ["Alerts", "/store/alerts"],
    ]);
    expect(rows.every((r) => !r.children)).toBe(true);
    expect(perspectives.findPerspectiveByPath("/store/cart/checkout")?.key).toBe("store");
  });
});

describe("the Rewards perspective", () => {
  async function loadWithRewards(on: boolean): Promise<Perspectives> {
    vi.resetModules();
    window.config = {
      ...(window.config ?? {}),
      ONE_WSO2_PREVIEW_FEATURES: on ? { rewards: true } : {},
    } as Window["config"];
    return import("./perspectives");
  }

  it("is absent while its preview flag is off, so /rewards opens no rail", async () => {
    const perspectives = await loadWithRewards(false);
    expect(perspectives.findPerspectiveByKey("rewards")).toBeUndefined();
    expect(perspectives.findPerspectiveByPath("/rewards")).toBeUndefined();
  });

  it("is reachable at /rewards, and forwards to its first row, once the flag is on", async () => {
    const perspectives = await loadWithRewards(true);
    const rewards = perspectives.findPerspectiveByKey("rewards");
    expect(rewards).toMatchObject({ label: "Rewards", path: "/rewards", access: true, forwardsToFirstItem: true });
    expect(perspectives.reachablePerspectives().map((p) => p.key)).toContain("rewards");
  });

  it("lists Activities, New Claim and My Claims as flat rows", async () => {
    const perspectives = await loadWithRewards(true);
    const rows = perspectives.findPerspectiveByKey("rewards")?.sections ?? [];
    expect(rows.map((r) => [r.id, r.label, r.path])).toEqual([
      ["rewards-activities", "Activities", "/rewards/activities"],
      ["rewards-new-claim", "New Claim", "/rewards/claims/new"],
      ["rewards-claims", "My Claims", "/rewards/claims"],
    ]);
    expect(rows.every((r) => !r.children)).toBe(true);
  });

  it("owns every Rewards page, so a claim opened by number keeps the Rewards rail", async () => {
    const perspectives = await loadWithRewards(true);
    expect(perspectives.findPerspectiveByPath("/rewards/claims/RW-0012")?.key).toBe("rewards");
  });

  it("puts the Rewards admin group in People Ops only while the flag is on", async () => {
    const off = await loadWithRewards(false);
    expect(off.findPerspectiveByKey("people")?.sections?.some((s) => s.id === "rewards-admin")).toBe(false);

    const on = await loadWithRewards(true);
    const people = on.findPerspectiveByKey("people");
    const group = people?.sections?.find((s) => s.id === "rewards-admin");
    expect(group).toMatchObject({ label: "Rewards", alwaysGroup: true });
    expect(group?.children?.map((c) => [c.id, c.label, c.path])).toEqual([
      ["rewards-admin-approvals", "Approvals", "/people-ops/rewards/approvals"],
      ["rewards-admin-payments", "Payments", "/people-ops/rewards/payments"],
      ["rewards-admin-catalog", "Catalog", "/people-ops/rewards/catalog"],
    ]);
    expect(on.findPerspectiveByPath("/people-ops/rewards/approvals/RW-0012")?.key).toBe("people");
    expect(on.findPerspectiveByPath("/people-ops/rewards/payments")?.key).toBe("people");
    expect(on.findPerspectiveByPath("/people-ops/rewards/catalog/history")?.key).toBe("people");
  });
});
