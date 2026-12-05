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

// An admin changing someone's General information, as the People App lets
// them: the form, its rules, the confirmation, and now or later. The rules
// and lists are the real ones; only the network is faked.

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Employee } from "@features/my/api/types";
import type { ServiceRecord } from "../api/useEditorLists";

const option = (id: number, label: string) => ({ id, label });

vi.mock("@features/my/api/useOrgReference", () => ({
  useOrgReference: (selection: { businessUnitId: number | null; teamId: number | null }) => ({
    businessUnits: [option(40, "Engineering")],
    teams: selection.businessUnitId === 40 ? [option(50, "Platform"), option(51, "Identity"), option(52, "Solo")] : [],
    subTeams:
      selection.teamId === 50
        ? [option(60, "Runtime")]
        : selection.teamId === 51
          ? [option(61, "IAM")]
          : [],
    units: [option(70, "Core")],
    careerFunctions: [option(80, "Engineering")],
    designations: [],
    companies: [option(10, "WSO2 - Sri Lanka")],
    offices: [option(20, "Colombo")],
    employmentTypes: [],
    managers: [],
    isLoading: false,
    isError: false,
  }),
}));

const network = vi.hoisted(() => ({
  jobInfo: vi.fn(),
  schedule: vi.fn(),
  epfTaken: vi.fn(),
  /** Who the employee search says has a work email, or null. */
  emailHolder: vi.fn(),
  /** The employments the relocation lookup finds under a work email. */
  records: [] as ServiceRecord[],
  /** That lookup fails; `retryRecords` is its Try again. */
  recordsFail: false,
  retryRecords: vi.fn(),
  /** The lead list fails to load. */
  leadsFail: false,
}));
vi.mock("../api/useEditorLists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/useEditorLists")>()),
  useEditorLists: () => ({
    companies: [{ id: 10, name: "WSO2 - Sri Lanka", allowedLocations: [{ location: "Sri Lanka", probationPeriod: 6 }] }],
    designations: [{ id: 90, designation: "Software Engineer", jobBand: 7 }],
    employmentTypes: [
      { id: 1, name: "Permanent", isActive: true },
      { id: 5, name: "Part Time", isActive: true },
    ],
    houses: [{ id: 30, name: "Phoenix" }],
    leadershipGroups: [
      { id: 1, name: "Leadership Group", isActive: true },
      { id: 2, name: "Senior Leadership", isActive: true },
    ],
    isLoading: false,
    isError: false,
  }),
  // As the real lookup: asked only for a whole address, and nothing until then.
  useServiceRecords: (email: string) =>
    !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
      ? { data: undefined, isSuccess: false }
      : network.recordsFail
        ? { data: undefined, isSuccess: false, isError: true, isFetching: false, refetch: network.retryRecords }
        : { data: network.records, isSuccess: true },
  useEpfCheck: () => network.epfTaken,
  useWorkEmailHolder: () => network.emailHolder,
}));
vi.mock("../api/useOrgChartEntities", () => ({
  useEmployeesBasicInfo: () =>
    network.leadsFail
      ? { data: undefined, isError: true }
      : { data: [{ workEmail: "lead@example.com" }, { workEmail: "other@example.com" }] },
}));
vi.mock("../api/useScheduledChanges", () => ({
  useScheduledChanges: () => ({ data: [{ changes: { job_role: "QA" } }] }),
}));
vi.mock("../api/useUpdateJobInfo", () => ({
  useUpdateJobInfo: () => ({ mutateAsync: network.jobInfo, isPending: false }),
}));
vi.mock("../api/useScheduleChange", () => ({
  useScheduleChange: () => ({ mutateAsync: network.schedule, isPending: false }),
}));

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: EditableGeneralInfo } = await import("./EditableGeneralInfo");

