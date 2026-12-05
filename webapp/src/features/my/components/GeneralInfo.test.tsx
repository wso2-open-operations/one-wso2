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

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Employee } from "../api/types";

// The lead names come from the staff directory query, which needs a signed-in
// identity. These stand in for Asgardeo; the directory itself is seeded into
// the query cache below, so no request is made.
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "user-under-test" }, retry: () => {} }),
}));

const { default: GeneralInfo } = await import("./GeneralInfo");

const directory = [
  { employeeId: "LK0001", firstName: "John", lastName: "Smith", workEmail: "john@example.com" },
  { employeeId: "LK0002", firstName: "Asha", lastName: "Perera", workEmail: "asha@example.com" },
  { employeeId: "LK0003", firstName: "Ravi", lastName: "Silva", workEmail: "ravi@example.com" },
];

const employee = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK0123",
    firstName: "Jane",
    lastName: "Doe",
    workEmail: "jane@example.com",
    epf: "123",
    designation: "Senior Software Engineer",
    externalDesignation: null,
    jobBand: 6,
    businessUnit: "Engineering",
    team: "Platform",
    subTeam: null,
    unit: null,
    leadershipGroups: null,
    company: "WSO2 Lanka",
    office: "Colombo",
    workLocation: "Colombo",
    employmentType: "Permanent",
    house: "Phoenix",
    employeeStatus: "Active",
    startDate: "2020-01-06",
    continuousServiceDate: null,
    probationEndDate: null,
    agreementEndDate: null,
    finalDayOfEmployment: null,
    managerEmail: "john@example.com",
    additionalManagerEmails: null,
    subordinateCount: 0,
    ...overrides,
  }) as Employee;

function renderInfo(e: Employee) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(["people-ops", "employees-basic-info", "user-under-test"], directory);
  return render(
    <QueryClientProvider client={client}>
      <GeneralInfo employee={e} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.useRealTimers();
});

// On someone else's record each field the backend audits carries its own
// history icon, as in the People App — except the ones it leaves out.
describe("GeneralInfo field history", () => {
  const asked: { field: string | readonly string[]; label: string }[] = [];
  const fieldHistory = (field: string | readonly string[], label: string) => {
    asked.push({ field, label });
    return <span>{`history for ${label}`}</span>;
  };

  it("offers a field's history beside it", () => {
    asked.length = 0;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["people-ops", "employees-basic-info", "user-under-test"], directory);
    render(
      <QueryClientProvider client={client}>
        <GeneralInfo employee={employee()} fieldHistory={fieldHistory} />
      </QueryClientProvider>,
    );
    expect(screen.getByText("history for Team")).toBeInTheDocument();
    expect(screen.getByText("history for Lead")).toBeInTheDocument();
    expect(asked.find((a) => a.label === "Product group")?.field).toBe("business_unit_id");
    expect(asked.find((a) => a.label === "Designation")?.field).toEqual([
      "designation_id",
      "secondary_job_title",
      "job_role",
    ]);
    for (const none of ["Name", "Job band", "Length of service", "Subordinates"]) {
      expect(screen.queryByText(`history for ${none}`)).toBeNull();
    }
  });

  it("offers none without it, as on your own profile", () => {
    renderInfo(employee());
    expect(screen.queryByText(/history for/)).toBeNull();
  });
});

// The card also shows a colleague's record, where "your account" is wrong.
describe("GeneralInfo with nothing to show", () => {
  it("says so without assuming whose record it is", () => {
    render(<GeneralInfo />);
    expect(screen.getByText("General information isn't available right now.")).toBeInTheDocument();
  });
});

