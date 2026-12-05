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

// Onboarding, single and bulk, as the People App has it. The rules and lists
// are the real ones; only the network is faked.

import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { ServiceRecord } from "../api/useEditorLists";

vi.mock("@api/useUserInfo", () => ({
  useUserInfo: () => ({ data: { privileges: [987, 999] }, isPending: false, isError: false, refetch: () => {} }),
}));
vi.mock("../api/useEmployeeReport", () => ({ isPeopleBackendConfigured: () => true }));

const option = (id: number, label: string) => ({ id, label });
vi.mock("@features/my/api/useOrgReference", () => ({
  useOrgReference: (s: { businessUnitId: number | null; careerFunctionId: number | null }) => ({
    businessUnits: [option(40, "Engineering")],
    teams: s.businessUnitId === 40 ? [option(50, "Platform")] : [],
    subTeams: [],
    units: [],
    careerFunctions: [option(80, "Software")],
    designations: [],
    companies: [option(10, "WSO2 - Sri Lanka")],
    offices: [],
    employmentTypes: [],
    managers: [],
    isLoading: false,
    isError: false,
  }),
}));

const net = vi.hoisted(() => ({
  returning: null as unknown,
  /** The returning-employee check fails; `retryReturning` is its Try again. */
  returningFails: false,
  /** The returning-employee check hasn't answered yet; Next asks with `retryReturning`. */
  returningPending: false,
  retryReturning: vi.fn(),
  /** The employments the relocation lookup finds under a work email. */
  records: [] as ServiceRecord[],
  create: vi.fn(),
  bulk: vi.fn(),
  epfTaken: vi.fn(),
}));
vi.mock("../api/useEditorLists", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api/useEditorLists")>()),
  useEditorLists: () => ({
    companies: [{ id: 10, name: "WSO2 - Sri Lanka", allowedLocations: [{ location: "Sri Lanka", probationPeriod: 6 }] }],
    designations: [{ id: 90, designation: "Software Engineer", jobBand: 7 }],
    employmentTypes: [
      { id: 1, name: "Permanent", isActive: true },
      { id: 3, name: "Internship", isActive: true },
    ],
    houses: [],
    leadershipGroups: [],
    isLoading: false,
    isError: false,
  }),
  // As the real lookup: asked only for a whole address, and nothing until then.
  useServiceRecords: (email: string) =>
    /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())
      ? { data: net.records, isSuccess: true }
      : { data: undefined, isSuccess: false },
  useEpfCheck: () => net.epfTaken,
}));
vi.mock("../api/useOrgChartEntities", () => ({
  useEmployeesBasicInfo: () => ({ data: [{ workEmail: "lead@example.com" }] }),
}));
vi.mock("../api/useOnboarding", () => ({
  useReturningEmployee: (_nic: string, enabled: boolean) =>
    !enabled
      ? { data: undefined, isSuccess: false }
      : net.returningFails
        ? { data: undefined, isSuccess: false, isError: true, isFetching: false, refetch: net.retryReturning }
        : net.returningPending
          ? { data: undefined, isSuccess: false, isError: false, isFetching: true, refetch: net.retryReturning }
          : { data: net.returning, isSuccess: true },
  useCreateEmployee: () => ({ mutateAsync: net.create, isPending: false }),
  // Pending while the upload is out, as the real mutation is.
  useBulkOnboard: useBulkOnboardMock,
}));

function useBulkOnboardMock() {
  const [isPending, setPending] = useState(false);
  const mutateAsync = async (file: File) => {
    setPending(true);
    try {
      return await net.bulk(file);
    } finally {
      setPending(false);
    }
  };
  return { mutateAsync, isPending };
}

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { default: SingleOnboardingPage } = await import("./SingleOnboardingPage");
const { default: BulkOnboardingPage } = await import("./BulkOnboardingPage");

const show = (page: React.ReactNode) =>
  render(
    <NotificationsProvider>
      <MemoryRouter>{page}</MemoryRouter>
    </NotificationsProvider>,
  );

const pick = async (field: string | RegExp, choice: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: field }));
  await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: choice }));
};
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });
const setDate = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function fillPersonal() {
  await pick(/Title/, "Ms");
  type(/First name/, "Jane");
  type(/Last name/, "Perera");
  type(/NIC\/Passport/, "199012345678");
  setDate(/Date of birth/, "1990-01-01");
  await pick(/Gender/, "Female");
  type(/Nationality/, "Sri Lankan");
}

