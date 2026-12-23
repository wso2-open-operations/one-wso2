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

import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { HttpError } from "@api/http";
import type { RewardsMe } from "@features/rewards/api/rewardsTypes";
import { me } from "@features/rewards/testing/fixtures";
import { REWARDS_ADMIN_GROUP_ID, REWARDS_ADMIN_SCREENS } from "../rewardsAdminItems";
import { rewardsAdminAccess } from "./rewardsAdminAccess";
import {
  rewardsAdminAllows,
  rewardsAdminCanSee,
  rewardsAdminScreensFor,
  rewardsAdminVisibility,
  useRewardsAdminRailGate,
  type RewardsAdminRailGate,
} from "./useRewardsAdminGate";

// The rail hook's inputs: whether a backend URL is set, and Rewards' /users/me.
const state = {
  configured: true,
  me: {
    data: undefined as RewardsMe | undefined,
    isPending: false,
    isLoading: false,
    isError: false,
    error: null as unknown,
  },
  refetch: vi.fn(),
  enabled: undefined as boolean | undefined,
};

vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => state.configured,
}));
vi.mock("@features/rewards/api/useRewardsUserInfo", () => ({
  useRewardsUserInfo: (enabled?: boolean) => {
    state.enabled = enabled;
    return { ...state.me, refetch: state.refetch };
  },
}));

beforeEach(() => {
  state.configured = true;
  state.me = { data: undefined, isPending: false, isLoading: false, isError: false, error: null };
  state.refetch.mockClear();
  state.enabled = undefined;
});

const named = rewardsAdminAccess(me({ namedApprover: true }));
const peopleOps = rewardsAdminAccess(me({ roles: ["people_ops"] }));
const organizer = rewardsAdminAccess(me({ roles: ["house_organizer"], organizedHouseIds: [3] }));
const catalogManager = rewardsAdminAccess(me({ roles: ["catalog_manager"] }));
const employee = rewardsAdminAccess(me());
const everyone = [named, peopleOps, organizer, catalogManager, employee];

describe("rewardsAdminCanSee", () => {
  it.each([
    [REWARDS_ADMIN_GROUP_ID, true, true, true, true, false],
    [REWARDS_ADMIN_SCREENS.approvals.id, true, true, true, false, false],
    [REWARDS_ADMIN_SCREENS.payments.id, false, true, false, false, false],
    [REWARDS_ADMIN_SCREENS.catalog.id, false, true, false, true, false],
  ])("%s: named approver %s, People Ops %s, House organizer %s, catalog manager %s, employee %s", (id, ...expected) => {
    expect(everyone.map((access) => rewardsAdminCanSee(id, access))).toEqual(expected);
  });

  it("shows a catalog manager the group, with Catalog as its one row", () => {
    expect(rewardsAdminCanSee(REWARDS_ADMIN_GROUP_ID, catalogManager)).toBe(true);
    expect(rewardsAdminScreensFor(catalogManager).map((s) => s.id)).toEqual(["rewards-admin-catalog"]);
  });

  it("shows Payments to People Operations only, not to a House organizer, named approver or catalog manager", () => {
    const payments = REWARDS_ADMIN_SCREENS.payments.id;
    expect(rewardsAdminCanSee(payments, peopleOps)).toBe(true);
    expect(rewardsAdminCanSee(payments, organizer)).toBe(false);
    expect(rewardsAdminCanSee(payments, named)).toBe(false);
    expect(rewardsAdminCanSee(payments, catalogManager)).toBe(false);
    expect(rewardsAdminCanSee(payments, employee)).toBe(false);
  });

  it("shows the catalog to People Operations, who read its History, not to a House organizer or named approver", () => {
    const catalog = REWARDS_ADMIN_SCREENS.catalog.id;
    expect(rewardsAdminCanSee(catalog, peopleOps)).toBe(true);
    expect(rewardsAdminCanSee(catalog, catalogManager)).toBe(true);
    expect(rewardsAdminCanSee(catalog, organizer)).toBe(false);
    expect(rewardsAdminCanSee(catalog, named)).toBe(false);
    expect(rewardsAdminCanSee(catalog, employee)).toBe(false);
  });

  it("shows the approvals to no one who only manages the catalog", () => {
    expect(rewardsAdminCanSee(REWARDS_ADMIN_SCREENS.approvals.id, catalogManager)).toBe(false);
  });

  it("hides an id it doesn't know from everyone", () => {
    for (const access of everyone) {
      expect(rewardsAdminCanSee("rewards-admin-unknown", access)).toBe(false);
    }
  });

  it("shows each screen's row to exactly the people its screens table entry names", () => {
    for (const screen of Object.values(REWARDS_ADMIN_SCREENS)) {
      for (const access of everyone) {
        expect(rewardsAdminCanSee(screen.id, access)).toBe(rewardsAdminAllows(screen.need, access));
      }
    }
  });

  it("shows the group when some row shows, whichever role opens it", () => {
    for (const access of everyone) {
      expect(rewardsAdminCanSee(REWARDS_ADMIN_GROUP_ID, access)).toBe(
        Object.values(REWARDS_ADMIN_SCREENS).some((screen) => rewardsAdminAllows(screen.need, access)),
      );
    }
  });

  it("hides every row for an M1 answer, which carries no roles", () => {
    // M1's backend sends none of roles, organizedHouseIds and namedApprover.
    const m1: Omit<RewardsMe, "roles" | "organizedHouseIds" | "namedApprover"> = {
      email: "sam.shopper@example.com",
      firstName: "Sam",
      lastName: "Shopper",
      hrAvailable: true,
      employeeStatus: "Active",
      canClaim: true,
      leadName: "Nimal Perera",
      house: { id: 3, name: "Phoenix" },
    };
    const access = rewardsAdminAccess(m1 as RewardsMe);
    for (const id of [REWARDS_ADMIN_GROUP_ID, ...Object.values(REWARDS_ADMIN_SCREENS).map((s) => s.id)]) {
      expect(rewardsAdminCanSee(id, access)).toBe(false);
    }
  });
});

