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

// Who gets into which People Ops page — people-app's allowRoles, page by page.
// Only /user-info is faked: the privileges it returns run through the real
// capability mapping, gate and shell. What each page shows once let in is
// stubbed; its own tests cover that.

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ privileges: [] as number[] }));
vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({
    data: { privileges: access.privileges },
    isPending: false,
    isError: false,
    refetch: () => {},
  }),
}));
vi.mock("../api/useEmployeeReport", () => ({
  isPeopleBackendConfigured: () => true,
  useEmployeeSearch: () => ({ data: { employees: [], totalCount: 0 }, isLoading: false, isError: false }),
}));
vi.mock("@features/my/api/useOrgReference", () => ({
  ORG_REFERENCE_KEY: ["people", "org"],
  useOrgReference: () => ({
    businessUnits: [], teams: [], subTeams: [], units: [], careerFunctions: [], designations: [],
    companies: [], offices: [], employmentTypes: [], managers: [], isLoading: false, isError: false,
  }),
}));
vi.mock("../reports/EmployeeReportTable", () => ({ default: () => <p>report table</p> }));
vi.mock("../employees/EmployeeDirectoryTable", () => ({ default: () => <p>employee list</p> }));
vi.mock("../components/PendingChangesBanner", () => ({ default: () => null }));
vi.mock("../employees/EditableResignationDetails", () => ({ default: () => null }));
vi.mock("../employees/ResignEmployeeDialog", () => ({ default: () => null }));
vi.mock("@features/my/api/useEmployeeHistory", () => ({
  useEmployeeHistory: () => ({ data: undefined, isPending: true, isError: false }),
}));
vi.mock("../api/useNewJoiners", () => ({
  useNewJoiners: () => ({ data: [], isLoading: false, isPending: false, isError: false }),
}));
vi.mock("../onboarding/OnboardingEmailDialog", () => ({ default: () => null }));
vi.mock("../onboarding/NewJoinerDocumentsDialog", () => ({ default: () => null }));
vi.mock("../masterdata/OrgEntityTab", () => ({ default: () => <p>org entities</p> }));
vi.mock("../masterdata/HierarchyTab", () => ({ default: () => <p>hierarchy</p> }));

const profile = vi.hoisted(() => ({
  useMeProfile: vi.fn(() => ({ data: undefined, isLoading: false, isError: false, error: null })),
  useMePersonalInfo: vi.fn(() => ({ data: undefined, isPending: false, isError: false })),
}));
vi.mock("@features/my/api/useMeProfile", () => profile);
vi.mock("@features/my/components/ProfileHero", () => ({ default: () => <p>employee record</p> }));
vi.mock("@features/my/components/GeneralInfo", () => ({ default: () => null }));
vi.mock("@features/my/components/PersonalInfo", () => ({ default: () => null }));
vi.mock("@features/my/components/EmergencyContacts", () => ({ default: () => null }));

const { default: ActiveEmployeesReportPage } = await import("./ActiveEmployeesReportPage");
const { default: ResignationsReportPage } = await import("./ResignationsReportPage");
const { default: EmployeeDetailPage } = await import("./EmployeeDetailPage");
const { default: OrgStructurePage } = await import("./OrgStructurePage");
const { default: AllEmployeesPage } = await import("./AllEmployeesPage");
const { default: CareerFunctionsPage } = await import("./CareerFunctionsPage");
const { default: LeadershipAttributesPage } = await import("./LeadershipAttributesPage");
const { default: SingleOnboardingPage } = await import("./SingleOnboardingPage");
const { default: BulkOnboardingPage } = await import("./BulkOnboardingPage");
const { default: NewJoinersPage } = await import("./NewJoinersPage");

// people-app's /user-info privilege numbers.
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

const as = (role: RoleName | "employee") => {
  access.privileges = role === "employee" ? [EMPLOYEE] : [EMPLOYEE, ROLES[role]];
};

const READ_ANY_EMPLOYEE: RoleName[] = ["admin", "Employee View", "Resignation"];
const NOT_READ_ANY_EMPLOYEE: (RoleName | "employee")[] = ["lead", "Service Desk", "QR Export", "employee"];

const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={["/people-ops/employees/LK0001"]}>
      <Routes>
        <Route path="/people-ops/employees/:employeeId" element={<EmployeeDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  profile.useMeProfile.mockClear();
  profile.useMePersonalInfo.mockClear();
});