// Everything the job step needs, so only what a test adds can hold Next back.
async function fillJob(user: ReturnType<typeof userEvent.setup>) {
  await pick("Employment type", "Permanent");
  setDate(/Start date/, "2026-12-01");
  await pick("Company", "WSO2 - Sri Lanka");
  await user.click(screen.getByRole("combobox", { name: "Work location" }));
  await user.click(screen.getByRole("option", { name: "Sri Lanka" }));
  await pick("Product group", "Engineering");
  await pick("Team", "Platform");
  await pick("Career function", "Software");
  await pick("Designation", "Software Engineer (JB 7)");
  await user.click(screen.getByRole("combobox", { name: "Lead" }));
  await user.click(screen.getByRole("option", { name: "lead@example.com" }));
}

beforeEach(() => {
  net.returning = { latestEmployment: null, isCurrentEmployee: false, formerWorkEmail: null };
  net.returningFails = false;
  net.returningPending = false;
  net.records = [];
  net.retryReturning.mockReset().mockResolvedValue({ isSuccess: false, isError: true });
  net.create.mockReset().mockResolvedValue(undefined);
  net.bulk.mockReset();
  net.epfTaken.mockReset().mockResolvedValue(false);
});

// Each of these clicks through the wizard: 1–3 seconds alone, past the default
// 5 when the whole suite runs at once or on CI's smaller machines.
// The first width cap above an element, or null when it can use the page's full width.
const widthCap = (el: HTMLElement) => {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const cap = getComputedStyle(e).maxWidth;
    if (cap && cap !== "none") return cap;
  }
  return null;
};