describe("rewardsAdminAllows", () => {
  it("lets each need through only to the roles it names", () => {
    expect(rewardsAdminAllows("APPROVER", named)).toBe(true);
    expect(rewardsAdminAllows("APPROVER", organizer)).toBe(true);
    expect(rewardsAdminAllows("APPROVER", peopleOps)).toBe(true);
    expect(rewardsAdminAllows("APPROVER", catalogManager)).toBe(false);
    expect(rewardsAdminAllows("PEOPLE_OPS", peopleOps)).toBe(true);
    expect(rewardsAdminAllows("PEOPLE_OPS", organizer)).toBe(false);
    expect(rewardsAdminAllows("PEOPLE_OPS", named)).toBe(false);
    expect(rewardsAdminAllows("CATALOG_MANAGER", catalogManager)).toBe(true);
    expect(rewardsAdminAllows("CATALOG_MANAGER", peopleOps)).toBe(false);
    expect(rewardsAdminAllows("CATALOG_MANAGER", employee)).toBe(false);
  });

  it("lets a catalog manager or People Operations read the catalog's History, and no one else", () => {
    expect(everyone.map((access) => rewardsAdminAllows("CATALOG_HISTORY_READER", access))).toEqual([
      false, // named approver
      true, // People Ops
      false, // House organizer
      true, // catalog manager
      false, // employee
    ]);
  });
});

describe("rewardsAdminScreensFor", () => {
  it("lists the screens a person may use, in the screens table's order", () => {
    expect(rewardsAdminScreensFor(peopleOps)).toEqual([
      REWARDS_ADMIN_SCREENS.approvals,
      REWARDS_ADMIN_SCREENS.payments,
      REWARDS_ADMIN_SCREENS.catalog,
    ]);
    expect(rewardsAdminScreensFor(named).map((s) => s.id)).toEqual(["rewards-admin-approvals"]);
    expect(rewardsAdminScreensFor(organizer).map((s) => s.id)).toEqual(["rewards-admin-approvals"]);
    expect(rewardsAdminScreensFor(catalogManager).map((s) => s.id)).toEqual(["rewards-admin-catalog"]);
    expect(rewardsAdminScreensFor(employee)).toEqual([]);
    const both = rewardsAdminAccess(me({ roles: ["people_ops", "catalog_manager"] }));
    expect(rewardsAdminScreensFor(both)).toEqual(Object.values(REWARDS_ADMIN_SCREENS));
  });
});

const rows = [REWARDS_ADMIN_GROUP_ID, ...Object.values(REWARDS_ADMIN_SCREENS).map((s) => s.id)];
const visible = (gate: RewardsAdminRailGate) => rows.filter((id) => gate.canSee(id));
const approver = () => me({ roles: ["people_ops"] });