const record = (overrides: Partial<Employee> = {}): Employee =>
  ({
    employeeId: "LK100003",
    firstName: "Jane",
    lastName: "Perera",
    workEmail: "jane@example.com",
    epf: "EPF-1",
    employmentTypeId: 1,
    employmentType: "Permanent",
    startDate: "2021-03-07",
    probationEndDate: "2021-09-07",
    agreementEndDate: null,
    continuousServiceRecord: null,
    companyId: 10,
    company: "WSO2 - Sri Lanka",
    officeId: 20,
    office: "Colombo",
    workLocation: "Sri Lanka",
    houseId: 30,
    house: "Phoenix",
    businessUnitId: 40,
    businessUnit: "Engineering",
    teamId: 50,
    team: "Platform",
    subTeamId: 60,
    subTeam: "Runtime",
    unitId: 70,
    unit: "Core",
    leadershipGroupIds: [1],
    leadershipGroups: "Leadership Group",
    careerFunctionId: 80,
    designationId: 90,
    designation: "Software Engineer",
    jobBand: 7,
    secondaryJobTitle: null,
    jobRole: "Backend",
    externalDesignation: null,
    managerEmail: "lead@example.com",
    additionalManagerEmails: null,
    employeeStatus: "Active",
    subordinateCount: 0,
    finalDayInOffice: null,
    finalDayOfEmployment: null,
    resignationReason: null,
    ...overrides,
  }) as Employee;

const showRecord = (overrides: Partial<Employee>) =>
  render(
    <NotificationsProvider>
      <EditableGeneralInfo employee={record(overrides)} employeeId="LK100003" canEdit />
    </NotificationsProvider>,
  );

const show = (canEdit = true) =>
  render(
    <NotificationsProvider>
      <EditableGeneralInfo employee={record()} employeeId="LK100003" canEdit={canEdit} />
    </NotificationsProvider>,
  );

const pick = async (field: string, choice: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: field }));
  await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: choice }));
};

const QUEUED_NOW =
  "Job role already has a change scheduled. Changing it now means that change will be skipped on its date.";
const QUEUED_LATER =
  "Job role already has a change scheduled. Only the earlier change will apply; the later one will be skipped.";

const dialogGone = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => {
  network.jobInfo.mockReset().mockResolvedValue(undefined);
  network.schedule.mockReset().mockResolvedValue(undefined);
  network.epfTaken.mockReset().mockResolvedValue(false);
  network.emailHolder.mockReset().mockResolvedValue(null);
  network.records = [];
  network.recordsFail = false;
  network.retryRecords.mockReset();
  network.leadsFail = false;
});

// An employment that has ended under the same work email, before this one.
const earlier = (overrides: Partial<ServiceRecord> = {}): ServiceRecord => ({
  id: 7,
  employeeId: "LK100001",
  startDate: "2018-01-02",
  employeeStatus: "Left",
  firstName: "Jane",
  lastName: "Perera",
  designation: "Engineer",
  company: "WSO2 - Sri Lanka",
  workLocation: "Sri Lanka",
  managerEmail: "old-lead@example.com",
  additionalManagerEmails: "a@example.com,b@example.com",
  businessUnit: "Engineering",
  team: "Platform",
  subTeam: null,
  unit: "",
  ...overrides,
});
const NO_EARLIER = "No earlier employment to carry service over from.";

