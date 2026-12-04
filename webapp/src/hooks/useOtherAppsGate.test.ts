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

import { describe, expect, it, vi } from "vitest";

// NetSuite and the Sales Pitstop App are restricted, as other-apps.js may set
// them, before the app code reads config.js. The Pitstop is linked from Sales'
// own group, so it is the case most likely to collide with another adapter.
vi.hoisted(() => {
  window.config = {
    ...(window.config ?? {}),
    ONE_WSO2_OTHER_APP_URLS: {
      netsuite: "https://netsuite.example",
      salesforce: "https://salesforce.example",
      "sales-pitstop": "https://pitstop.example",
    },
    ONE_WSO2_OTHER_APP_GROUPS: { netsuite: ["finance-team"], "sales-pitstop": ["sales-team"] },
  } as Window["config"];
});

import { PERSPECTIVES, SRI_LANKA_ONLY_ITEM_IDS } from "@constants/perspectives";
import {
  claimConflicts,
  claimOf,
  claimsForPerspective,
  foldVisibility,
  sectionIdsIn,
  type AdapterName,
  type VisibilityShell,
} from "@components/side-rail/visibilityFold";
import { otherAppsGate, otherAppsVisibility } from "./useOtherAppsGate";

const signedIn = (groups: string[]) => ({ ready: true, groups, error: undefined });

function shell(perspectiveKey: string): VisibilityShell {
  const perspective = PERSPECTIVES.find((p) => p.key === perspectiveKey);
  return {
    perspectiveKey,
    sectionIds: sectionIdsIn(perspective?.sections ?? []),
    sriLankaOnlyIds: SRI_LANKA_ONLY_ITEM_IDS,
    isSriLankaEmployee: true,
    employeeRecordResolving: false,
    employeeRecordFailed: false,
    retryEmployeeRecord: () => undefined,
    capabilities: new Set(),
  };
}

/** The fold for `perspectiveKey` with only the linked-apps adapter answering. */
function fold(perspectiveKey: string, identity: Parameters<typeof otherAppsGate>[0]) {
  const answer = otherAppsVisibility(otherAppsGate(identity));
  return foldVisibility([{ name: "other-apps", claim: claimOf("other-apps"), ...answer }], shell(perspectiveKey));
}

describe("otherAppsGate", () => {
  it("shows a restricted app to its groups' members only", () => {
    expect(otherAppsGate(signedIn(["finance-team"])).canSee("other-app-netsuite")).toBe(true);
    expect(otherAppsGate(signedIn(["everyone"])).canSee("other-app-netsuite")).toBe(false);
  });

  it("shows an app with no groups, and anything that is not a linked app, to everyone", () => {
    const gate = otherAppsGate(signedIn([]));
    expect(gate.canSee("other-app-salesforce")).toBe(true);
    expect(gate.canSee("finance-overview")).toBe(true);
  });

  it("holds a restricted app back while the groups are read, and keeps it hidden when they can't be", () => {
    const reading = otherAppsGate({ ready: false, groups: ["finance-team"], error: undefined });
    expect(reading.isResolving).toBe(true);
    expect(reading.canSee("other-app-netsuite")).toBe(false);

    const failed = otherAppsGate({ ready: true, groups: ["finance-team"], error: "Couldn't read your groups." });
    expect(failed.isResolving).toBe(false);
    expect(failed.canSee("other-app-netsuite")).toBe(false);
  });

  it("waits on nothing when no app is restricted", () => {
    expect(otherAppsGate({ ready: false, groups: [], error: undefined }, {}).isResolving).toBe(false);
  });
});

describe("the rail, with some linked apps restricted", () => {
  it("puts the linked-apps check in play only on the perspectives that link a restricted app", () => {
    for (const perspective of PERSPECTIVES) {
      const expected = perspective.key === "finance" || perspective.key === "sales";
      expect(claimsForPerspective(perspective.key).includes("other-apps"), perspective.key).toBe(expected);
    }
  });

  it("hides a restricted app's row from someone outside its groups, and shows it to a member", () => {
    expect(fold("finance", signedIn(["everyone"])).canSee({ id: "other-app-netsuite" })).toBe(false);
    expect(fold("finance", signedIn(["finance-team"])).canSee({ id: "other-app-netsuite" })).toBe(true);
    expect(fold("finance", signedIn([])).canSee({ id: "other-app-salesforce" })).toBe(true);
  });

  it("hides a restricted app linked from a group the rail already has (the Sales Pitstop App)", () => {
    expect(shell("sales").sectionIds.has("other-app-sales-pitstop")).toBe(true);
    expect(fold("sales", signedIn(["everyone"])).canSee({ id: "other-app-sales-pitstop" })).toBe(false);
    expect(fold("sales", signedIn(["sales-team"])).canSee({ id: "other-app-sales-pitstop" })).toBe(true);
  });

  it("claims no row another adapter already answers", () => {
    for (const perspective of PERSPECTIVES) {
      const adapters = claimsForPerspective(perspective.key).map((name: AdapterName) => ({
        name,
        claim: claimOf(name),
        canSee: () => true,
        resolving: false,
        retry: () => undefined,
      }));
      expect(claimConflicts(adapters, shell(perspective.key)), perspective.key).toEqual([]);
    }
  });
});