describe.each([
  ["Active Employees", () => render(<ActiveEmployeesReportPage />)],
  ["Resignations", () => render(<ResignationsReportPage />)],
  // people-app's Employees › All has the same allowRoles as the reports.
  ["All Employees", () => render(<AllEmployeesPage />, { wrapper: MemoryRouter })],
])("the %s page", (_name, renderPage) => {
  it.each(READ_ANY_EMPLOYEE)("is open to %s", (role) => {
    as(role);
    renderPage();
    expect(screen.getByText(/report table|employee list/)).toBeInTheDocument();
  });

  it.each(NOT_READ_ANY_EMPLOYEE)("is closed to %s, and says who it is open to", (role) => {
    as(role);
    renderPage();
    expect(screen.queryByText(/report table|employee list/)).not.toBeInTheDocument();
    expect(screen.getByText(/People Ops admins, and to people with Employee View or Resignation access/)).toBeInTheDocument();
  });
});

// Each page opens with its own title; there's no section chip above it.
describe.each([
  ["Active Employees", () => render(<ActiveEmployeesReportPage />)],
  ["Resignations", () => render(<ResignationsReportPage />)],
  ["All Employees", () => render(<AllEmployeesPage />, { wrapper: MemoryRouter })],
  ["Org Structure", () => render(<OrgStructurePage />, { wrapper: MemoryRouter })],
])("the %s page", (title, renderPage) => {
  it("opens with its title, with nothing above it", () => {
    as("admin");
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: title }).previousElementSibling).toBeNull();
  });
});

describe("an employee's record", () => {
  // Opened straight from a link, there's no list to go back to; the employee
  // list is where a record belongs now that it exists.
  it("goes back to the employee list when opened from a link", () => {
    as("admin");
    renderDetail();
    expect(screen.getByRole("button", { name: "Back to all employees" })).toBeInTheDocument();
  });

  it.each(READ_ANY_EMPLOYEE)("is fetched and shown to %s", (role) => {
    as(role);
    renderDetail();
    expect(profile.useMeProfile).toHaveBeenCalledWith("LK0001", true);
    expect(screen.getByText("employee record")).toBeInTheDocument();
  });

  // Not just hidden: the request is never made, because the shell only hides
  // what the page has already asked for.
  it.each(NOT_READ_ANY_EMPLOYEE)("is not even requested for %s", (role) => {
    as(role);
    renderDetail();
    expect(profile.useMeProfile).not.toHaveBeenCalledWith("LK0001", true);
    expect(screen.queryByText("employee record")).not.toBeInTheDocument();
    // Nothing is being loaded, so the page mustn't say it is.
    expect(screen.queryByText("Loading employee record…")).not.toBeInTheDocument();
  });
});

describe("Master Data → Org Structure", () => {
  it("is open to admins", () => {
    as("admin");
    render(<OrgStructurePage />, { wrapper: MemoryRouter });
    expect(screen.queryByText(/You don't have access/)).not.toBeInTheDocument();
  });

  it.each(["Employee View", "Resignation", "lead"] as RoleName[])("stays closed to %s, as in people-app", (role) => {
    as(role);
    render(<OrgStructurePage />, { wrapper: MemoryRouter });
    expect(screen.getByText(/limited to the People Ops admin team/)).toBeInTheDocument();
  });
});

// The other admin-only pages: they rely on the shell's default access, so
// this is what fails if one is ever widened. Each page's own tests open it
// as an admin.
describe.each([
  ["Master Data → Career Functions", CareerFunctionsPage],
  ["Master Data → Leadership Attributes", LeadershipAttributesPage],
  ["Onboarding → Single", SingleOnboardingPage],
  ["Onboarding → Bulk", BulkOnboardingPage],
])("%s", (_name, Page) => {
  it.each(["Employee View", "Resignation", "lead"] as RoleName[])("stays closed to %s, as in people-app", (role) => {
    as(role);
    render(<Page />, { wrapper: MemoryRouter });
    expect(screen.getByText(/limited to the People Ops admin team/)).toBeInTheDocument();
  });
});

// New Joiners is shared by admins and the recruitment team.
describe("Onboarding → New Joiners", () => {
  it.each(["admin", "recruitment"] as RoleName[])("is open to %s", (role) => {
    as(role);
    render(<NewJoinersPage />, { wrapper: MemoryRouter });
    expect(screen.queryByText(/You don't have access/)).not.toBeInTheDocument();
  });

  it.each(["Employee View", "Resignation", "lead", "employee"] as (RoleName | "employee")[])(
    "is closed to %s, and says who it is open to",
    (role) => {
      as(role);
      render(<NewJoinersPage />, { wrapper: MemoryRouter });
      expect(screen.getByText(/the People Ops admin and recruitment teams/)).toBeInTheDocument();
    },
  );
});
