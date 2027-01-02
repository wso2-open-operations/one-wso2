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

// Who sees the People App screens in the People Ops rail — the same people
// the pages let in (people-app's allowRoles), so nobody is offered a page
// that then turns them away, and nobody allowed in has to know the URL.

import { describe, expect, it } from "vitest";
import { capabilitiesFromPrivileges } from "@constants/appMenu";
import { PEOPLE_OPS_SECTIONS, SRI_LANKA_ONLY_ITEM_IDS, type PerspectiveSection } from "@constants/perspectives";
import { foldVisibility, type VisibilityShell } from "./visibilityFold";

const EMPLOYEE = 987;
const ROLES = {
  admin: 999,
  "Employee View": 989,
  Resignation: 985,
  lead: 993,
  "Service Desk": 991,
  "QR Export": 983,
  recruitment: 981,
} as const;
type RoleName = keyof typeof ROLES;

function find(id: string, sections: readonly PerspectiveSection[] = PEOPLE_OPS_SECTIONS): PerspectiveSection {
  for (const section of sections) {
    if (section.id === id) return section;
    const child = section.children && find(id, section.children);
    if (child) return child;
  }
  return undefined as unknown as PerspectiveSection;
}

// No adapter claims these: the people-app capabilities answer them.
function seenBy(role: RoleName | "employee", id: string): boolean {
  const privileges = role === "employee" ? [EMPLOYEE] : [EMPLOYEE, ROLES[role]];
  const shell: VisibilityShell = {
    perspectiveKey: "people",
    sectionIds: new Set([id]),
    sriLankaOnlyIds: SRI_LANKA_ONLY_ITEM_IDS,
    isSriLankaEmployee: true,
    employeeRecordResolving: false,
    employeeRecordFailed: false,
    retryEmployeeRecord: () => undefined,
    capabilities: capabilitiesFromPrivileges(privileges),
  };
  return foldVisibility([], shell).canSee(find(id));
}

describe.each([
  ["All Employees", "people-all-employees"],
  ["Reports → Active Employees", "people-active-employee-report"],
  ["Reports → Resignations", "people-resignation-report"],
])("the %s entry", (_name, id) => {
  it("is in the menu", () => {
    expect(find(id)).toBeDefined();
  });

  it.each(["admin", "Employee View", "Resignation"] as RoleName[])("is shown to %s", (role) => {
    expect(seenBy(role, id)).toBe(true);
  });

  it.each(["lead", "Service Desk", "QR Export", "employee"] as (RoleName | "employee")[])(
    "is hidden from %s",
    (role) => {
      expect(seenBy(role, id)).toBe(false);
    },
  );
});

describe.each([
  ["Master Data → Org Structure", "people-master-data-org-structure"],
  ["Master Data → Career Functions", "people-master-data-career-functions"],
  ["Master Data → Leadership Attributes", "people-master-data-leadership-attributes"],
  // Onboarding's wizards are admin-only too, as the People App's backend has it.
  ["Onboarding → Single", "people-onboarding-single"],
  ["Onboarding → Bulk", "people-onboarding-bulk"],
])("%s", (_screen, id) => {

  it("is shown to admins", () => {
    expect(seenBy("admin", id)).toBe(true);
  });

  it.each(["Employee View", "Resignation"] as RoleName[])("stays hidden from %s, as in people-app", (role) => {
    expect(seenBy(role, id)).toBe(false);
  });
});

// New Joiners is the one Onboarding screen the recruitment team shares with admins.
describe("Onboarding → New Joiners", () => {
  const id = "people-onboarding-new-joiners";

  it.each(["admin", "recruitment"] as RoleName[])("is shown to %s", (role) => {
    expect(seenBy(role, id)).toBe(true);
  });

  it.each(["Employee View", "Resignation", "employee"] as (RoleName | "employee")[])("is hidden from %s", (role) => {
    expect(seenBy(role, id)).toBe(false);
  });
});

describe.each([
  ["Onboarding → Single", "people-onboarding-single"],
  ["Onboarding → Bulk", "people-onboarding-bulk"],
])("%s", (_screen, id) => {
  it("stays hidden from recruitment", () => {
    expect(seenBy("recruitment", id)).toBe(false);
  });
});