describe("GeneralInfo", () => {
  // The backend sends these GROUP_CONCAT-joined, so one string of names.
  it("lists each leadership attribute separately", () => {
    renderInfo(employee({ leadershipGroups: "Mentor,Tech Lead" }));

    expect(screen.getByText("Leadership attributes")).toBeInTheDocument();
    expect(screen.getByText("Mentor")).toBeInTheDocument();
    expect(screen.getByText("Tech Lead")).toBeInTheDocument();
  });

  it("shows the agreement end date for someone on a contract", () => {
    renderInfo(employee({ employmentType: "Consultancy", agreementEndDate: "2027-03-31" }));

    expect(screen.getByText("Agreement end date")).toBeInTheDocument();
    expect(screen.getByText("31 Mar 2027")).toBeInTheDocument();
  });

  // Kept when the type changed: a Permanent employee isn't on a contract.
  it("labels one kept from an earlier contract", () => {
    renderInfo(employee({ employmentType: "Permanent", agreementEndDate: "2027-03-31" }));

    expect(screen.getByText("Agreement end date (earlier contract)")).toBeInTheDocument();
    expect(screen.getByText("31 Mar 2027")).toBeInTheDocument();
  });

  // As the People App had it: most people are in no unit.
  it("says N/A for someone in no unit, and names the unit otherwise", () => {
    renderInfo(employee({ unit: null }));
    expect(screen.getByText("Unit")).toBeInTheDocument();
    expect(screen.getByText("N/A")).toBeInTheDocument();
    cleanup();

    renderInfo(employee({ unit: "Core" }));
    expect(screen.getByText("Core")).toBeInTheDocument();
    expect(screen.queryByText("N/A")).toBeNull();
  });

  it("leaves out the agreement end date for someone without one", () => {
    renderInfo(employee({ agreementEndDate: null }));

    expect(screen.queryByText("Agreement end date")).not.toBeInTheDocument();
  });

  it("shows the continuous service date for someone who has one", () => {
    renderInfo(employee({ continuousServiceDate: "2015-04-01" }));

    expect(screen.getByText("Continuous service date")).toBeInTheDocument();
    expect(screen.getByText("1 Apr 2015")).toBeInTheDocument();
  });

  it("leaves out the continuous service date for someone without one", () => {
    renderInfo(employee({ continuousServiceDate: null }));

    expect(screen.queryByText("Continuous service date")).not.toBeInTheDocument();
  });

  it("names the lead rather than showing their email", () => {
    renderInfo(employee({ managerEmail: "john@example.com" }));

    expect(screen.getByText("John Smith")).toBeInTheDocument();
    expect(screen.queryByText("john@example.com")).not.toBeInTheDocument();
  });

  it("names each additional lead", () => {
    renderInfo(employee({ additionalManagerEmails: "asha@example.com, ravi@example.com" }));

    expect(screen.getByText("Asha Perera")).toBeInTheDocument();
    expect(screen.getByText("Ravi Silva")).toBeInTheDocument();
  });

  // The directory holds only current staff, so a lead who has since left
  // cannot be named — their address is still more than nothing.
  it("shows a lead who has left by their email", () => {
    renderInfo(employee({ managerEmail: "gone@example.com" }));

    expect(screen.getByText("gone@example.com")).toBeInTheDocument();
  });

  it("colours the status chip the way the header does", () => {
    renderInfo(employee({ employeeStatus: "Marked leaver" }));

    expect(screen.getByText("Marked leaver").closest(".MuiChip-root")).toHaveClass("MuiChip-colorWarning");
  });

  describe("probation end date", () => {
    // Only Date is faked, so the query cache's own timers keep running.
    const onDay = (day: string) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(`${day}T09:00:00`));
    };

    it("is shown while probation is still running", () => {
      onDay("2026-11-10");
      renderInfo(employee({ probationEndDate: "2026-11-10" }));

      expect(screen.getByText("Probation end date")).toBeInTheDocument();
      expect(screen.getByText("10 Nov 2026")).toBeInTheDocument();
    });

    it("is left out once probation has ended", () => {
      onDay("2026-11-10");
      renderInfo(employee({ probationEndDate: "2026-11-09" }));

      expect(screen.queryByText("Probation end date")).not.toBeInTheDocument();
    });
  });

  it("shows the external designation for someone who has one", () => {
    renderInfo(employee({ externalDesignation: "Technical Lead" }));

    expect(screen.getByText("External designation")).toBeInTheDocument();
    expect(screen.getByText("Technical Lead")).toBeInTheDocument();
  });

  it("leaves out the external designation for someone without one", () => {
    renderInfo(employee({ externalDesignation: null }));

    expect(screen.queryByText("External designation")).not.toBeInTheDocument();
  });
});