describe("useRewardsAdminRailGate", () => {
  it("passes a settled answer through: People Operations sees the group, Approvals, Payments and Catalog", () => {
    state.me.data = approver();
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([
      REWARDS_ADMIN_GROUP_ID,
      REWARDS_ADMIN_SCREENS.approvals.id,
      REWARDS_ADMIN_SCREENS.payments.id,
      REWARDS_ADMIN_SCREENS.catalog.id,
    ]);
    expect(result.current.isResolving).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(state.enabled).toBe(true);
  });

  it("shows a House organizer the group and Approvals, but not Payments", () => {
    state.me.data = me({ roles: ["house_organizer"], organizedHouseIds: [3] });
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([REWARDS_ADMIN_GROUP_ID, REWARDS_ADMIN_SCREENS.approvals.id]);
  });

  it("shows a catalog manager the group and Catalog, but not Approvals", () => {
    state.me.data = me({ roles: ["catalog_manager"] });
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([REWARDS_ADMIN_GROUP_ID, REWARDS_ADMIN_SCREENS.catalog.id]);
  });

  it("hides every row from an employee with no approver role", () => {
    state.me.data = me();
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([]);
  });

  it("hides every row while the check is off, without calling it resolving or failed", () => {
    state.me = { ...state.me, data: approver(), isPending: true };
    const { result } = renderHook(() => useRewardsAdminRailGate(false));
    expect(visible(result.current)).toEqual([]);
    expect(result.current.isResolving).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(state.enabled).toBe(false);
  });

  it("hides every row while /users/me is in flight, so none flashes in", () => {
    state.me.isPending = true;
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(result.current.isResolving).toBe(true);
    expect(visible(result.current)).toEqual([]);
  });

  it("a failed first check hides every row, and says why", () => {
    state.me = { ...state.me, data: undefined, isError: true, error: new Error("gateway timeout") };
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([]);
    expect(result.current.isError).toBe(true);
    expect(result.current.errorMessage).toBe("gateway timeout");
    result.current.retry();
    expect(state.refetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the rows an answer it holds opens when a later check fails, and reports nothing", () => {
    state.me = { ...state.me, data: approver(), isError: true, error: new Error("gateway timeout") };
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    // The rows this answer opens, as a settled one shows them.
    const opened = rows.filter((id) => rewardsAdminCanSee(id, rewardsAdminAccess(approver())));
    expect(opened).toContain(REWARDS_ADMIN_SCREENS.approvals.id);
    expect(visible(result.current)).toEqual(opened);
    expect(result.current.isResolving).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(result.current.errorMessage).toBeUndefined();
    expect(rewardsAdminVisibility(result.current).error).toBeUndefined();
  });

  it("still hides the rows a held answer does not open when a later check fails", () => {
    state.me = { ...state.me, data: me(), isError: true, error: new Error("gateway timeout") };
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([]);
    expect(result.current.isError).toBe(false);
  });

  it("takes Rewards' refusal of someone outside WSO2 as an answer of no access, not as a failed check", () => {
    const refusal = new HttpError("/users/me", 403, JSON.stringify({ message: "m", errorCode: "not_wso2" }));
    // Even an earlier answer that opened rows does not keep them once Rewards says the person is outside WSO2.
    state.me = { ...state.me, data: approver(), isError: true, error: refusal };
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([]);
    expect(result.current.isResolving).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(result.current.errorMessage).toBeUndefined();
    // There is nothing to retry, so the visibility answer carries no error for the rail to fold into a failed perspective.
    const answer = rewardsAdminVisibility(result.current);
    expect(answer.error).toBeUndefined();
    expect(answer.canSee(REWARDS_ADMIN_GROUP_ID)).toBe(false);
  });

  it.each([
    [
      "a 403 that is not the outside-WSO2 refusal",
      new HttpError("/users/me", 403, JSON.stringify({ message: "Forbidden" })),
    ],
    [
      "a 503 that carries the outside-WSO2 code",
      new HttpError("/users/me", 503, JSON.stringify({ errorCode: "not_wso2" })),
    ],
    ["a request that never got an answer", new Error("Failed to fetch")],
  ])("still reports %s as a failed check", (_, error) => {
    state.me = { ...state.me, isError: true, error };
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual([]);
    expect(result.current.isError).toBe(true);
    expect(result.current.errorMessage).toBeTruthy();
  });

  it("with no backend URL every row stays, and nothing is resolving or failed", () => {
    state.configured = false;
    state.me = { ...state.me, isPending: true, isError: true, error: new Error("unreachable") };
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    expect(visible(result.current)).toEqual(rows);
    expect(result.current.isResolving).toBe(false);
    expect(result.current.isError).toBe(false);
    expect(result.current.errorMessage).toBeUndefined();
  });
});

describe("rewardsAdminVisibility", () => {
  it("hands the rail a failed check's message and a retry that asks again", () => {
    state.me = { ...state.me, isError: true, error: new Error("gateway timeout") };
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    const answer = rewardsAdminVisibility(result.current);
    expect(answer.error).toBe("gateway timeout");
    expect(answer.canSee(REWARDS_ADMIN_GROUP_ID)).toBe(false);
    answer.retry();
    expect(state.refetch).toHaveBeenCalledTimes(1);
  });

  it("has no error and a retry that does nothing when the check didn't fail", () => {
    state.me.data = approver();
    const { result } = renderHook(() => useRewardsAdminRailGate(true));
    const answer = rewardsAdminVisibility(result.current);
    expect(answer.error).toBeUndefined();
    expect(answer.resolving).toBe(false);
    expect(answer.canSee(REWARDS_ADMIN_GROUP_ID)).toBe(true);
    answer.retry();
    expect(state.refetch).not.toHaveBeenCalled();
  });
});