describe("EditableGeneralInfo", () => {
  it("isn't editable for anyone but admin", () => {
    show(false);
    expect(screen.getByText("Platform")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("moves someone to a new team, confirming each change by name", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await pick("Team", "Identity");

    // The old sub team went with the old team, and can't just be dropped.
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Choose a sub team — a sub team can't be removed once set")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();

    await pick("Sub team", "IAM");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const dialog = screen.getByRole("dialog", { name: "Confirm update" });
    expect(within(dialog).getByText("Update General information?")).toBeInTheDocument();
    expect(within(dialog).getByText("Platform")).toBeInTheDocument();
    expect(within(dialog).getByText("Identity")).toBeInTheDocument();
    expect(within(dialog).getByText("Runtime")).toBeInTheDocument();
    expect(within(dialog).getByText("IAM")).toBeInTheDocument();
    expect(within(dialog).getByRole("radio", { name: "Apply now" })).toBeChecked();

    await user.click(within(dialog).getByRole("button", { name: "Update" }));
    expect(network.jobInfo).toHaveBeenCalledWith({ teamId: 51, subTeamId: 61, unitId: -1 });
    expect(network.schedule).not.toHaveBeenCalled();
    expect(await screen.findByText("General information updated")).toBeInTheDocument();
  });

  // The backend has no way to clear a sub team.
  it("won't move someone with a sub team to a team that has none", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await pick("Team", "Solo");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText(/This team has no sub teams/)).toBeInTheDocument();
    expect(network.jobInfo).not.toHaveBeenCalled();
  });

  it("holds a change for a later date, naming one already queued for the same field", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const jobRole = screen.getByRole("textbox", { name: "Job role" });
    await user.clear(jobRole);
    await user.type(jobRole, "Frontend");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const dialog = screen.getByRole("dialog", { name: "Confirm update" });
    // The scheduler skips a queued change whose field has changed since, so
    // only one of the two lands.
    expect(within(dialog).getByText(QUEUED_NOW)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("radio", { name: "Apply on a date" }));
    expect(within(dialog).getByText(QUEUED_LATER)).toBeInTheDocument();
    expect(within(dialog).queryByText(QUEUED_NOW)).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Update" })).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText("Effective date"), { target: { value: "2099-01-15" } });
    await user.click(within(dialog).getByRole("button", { name: "Update" }));

    expect(network.schedule).toHaveBeenCalledWith({ effectiveDate: "2099-01-15", changes: { jobRole: "Frontend" } });
    expect(network.jobInfo).not.toHaveBeenCalled();
    expect(await screen.findByText("Change scheduled for 15 Jan 2099.")).toBeInTheDocument();
  });

  // There's no date to choose, but the queued change is still skipped.
  it("says a queued change will be skipped when the edit can only apply now", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const jobRole = screen.getByRole("textbox", { name: "Job role" });
    await user.clear(jobRole);
    await user.type(jobRole, "Frontend");
    await user.click(screen.getByRole("combobox", { name: "Leadership attributes" }));
    await user.click(screen.getByRole("option", { name: "Senior Leadership" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const dialog = screen.getByRole("dialog", { name: "Confirm update" });
    expect(within(dialog).queryByRole("radio", { name: "Apply on a date" })).toBeNull();
    expect(within(dialog).getByText(QUEUED_NOW)).toBeInTheDocument();
  });

  // The People App offered it, and the backend refused.
  it("doesn't offer a later date for what can't be scheduled", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("combobox", { name: "Leadership attributes" }));
    await user.click(screen.getByRole("option", { name: "Senior Leadership" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));

    const dialog = screen.getByRole("dialog", { name: "Confirm update" });
    expect(within(dialog).queryByRole("radio", { name: "Apply on a date" })).toBeNull();
    expect(
      within(dialog).getByText("This applies now — Leadership attributes can't be scheduled for a later date."),
    ).toBeInTheDocument();
  });

  it("won't save an EPF another employee already has", async () => {
    network.epfTaken.mockResolvedValue(true);
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const epf = screen.getByRole("textbox", { name: "EPF" });
    await user.clear(epf);
    await user.type(epf, "EPF-9");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Update" }));

    expect(network.epfTaken).toHaveBeenCalledWith("EPF-9");
    expect(await screen.findByText("EPF EPF-9 already belongs to another employee.")).toBeInTheDocument();
    expect(network.jobInfo).not.toHaveBeenCalled();
    await dialogGone();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
  });

  // The backend refuses a work email a current employee has only when it's
  // applied now; held for later, it would fail on its date instead.
  describe("a work email held for later", () => {
    const scheduleEmail = async (choice: "Apply now" | "Apply on a date" = "Apply on a date") => {
      show();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      const email = screen.getByRole("textbox", { name: "Work email" });
      await user.clear(email);
      await user.type(email, "jane.p@example.com");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      const dialog = screen.getByRole("dialog", { name: "Confirm update" });
      await user.click(within(dialog).getByRole("radio", { name: choice }));
      if (choice === "Apply on a date") {
        fireEvent.change(within(dialog).getByLabelText("Effective date"), { target: { value: "2099-01-15" } });
      }
      await user.click(within(dialog).getByRole("button", { name: "Update" }));
    };

    it("isn't scheduled when a current employee already has it", async () => {
      network.emailHolder.mockResolvedValue({ employeeId: "LK100009", firstName: "Sam", lastName: "Silva" });
      await scheduleEmail();

      expect(network.emailHolder).toHaveBeenCalledWith("jane.p@example.com", "LK100003");
      expect(
        await screen.findByText("Work email jane.p@example.com is already in use by Sam Silva (LK100009)."),
      ).toBeInTheDocument();
      expect(network.schedule).not.toHaveBeenCalled();
      await dialogGone();
      expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    });

    it("is scheduled when no one else has it", async () => {
      await scheduleEmail();

      expect(network.emailHolder).toHaveBeenCalledWith("jane.p@example.com", "LK100003");
      expect(network.schedule).toHaveBeenCalledWith({
        effectiveDate: "2099-01-15",
        changes: { workEmail: "jane.p@example.com" },
      });
      expect(await screen.findByText("Change scheduled for 15 Jan 2099.")).toBeInTheDocument();
    });

    // A failed check isn't "no one has it".
    it("isn't scheduled when the check fails", async () => {
      network.emailHolder.mockRejectedValue(new Error("Network down"));
      await scheduleEmail();

      expect(await screen.findByText(/^Couldn't check the work email, so nothing was saved\./)).toBeInTheDocument();
      expect(network.schedule).not.toHaveBeenCalled();
    });

    it("is left to the backend when applied now", async () => {
      await scheduleEmail("Apply now");

      expect(network.emailHolder).not.toHaveBeenCalled();
      expect(network.jobInfo).toHaveBeenCalledWith({ workEmail: "jane.p@example.com" });
    });
  });

  // A type change keeps the record's dates, says so, and lets the admin clear
  // the probation end date when saving.
  describe("a new employment type", () => {
    it("keeps the probation end date, and clears it only when asked", async () => {
      showRecord({});
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await pick("Employment type", "Part Time");
      expect(screen.getByLabelText(/Probation end date/)).toHaveValue("2021-09-07");
      expect(screen.getByText("Kept from the earlier contract")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Save changes" }));

      const dialog = screen.getByRole("dialog", { name: "Confirm update" });
      expect(within(dialog).getByText("Kept on the record")).toBeInTheDocument();
      await user.click(within(dialog).getByRole("checkbox", { name: "Clear the probation end date (7 Sep 2021)" }));
      expect(within(dialog).getByText("Probation end date")).toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: "Update" }));
      expect(network.jobInfo).toHaveBeenCalledWith({ employmentTypeId: 5, probationEndDate: "" });
    });

    it("leaves it on the record when not asked to clear it", async () => {
      showRecord({});
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await pick("Employment type", "Part Time");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Update" }));
      expect(network.jobInfo).toHaveBeenCalledWith({ employmentTypeId: 5 });
    });

    // As the probation end date: shown, kept, and cleared only when asked.
    it("shows a kept agreement end date, and clears it only when asked", async () => {
      showRecord({ agreementEndDate: "2027-01-01" });
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByDisplayValue("1 Jan 2027")).toBeInTheDocument();
      await pick("Employment type", "Part Time");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      const dialog = screen.getByRole("dialog", { name: "Confirm update" });
      await user.click(within(dialog).getByRole("checkbox", { name: "Clear the agreement end date (1 Jan 2027)" }));
      expect(within(dialog).getByText("Agreement end date")).toBeInTheDocument();
      // A cleared date can wait for a later date too.
      expect(within(dialog).getByRole("radio", { name: "Apply on a date" })).toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: "Update" }));
      expect(network.jobInfo).toHaveBeenCalledWith({ employmentTypeId: 5, agreementEndDate: "" });
    });
  });

  it("asks when and why someone is leaving when their status moves to Marked leaver", async () => {
    show();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await pick("Employee status", "Marked leaver");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(screen.getByText("Last day in office is required")).toBeInTheDocument();
    expect(screen.getByText("Resignation reason is required")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  describe("relocation", () => {
    it("shows the earlier employment's details beside the option, without ticking it", async () => {
      network.records = [earlier()];
      show();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.queryByText(NO_EARLIER)).toBeNull();

      await user.click(screen.getByRole("button", { name: "Details of earlier employment LK100001" }));
      const panel = screen.getByRole("dialog", { name: "Details of earlier employment LK100001" });
      const rows = Array.from(panel.querySelectorAll("dt")).map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]);
      // No sub team, no unit and no additional leads' blank row.
      expect(rows).toEqual([
        ["Employee ID", "LK100001"],
        ["Name", "Jane Perera"],
        ["Designation", "Engineer"],
        ["Company", "WSO2 - Sri Lanka"],
        ["Work location", "Sri Lanka"],
        ["Start date", "2 Jan 2018"],
        ["Lead", "old-lead@example.com"],
        ["Additional leads", "a@example.com, b@example.com"],
        ["Product group", "Engineering"],
        ["Team", "Platform"],
      ]);

      await user.keyboard("{Escape}");
      await dialogGone();
      expect(screen.getByRole("checkbox", { name: /Relocation/ })).not.toBeChecked();
    });

    it("names each earlier employment in the picker, newest first", async () => {
      network.records = [
        earlier(),
        earlier({ id: 8, employeeId: "LK100002", startDate: "2019-05-05", firstName: null, lastName: " " }),
      ];
      show();
      await userEvent.click(screen.getByRole("button", { name: "Edit" }));
      fireEvent.mouseDown(screen.getByRole("combobox", { name: "Employee ID (previous)" }));
      const options = within(screen.getByRole("listbox")).getAllByRole("option");
      expect(options.map((o) => o.textContent)).toEqual([
        "LK100002 · started 5 May 2019",
        "LK100001 · Jane Perera · started 2 Jan 2018",
      ]);
    });

    it("says there's none to carry over only once the lookup has answered for the work email", async () => {
      show();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByText(NO_EARLIER)).toBeInTheDocument();
      expect(screen.queryByRole("checkbox", { name: /Relocation/ })).toBeNull();

      // A new address isn't looked up until it's left, and an incomplete one never.
      const email = screen.getByRole("textbox", { name: "Work email" });
      await user.clear(email);
      await user.type(email, "jane.p@example.com");
      expect(screen.queryByText(NO_EARLIER)).toBeNull();
      await user.tab();
      expect(screen.getByText(NO_EARLIER)).toBeInTheDocument();

      await user.clear(email);
      await user.type(email, "jane.p");
      await user.tab();
      expect(screen.queryByText(NO_EARLIER)).toBeNull();
    });

    // A failure isn't "none".
    it("says when it couldn't check, and asks again", async () => {
      network.recordsFail = true;
      show();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByText("Couldn't check for an earlier employment under this work email.")).toBeInTheDocument();
      expect(screen.queryByText(NO_EARLIER)).toBeNull();
      await user.click(screen.getByRole("button", { name: "Try again" }));
      expect(network.retryRecords).toHaveBeenCalledTimes(1);
    });
  });

  // A saved link the lookup doesn't list, such as an earlier employment that
  // wasn't Permanent, stays unless the edit changes what it rests on. The
  // backend re-checks it only then too.
  describe("a relocation link already on the record", () => {
    const linked = { continuousServiceRecord: 7 } as Partial<Employee>;
    const setJobRole = async (user: ReturnType<typeof userEvent.setup>) => {
      const jobRole = screen.getByRole("textbox", { name: "Job role" });
      await user.clear(jobRole);
      await user.type(jobRole, "Frontend");
    };

    it("is kept when the edit changes neither the work email nor the start date", async () => {
      showRecord(linked);
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await setJobRole(user);
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await user.click(within(screen.getByRole("dialog", { name: "Confirm update" })).getByRole("button", { name: "Update" }));

      expect(network.jobInfo).toHaveBeenCalledWith({ jobRole: "Frontend" });
    });

    it("is dropped when the work email changes and the lookup doesn't list it under the new one", async () => {
      showRecord(linked);
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      const email = screen.getByRole("textbox", { name: "Work email" });
      await user.clear(email);
      await user.type(email, "jane.perera@example.com");
      await user.tab();
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await user.click(within(screen.getByRole("dialog", { name: "Confirm update" })).getByRole("button", { name: "Update" }));

      expect(network.jobInfo).toHaveBeenCalledWith(
        expect.objectContaining({ workEmail: "jane.perera@example.com", continuousServiceRecord: -1 }),
      );
    });
  });

  // Failed, the Lead and Additional leads lists would just be empty.
  it("says when the lead list couldn't be loaded", async () => {
    network.leadsFail = true;
    show();
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(
      screen.getByText("Some of the lists to choose from couldn't be loaded, so a few fields may be missing options."),
    ).toBeInTheDocument();
  });
});