describe("Single onboarding", { timeout: 20_000 }, () => {
  it("uses the page's full width, as the other People Ops pages do", () => {
    show(<SingleOnboardingPage />);
    expect(widthCap(screen.getByText("Personal info"))).toBeNull();
  });

  it("won't move on until the personal details are complete, and fills the full name", async () => {
    show(<SingleOnboardingPage />);
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Title is required")).toBeInTheDocument();
    expect(screen.getByText("NIC/Passport is required")).toBeInTheDocument();
    await fillPersonal();
    expect(screen.getByRole("textbox", { name: /Full name/ })).toHaveValue("Jane Perera");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Employment")).toBeInTheDocument();
  });

  // As on the profile cards and across One WSO2: each problem under its field.
  it("says a contact's problems under its fields once Next is pressed", async () => {
    show(<SingleOnboardingPage />);
    await fillPersonal();
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    type(/^Name/, "Sam");
    type(/^Mobile/, "07x");
    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByRole("textbox", { name: /^Relationship/ })).toHaveAccessibleDescription("Relationship is required");
    expect(screen.getByRole("textbox", { name: /^Mobile/ })).toHaveAccessibleDescription("Invalid mobile number format");
    expect(screen.getByRole("textbox", { name: /^Name/ })).not.toHaveAccessibleDescription();
    expect(screen.queryByText(/Fill in every required field/)).toBeNull();
    expect(screen.queryByText("Employment")).toBeNull();
  });

  // As on the Me page: an email keyboard or a number pad on a phone.
  it("asks a phone for the email keyboard or number pad where they fit", async () => {
    show(<SingleOnboardingPage />);
    await userEvent.click(screen.getByRole("button", { name: "Add contact" }));
    const modeOf = (name: RegExp) => screen.getByRole("textbox", { name }).getAttribute("inputmode");
    expect(modeOf(/Personal email/)).toBe("email");
    expect(modeOf(/Personal phone/)).toBe("tel");
    expect(modeOf(/Resident number/)).toBe("tel");
    expect(modeOf(/Mobile/)).toBe("tel");
    expect(modeOf(/Telephone/)).toBe("tel");
    expect(modeOf(/City/)).toBeNull();
  });

  it("creates the employee once the job details are in and it's confirmed", async () => {
    show(<SingleOnboardingPage />);
    const user = userEvent.setup();
    await fillPersonal();
    await user.click(screen.getByRole("button", { name: "Next" }));

    await fillJob(user);
    // Six months' probation at this location, from the start date.
    expect(screen.getByLabelText(/Probation end date/)).toHaveValue("2027-06-01");
    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(screen.getByText("Not created yet — added later")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create employee" }));
    expect(screen.getByText("Are you sure you want to create this employee?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirm" }));

    await waitFor(() => expect(net.create).toHaveBeenCalledTimes(1));
    expect(net.create.mock.calls[0][0]).toMatchObject({
      firstName: "Jane",
      workEmail: undefined,
      employmentTypeId: 1,
      startDate: "2026-12-01",
      probationEndDate: "2027-06-01",
      companyId: 10,
      workLocation: "Sri Lanka",
      businessUnitId: 40,
      teamId: 50,
      designationId: 90,
      managerEmail: "lead@example.com",
      personalInfo: { nicOrPassport: "199012345678", fullName: "Jane Perera", gender: "Female" },
    });
    expect(await screen.findByText("Employee created successfully!")).toBeInTheDocument();
  });

  // Internship is usually picked before the start date; the date used to stay empty.
  it("works an intern's agreement end date out from the start date and length", async () => {
    show(<SingleOnboardingPage />);
    await fillPersonal();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await pick("Employment type", "Internship");
    const agreement = () => screen.getByRole("textbox", { name: "Agreement end date" });
    expect(agreement()).toHaveValue("");
    expect(screen.getByText("Pick a start date to work it out")).toBeInTheDocument();

    setDate(/Start date/, "2026-12-01");
    expect(agreement()).toHaveValue("1 Jun 2027");
    expect(screen.getByText("Start date + 6 months")).toBeInTheDocument();

    await pick("Internship duration", "3 months");
    expect(agreement()).toHaveValue("1 Mar 2027");
    setDate(/Start date/, "2027-01-15");
    expect(agreement()).toHaveValue("15 Apr 2027");
  });

  it("recognises a returning employee and fills in their former work email", async () => {
    net.returning = {
      latestEmployment: { employeeId: "LK100001", firstName: "Jane", lastName: "Perera", employeeStatus: "Left" },
      isCurrentEmployee: false,
      formerWorkEmail: "jane@example.com",
    };
    show(<SingleOnboardingPage />);
    await fillPersonal();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/Returning employee: Jane Perera \(LK100001\)/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Work email" })).toHaveValue("jane@example.com");
  });

  // Refused at Create otherwise, after the whole form; not blocked, as an
  // earlier email they held is accepted too.
  it("warns, without blocking, when a returning employee's email is changed", async () => {
    net.returning = {
      latestEmployment: { employeeId: "LK100001", firstName: "Jane", lastName: "Perera", employeeStatus: "Left" },
      isCurrentEmployee: false,
      formerWorkEmail: "jane@example.com",
    };
    show(<SingleOnboardingPage />);
    await fillPersonal();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Next" }));
    await fillJob(user);
    await user.clear(screen.getByRole("textbox", { name: "Work email" }));
    await user.tab();
    expect(screen.getByText(/Create will be refused unless they're rehired under a work email/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByRole("button", { name: "Create employee" })).toBeInTheDocument();
  });

  // Left after the NIC/passport is corrected to someone else, it would be the
  // new hire's address: a leaver's counts as free.
  describe("a former work email filled in for an earlier NIC/passport", () => {
    const former = (firstName: string, formerWorkEmail: string) => ({
      latestEmployment: { employeeId: "LK100001", firstName, lastName: "Silva", employeeStatus: "Left" },
      isCurrentEmployee: false,
      formerWorkEmail,
    });
    const someoneNew = { latestEmployment: null, isCurrentEmployee: false, formerWorkEmail: null };
    const email = () => screen.getByRole("textbox", { name: "Work email" });
    const toJobStepAs = async (returning: unknown) => {
      net.returning = returning;
      show(<SingleOnboardingPage />);
      await fillPersonal();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Next" }));
      return user;
    };
    // The lookup answers for whichever NIC/passport it's asked about.
    const correctNicTo = async (user: ReturnType<typeof userEvent.setup>, returning: unknown) => {
      await user.click(screen.getByRole("button", { name: "Back" }));
      net.returning = returning;
      type(/NIC\/Passport/, "200012345678");
      await user.click(screen.getByRole("button", { name: "Next" }));
    };

    it("is taken back when the NIC/passport is corrected to someone new", async () => {
      const user = await toJobStepAs(former("Ann", "ann@example.com"));
      expect(email()).toHaveValue("ann@example.com");
      await correctNicTo(user, someoneNew);
      expect(email()).toHaveValue("");
      expect(screen.queryByText(/This work email belonged to/)).toBeNull();
    });

    it("gives way to the next former employee's", async () => {
      const user = await toJobStepAs(former("Ann", "ann@example.com"));
      await correctNicTo(user, former("Bea", "bea@example.com"));
      expect(email()).toHaveValue("bea@example.com");
    });

    it("is left alone once the admin has changed it", async () => {
      const user = await toJobStepAs(former("Ann", "ann@example.com"));
      await user.clear(email());
      await user.type(email(), "ann.silva@example.com");
      await user.tab();
      await correctNicTo(user, someoneNew);
      expect(email()).toHaveValue("ann.silva@example.com");
    });
  });

  // Failed, it would read as a new joiner: no notice, no former email filled in.
  it("says when it couldn't check for a returning employee, and asks again", async () => {
    net.returningFails = true;
    show(<SingleOnboardingPage />);
    await fillPersonal();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Couldn't check whether this NIC/passport belongs to a former employee.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(net.retryReturning).toHaveBeenCalledTimes(1);
  });

  // Kept with the email gone, the link would be sent unseen and refused:
  // "A continuous service record can only be linked when a work email is given".
  it("drops the relocation link when the work email is cleared", async () => {
    net.records = [
      { id: 7, employeeId: "LK100001", startDate: "2018-01-02", employeeStatus: "Left", firstName: "Jane", lastName: "Perera" },
    ];
    show(<SingleOnboardingPage />);
    const user = userEvent.setup();
    await fillPersonal();
    await user.click(screen.getByRole("button", { name: "Next" }));
    await fillJob(user);
    const email = screen.getByRole("textbox", { name: "Work email" });
    await user.type(email, "jane@example.com");
    await user.tab();
    await user.click(screen.getByRole("checkbox", { name: /Relocation/ }));

    await user.clear(email);
    await user.tab();
    expect(screen.queryByRole("checkbox", { name: /Relocation/ })).toBeNull();
    // The same email back offers it again, unticked: nothing is linked unseen.
    await user.type(email, "jane@example.com");
    await user.tab();
    expect(screen.getByRole("checkbox", { name: /Relocation/ })).not.toBeChecked();

    await user.clear(email);
    await user.tab();
    await user.click(screen.getByRole("button", { name: "Next" }));
    await user.click(screen.getByRole("button", { name: "Create employee" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(net.create).toHaveBeenCalledTimes(1));
    expect(net.create.mock.calls[0][0].continuousServiceRecord).toBeUndefined();
  });

  it("checks the EPF as it's left", async () => {
    net.epfTaken.mockResolvedValue(true);
    show(<SingleOnboardingPage />);
    await fillPersonal();
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    const epf = screen.getByRole("textbox", { name: "EPF" });
    fireEvent.change(epf, { target: { value: " E-1 " } });
    fireEvent.blur(epf);
    expect(await screen.findByText("EPF already exists")).toBeInTheDocument();
    expect(net.epfTaken).toHaveBeenCalledWith("E-1");
  });

  // Otherwise only the backend stops someone employed now: at Create, after
  // the whole form.
  describe("Next waits for the NIC/passport check", () => {
    const employedNow = {
      latestEmployment: { employeeId: "LK100001", firstName: "Jane", lastName: "Perera", employeeStatus: "Active" },
      isCurrentEmployee: true,
      formerWorkEmail: "jane@example.com",
    };
    const toJobStep = async () => {
      show(<SingleOnboardingPage />);
      await fillPersonal();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Next" }));
      await fillJob(user);
      return user;
    };
    // The check answers when Next asks, and the page reads that answer from then on.
    const answersWith = (returning: unknown) =>
      net.retryReturning.mockImplementation(async () => {
        net.returningPending = false;
        net.returning = returning;
        return { isSuccess: true, data: returning };
      });

    // The job fields are complete, so only the block can hold Next back.
    it("refuses someone employed now on the answer it already has", async () => {
      net.returning = employedNow;
      const user = await toJobStep();
      expect(screen.getByText(/who is Active. They can't be onboarded again./)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(screen.queryByRole("button", { name: "Create employee" })).toBeNull();
      expect(net.retryReturning).not.toHaveBeenCalled();
    });

    it("won't move on while the check has failed, and asks again", async () => {
      net.returningFails = true;
      const user = await toJobStep();
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(net.retryReturning).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("button", { name: "Create employee" })).toBeNull();
      expect(screen.getByText(/^Couldn't check whether this NIC\/passport belongs/)).toBeInTheDocument();
    });

    it("waits for an unanswered check, then refuses someone employed now", async () => {
      net.returningPending = true;
      answersWith(employedNow);
      const user = await toJobStep();
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(net.retryReturning).toHaveBeenCalledWith({ cancelRefetch: false });
      expect(await screen.findByText(/who is Active. They can't be onboarded again./)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Create employee" })).toBeNull();
    });

    // The notice and the work email it fills in are seen before moving on.
    it("holds the step once for a returning employee it has only just found", async () => {
      net.returningPending = true;
      answersWith({
        latestEmployment: { employeeId: "LK100001", firstName: "Jane", lastName: "Perera", employeeStatus: "Left" },
        isCurrentEmployee: false,
        formerWorkEmail: "jane@example.com",
      });
      const user = await toJobStep();
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByText(/^Returning employee: Jane Perera/)).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Work email" })).toHaveValue("jane@example.com");
      expect(screen.queryByRole("button", { name: "Create employee" })).toBeNull();

      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByRole("button", { name: "Create employee" })).toBeInTheDocument();
    });

    // Corrected from a former employee's NIC/passport, the email filled in
    // for them is taken back, and seen to be.
    it("holds the step once when an answer that only arrives now takes back a work email", async () => {
      net.returning = {
        latestEmployment: { employeeId: "LK100001", firstName: "Ann", lastName: "Silva", employeeStatus: "Left" },
        isCurrentEmployee: false,
        formerWorkEmail: "ann@example.com",
      };
      show(<SingleOnboardingPage />);
      await fillPersonal();
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: "Next" }));
      await fillJob(user);
      await user.click(screen.getByRole("button", { name: "Back" }));
      net.returningPending = true;
      answersWith({ latestEmployment: null, isCurrentEmployee: false, formerWorkEmail: null });
      type(/NIC\/Passport/, "200012345678");
      await user.click(screen.getByRole("button", { name: "Next" }));

      await user.click(screen.getByRole("button", { name: "Next" }));
      await waitFor(() => expect(screen.getByRole("textbox", { name: "Work email" })).toHaveValue(""));
      expect(screen.queryByRole("button", { name: "Create employee" })).toBeNull();
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByRole("button", { name: "Create employee" })).toBeInTheDocument();
    });

    it("waits for an unanswered check, then moves on for someone new", async () => {
      net.returningPending = true;
      answersWith({ latestEmployment: null, isCurrentEmployee: false, formerWorkEmail: null });
      const user = await toJobStep();
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByRole("button", { name: "Create employee" })).toBeInTheDocument();
    });
  });

  describe("Next waits for the EPF check", () => {
    const toJobStep = async (user: ReturnType<typeof userEvent.setup>) => {
      show(<SingleOnboardingPage />);
      await fillPersonal();
      await user.click(screen.getByRole("button", { name: "Next" }));
      await fillJob(user);
    };

    it("stays on the step when Next is clicked straight after typing a taken EPF", async () => {
      let answer!: (taken: boolean) => void;
      net.epfTaken.mockReturnValueOnce(new Promise<boolean>((resolve) => (answer = resolve)));
      const user = userEvent.setup();
      await toJobStep(user);
      await user.type(screen.getByRole("textbox", { name: "EPF" }), "E-1");
      // Leaving the field and Next are one click, and share one check.
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(screen.getByRole("button", { name: "Checking EPF…" })).toBeDisabled();

      await act(async () => answer(true));
      expect(screen.getByText("EPF already exists")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
      expect(screen.queryByRole("button", { name: "Create employee" })).toBeNull();
      expect(net.epfTaken).toHaveBeenCalledTimes(1);
    });

    it("stays when the check fails, and asks again on the next Next", async () => {
      net.epfTaken.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(false);
      const user = userEvent.setup();
      await toJobStep(user);
      await user.type(screen.getByRole("textbox", { name: "EPF" }), "E-1");
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByText("Failed to validate EPF")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Create employee" })).toBeNull();

      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByRole("button", { name: "Create employee" })).toBeInTheDocument();
      expect(net.epfTaken).toHaveBeenCalledTimes(2);
    });

    it("doesn't ask again about an EPF already checked", async () => {
      const user = userEvent.setup();
      await toJobStep(user);
      await user.type(screen.getByRole("textbox", { name: "EPF" }), "E-1");
      await user.tab();
      await waitFor(() => expect(net.epfTaken).toHaveBeenCalledTimes(1));
      await user.click(screen.getByRole("button", { name: "Next" }));
      expect(await screen.findByRole("button", { name: "Create employee" })).toBeInTheDocument();
      expect(net.epfTaken).toHaveBeenCalledTimes(1);
    });
  });
});

describe("Bulk onboarding", () => {
  const csv = (body: string) => new File([body], "joiners.csv", { type: "text/csv" });
  const rows = "firstName,lastName\nJane,Perera\nSam,Silva\n";

  it("says how many rows a file has, and how many were created", async () => {
    net.bulk.mockResolvedValue({ created: 2, skipped: 0 });
    show(<BulkOnboardingPage />);
    await userEvent.upload(screen.getByLabelText("CSV file"), csv(rows));
    expect(await screen.findByText("2 data rows detected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Upload & create" }));
    expect(await screen.findByText("Upload complete")).toBeInTheDocument();
    expect(screen.getByText("employees created")).toBeInTheDocument();
  });

  it("lists a refused file's problems by row, with whose row it is", async () => {
    net.bulk.mockRejectedValue(
      new HttpError("u", 400, JSON.stringify([
        { row: 3, field: "team", message: "Unknown team" },
        { row: 3, field: "company", message: "Unknown company" },
      ])),
    );
    show(<BulkOnboardingPage />);
    await userEvent.upload(screen.getByLabelText("CSV file"), csv(rows));
    await userEvent.click(await screen.findByRole("button", { name: "Upload & create" }));
    expect(await screen.findByText(/2 errors across 1 row\. Fix all issues listed below and re-upload/)).toBeInTheDocument();
    expect(screen.getByText(/· Sam Silva/)).toBeInTheDocument();
    expect(screen.getByText(/Unknown company/)).toBeInTheDocument();
  });

  it("shows the backend's own reason for anything else", async () => {
    net.bulk.mockRejectedValue(new HttpError("u", 500, JSON.stringify({ message: "Concurrent upload conflict — please retry" })));
    show(<BulkOnboardingPage />);
    await userEvent.upload(screen.getByLabelText("CSV file"), csv(rows));
    await userEvent.click(await screen.findByRole("button", { name: "Upload & create" }));
    expect(await screen.findByText(/Concurrent upload conflict — please retry/)).toBeInTheDocument();
  });

  // Its answer would be shown as the dropped file's, and its row errors
  // named from the dropped file's rows.
  it("ignores a file dropped while one is uploading", async () => {
    let finish: (result: unknown) => void = () => {};
    net.bulk.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    show(<BulkOnboardingPage />);
    await userEvent.upload(screen.getByLabelText("CSV file"), csv(rows));
    await userEvent.click(await screen.findByRole("button", { name: "Upload & create" }));
    expect(await screen.findByRole("button", { name: "Uploading…" })).toBeDisabled();

    const other = new File(["firstName,lastName\nAli,Khan\n"], "other.csv", { type: "text/csv" });
    fireEvent.drop(screen.getByText("2 data rows detected"), { dataTransfer: { files: [other] } });
    await expect(screen.findByText("1 data row detected", {}, { timeout: 300 })).rejects.toThrow();
    expect(screen.getByText("2 data rows detected")).toBeInTheDocument();

    await act(async () => finish({ created: 2, skipped: 0 }));
    expect(await screen.findByText("Upload complete")).toBeInTheDocument();
  });

  it("refuses a file that isn't a CSV", async () => {
    show(<BulkOnboardingPage />);
    await userEvent.upload(screen.getByLabelText("CSV file"), new File(["x"], "joiners.xlsx"), { applyAccept: false });
    expect(await screen.findByText("Only .csv files are supported.")).toBeInTheDocument();
  });
});
