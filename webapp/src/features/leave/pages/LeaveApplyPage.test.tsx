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
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";

const appConfigData = {
  cachedEmails: {
    mandatoryMails: [{ email: "lead@example.com", thumbnail: null }],
    optionalMails: [
      { email: "lead@example.com", thumbnail: null },
      { email: "buddy@example.com", thumbnail: null },
      { email: "scrum@example.com", thumbnail: null },
    ],
  },
};

const state = { employeesLoading: false, employeesFailed: false, sickPending: false };
// Upload limits arrive with the app config on a current backend; a test can drop them.
const limits = { sickNoteMaxBytes: 5 * 1024 * 1024, sickNoteContentTypes: ["application/pdf", "image/jpeg", "image/png"] };
const configState = { withLimits: true };

const employeeList = [
  {
    workEmail: "here@example.com",
    firstName: "Still",
    lastName: "Here",
    employeeThumbnail: "https://photos.test/still.jpg",
    employeeStatus: "Active",
  },
  { workEmail: "going@example.com", firstName: "Marked", lastName: "Leaver", employeeThumbnail: "", employeeStatus: "Marked leaver" },
  { workEmail: "gone@example.com", firstName: "Long", lastName: "Gone", employeeThumbnail: "", employeeStatus: "Left" },
];

// Mutable so a test can move the employee and check what changes with them.
// `privileges` feeds the REAL useLeaveGate — this file does not mock it — and
// the gate is what decides whether a successful submit navigates to My history.
// EMPLOYEE (987) can see it; a People-Ops-only account (789) cannot.
const user = { location: "Sri Lanka" as string | null, privileges: [987] as number[] };

// Who the availability check says is on leave; undefined means it has not answered.
const handoverAvailability: { onLeave?: string[]; failed?: boolean } = {};
const employeesRefetch = vi.fn();
// One error object, as React Query keeps the same one until the next attempt.
const AVAILABILITY_ERROR = new Error("HTTP 503");
const availabilityRefetch = vi.fn();
vi.mock("../api/useLeaveData", () => ({
  useLeaveUserInfo: () => ({
    data: {
      workEmail: "me@example.com",
      leadEmail: "lead@example.com",
      location: user.location,
      privileges: user.privileges,
    },
    isPending: false,
    isError: false,
  }),
  useLeaveAppConfig: () => ({
    data: configState.withLimits ? { ...appConfigData, ...limits } : appConfigData,
    isPending: false, isError: false }),
  useLeaveEmployees: () => ({
    data: state.employeesLoading ? undefined : employeeList,
    // Both flags, as React Query reports them: a fetching query is pending AND
    // loading; a disabled one is pending but not loading, because it never
    // fetches.
    isPending: state.employeesLoading,
    isLoading: state.employeesLoading,
    isError: state.employeesFailed,
    refetch: employeesRefetch,
  }),
  useLeaveEntitlement: () => ({ data: undefined, isPending: false, isError: false }),
  useHandoverAvailability: () => ({
    data: handoverAvailability.onLeave ? { onLeave: handoverAvailability.onLeave } : undefined,
    isError: Boolean(handoverAvailability.failed),
    error: handoverAvailability.failed ? AVAILABILITY_ERROR : null,
    refetch: availabilityRefetch,
  }),
}));
const submitMutate = vi.fn();
const sickMutate = vi.fn();
const validation = { workingDays: 1 as number };
vi.mock("../api/useLeaveMutations", () => ({
  useValidateLeave: () => ({
    mutateAsync: () => Promise.resolve(validation),
    mutate: vi.fn(),
    data: undefined,
    isPending: false,
    reset: vi.fn(),
  }),
  useSubmitLeave: () => ({
    mutate: submitMutate,
    isPending: false,
    isError: false,
    error: null,
  }),
  useSubmitSickLeave: () => ({
    mutate: sickMutate,
    isPending: state.sickPending,
    isError: false,
    error: null,
  }),
}));
vi.mock("../components/LeaveShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("../components/LeaveBalanceSummary", () => ({ default: () => null }));

beforeEach(() => {
  handoverAvailability.onLeave = undefined;
  handoverAvailability.failed = false;
  state.employeesFailed = false;
  employeesRefetch.mockClear();
  availabilityRefetch.mockClear();
  submitMutate.mockClear();
  sickMutate.mockClear();
  configState.withLimits = true;
  state.sickPending = false;
  user.location = "Sri Lanka";
});

const { default: LeaveApplyPage } = await import("./LeaveApplyPage");
const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");

function show() {
  return render(
    // A Router because a successful submit navigates to My history — see the
    // "where a submitted request lands" tests below.
    <MemoryRouter initialEntries={["/me/leave/apply/general"]}>
      <QueryClientProvider client={new QueryClient()}>
        <NotificationsProvider>
          <Routes>
            <Route path="/me/leave/apply/general" element={<LeaveApplyPage />} />
            <Route path="/me/leave/history/general" element={<div>my history</div>} />
          </Routes>
        </NotificationsProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

// Who takes over is required before anything posts, so every test that gets
// as far as the confirmation fills in one row first.
// fireEvent rather than userEvent: typing key by key into a windowed picker is
// slow enough to push the longer tests past their timeout on a busy machine.
async function fillHandover(_u?: unknown, person = "Still Here", note = "Payroll approvals", row = 1) {
  const field = screen.getByRole("combobox", { name: `Person taking over, row ${row}` });
  fireEvent.change(field, { target: { value: person.split(" ")[0] } });
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(person) }));
  fireEvent.change(screen.getByRole("textbox", { name: `Work they'll take over, row ${row}` }), {
    target: { value: note },
  });
}

// L3. The backend returns optionalMails — whoever was copied on this person's
// last request. The source pre-selects them so a repeat request notifies the
// same people; starting empty quietly notifies fewer people than the standalone
// app on every default submission.
describe("who gets notified by default", () => {
  it("pre-selects the people copied on the last request", async () => {
    show();
    await waitFor(() => {
      expect(screen.getByText("buddy@example.com")).toBeInTheDocument();
    });
    expect(screen.getByText("scrum@example.com")).toBeInTheDocument();
  });

  it("lists the lead once, and as a chip that cannot be removed", async () => {
    // lead@example.com is in BOTH the mandatory and optional lists, but must
    // show once, as a chip that can't be removed: the backend always notifies
    // the lead.
    show();
    await waitFor(() => expect(screen.getByText("buddy@example.com")).toBeInTheDocument());

    const leadChips = screen.getAllByText("lead@example.com");
    expect(leadChips).toHaveLength(1);
    const chip = leadChips[0].closest(".MuiChip-root");
    expect(chip?.querySelector(".MuiChip-deleteIcon")).toBeNull();

    // A seeded one can be removed.
    const buddy = screen.getByText("buddy@example.com").closest(".MuiChip-root");
    expect(buddy?.querySelector(".MuiChip-deleteIcon")).not.toBeNull();
  });
});

// Prod's mandatoryMails carries the leave group alongside the lead, and the
// backend sends the lead first. The group is where the absence is ANNOUNCED and
// the lead is who ACTS on it, so the announcement reads better at the front.
// Staging has no group, which is why this is covered here rather than by eye.
describe("the order of the always-notified chips", () => {
  const original = appConfigData.cachedEmails.mandatoryMails;
  afterEach(() => {
    appConfigData.cachedEmails.mandatoryMails = original;
  });

  it("puts the leave group before the lead, whatever order the backend sends", async () => {
    appConfigData.cachedEmails.mandatoryMails = [
      { email: "lead@example.com", thumbnail: null },
      { email: "leave-group@example.com", thumbnail: null },
    ];
    show();
    await waitFor(() => expect(screen.getByText("leave-group@example.com")).toBeInTheDocument());

    const order = [...document.querySelectorAll(".MuiChip-root")]
      .map((c) => c.textContent?.trim())
      .filter((s) => s === "lead@example.com" || s === "leave-group@example.com");
    expect(order).toEqual(["leave-group@example.com", "lead@example.com"]);
  });

  // The lead is found by address, not by position, so a backend that already
  // sends the group first must not have the two swapped back.
  it("leaves a list that is already group-first alone", async () => {
    appConfigData.cachedEmails.mandatoryMails = [
      { email: "leave-group@example.com", thumbnail: null },
      { email: "lead@example.com", thumbnail: null },
    ];
    show();
    await waitFor(() => expect(screen.getByText("leave-group@example.com")).toBeInTheDocument());

    const order = [...document.querySelectorAll(".MuiChip-root")]
      .map((c) => c.textContent?.trim())
      .filter((s) => s === "lead@example.com" || s === "leave-group@example.com");
    expect(order).toEqual(["leave-group@example.com", "lead@example.com"]);
  });
});

// L5. The employees call asks for Left as well, because historical rows need
// resolving — but the source drops them again before offering recipients
// (NotifyPeople.tsx:107). Without that filter the picker offers to email people
// who have gone.
describe("who can be picked", () => {
  it("offers people who are still here, and not the leavers", async () => {
    const user = userEvent.setup();
    show();
    const field = screen.getByPlaceholderText("Add people to notify (optional)");
    await user.click(field);
    await user.type(field, "@example.com");

    await waitFor(() => expect(screen.getByText("here@example.com")).toBeInTheDocument());
    expect(screen.getByText("going@example.com")).toBeInTheDocument();
    expect(screen.queryByText("gone@example.com")).toBeNull();
  });
});

/** Sets a date field the way a completed pick or a fully typed date does. */
function setDate(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

// GeneralLeave.tsx:165-189. The port disabled the button instead, which tells
// the reader nothing about what to change.
describe("what happens when the form is not ready", () => {
  it("says why, rather than leaving a dead button", async () => {
    const user = userEvent.setup();
    show();

    // An end date before the start gives zero days. The picker refuses it, so
    // the form holds no end date at all.
    const end = screen.getByLabelText("End");
    setDate(end, "2020-01-01");

    await user.click(screen.getByRole("button", { name: /Submit Leave/ }));
    expect(await screen.findByText("Please select start and end dates")).toBeInTheDocument();
    expect(submitMutate).not.toHaveBeenCalled();
  });
});

// LeaveApplyPage.tsx:401-406. Moving the start date forward drags the end
// date along so it never trails behind — but only while the end date is still
// where the sync left it. Moving the start date back must bring the end date
// back too, or a corrected single-day pick quietly turns into a multi-day one.
describe("keeping the end date in sync with the start date", () => {
  it("brings the end date back when the start date moves back to it", async () => {
    show();

    const start = screen.getByLabelText("Start");
    const end = screen.getByLabelText("End");
    const originalStart = (start as HTMLInputElement).value;

    // Start jumps forward past the (still-default) end date; end follows.
    setDate(start, "2030-06-15");
    expect(end).toHaveValue("2030-06-15");

    // Start is corrected back to where it began; end should follow back down
    // rather than leaving a stale, later end date behind.
    setDate(start, originalStart);
    expect(end).toHaveValue(originalStart);
  });

  it("leaves an end date the user deliberately picked alone", async () => {
    show();

    const start = screen.getByLabelText("Start");
    const end = screen.getByLabelText("End");

    setDate(start, "2030-06-15");
    expect(end).toHaveValue("2030-06-15");

    // The user picks their own, later end date.
    setDate(end, "2030-06-20");

    // Nudging the start date forward again must not clobber that choice.
    setDate(start, "2030-06-16");
    expect(end).toHaveValue("2030-06-20");
  });
});

// GeneralLeave.tsx:222-229 — nothing is posted until this is answered.
describe("the confirmation before posting", () => {
  it("names the type, the days, the range and the portion", async () => {
    const user = userEvent.setup();
    show();

    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(user);
    await user.click(screen.getByRole("button", { name: /Submit Leave/ }));

    expect(await screen.findByText("Do you want to submit this leave?")).toBeInTheDocument();
    // "Casual/Annual" because this fixture sits in Sri Lanka.
    expect(screen.getByText(/Casual\/Annual request for 1 working day \(/)).toBeInTheDocument();
    expect(screen.getByText(/Full day\)/)).toBeInTheDocument();
    expect(submitMutate).not.toHaveBeenCalled();
  });

  it("posts only after Yes", async () => {
    const user = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(user);
    await user.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await user.click(await screen.findByRole("button", { name: "Yes" }));
    expect(submitMutate).toHaveBeenCalledTimes(1);
  });

  // Requested behaviour: show them the request they just made. Untested until
  // now — the fixture carried no privileges, so the gate refused My history and
  // the navigation silently never fired.
  it("lands on My history after a successful submit", async () => {
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(u);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    submitMutate.mock.calls[0][1].onSuccess();
    expect(await screen.findByText("my history")).toBeInTheDocument();
  });

  // A People-Ops-only account may APPLY for general leave but may not open My
  // history (route.ts:58 lists them, route.ts:110 does not). Navigating them
  // there would hand them to LeaveKindRoute's refusal and bounce them
  // somewhere arbitrary, so the form stays put and the message is the feedback.
  it("stays on the form when the visitor may not see My history", async () => {
    user.privileges = [789];
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(u);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    submitMutate.mock.calls[0][1].onSuccess();
    // waitFor + getBy, not findBy: findBy resolves the instant the element is
    // there, which is before a navigation has had the chance to unmount it.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeInTheDocument(),
    );
    expect(screen.queryByText("my history")).not.toBeInTheDocument();
    user.privileges = [987];
  });

  // THE bug. The source resets dates, type, portion and the comment after a
  // submit and deliberately leaves the recipients (GeneralLeave.tsx:150-155).
  // Clearing them here emptied more than the chips: `seeded` is a ref, so they
  // were never re-seeded, the NEXT submit sent an empty emailRecipients, and
  // the backend stored that as the copyEmailList it later hands back as
  // optionalMails — so the suggestions disappeared for good.
  it("keeps the recipients after a submit, so the next one still carries them", async () => {
    // People Ops, so the form is not navigated away from — the chips surviving
    // is only observable on a screen that stays mounted.
    user.privileges = [789];
    const ue = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByText("buddy@example.com")).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(ue);
    await ue.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await ue.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());

    const sent = submitMutate.mock.calls[0][0].emailRecipients;
    expect(sent).toContain("buddy@example.com");
    expect(sent).toContain("scrum@example.com");

    // Drive the success path the way React Query would, then check the chips
    // survived it — a People-Ops account stays on this form afterwards.
    submitMutate.mock.calls[0][1].onSuccess();
    await waitFor(() => expect(screen.getByText("buddy@example.com")).toBeInTheDocument());
    expect(screen.getByText("scrum@example.com")).toBeInTheDocument();
    user.privileges = [987];
  });

  // The sabbatical form had this call site and not this message, so it went
  // quiet on success. Pinned on both forms: the source raises it from inside the
  // submitLeave thunk (leave.ts:150-156), so it is not optional per screen.
  it("confirms the request was submitted", async () => {
    const user = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(user);
    await user.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await user.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    // Drive the mutation's own success path, the way React Query would.
    submitMutate.mock.calls[0][1].onSuccess();
    const message = await screen.findByText("Leave request submitted successfully!");
    const alert = message.closest(".MuiAlert-root");
    expect(alert?.className).toMatch(/AlertSuccess|standardSuccess|filledSuccess/);
  });

  it("posts nothing after No", async () => {
    const user = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(user);
    await user.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await user.click(await screen.findByRole("button", { name: "No" }));
    expect(submitMutate).not.toHaveBeenCalled();
    // MUI keeps the dialog mounted through its close transition.
    await waitFor(() =>
      expect(screen.queryByText("Do you want to submit this leave?")).toBeNull(),
    );
  });
});

// The running app renders every picker as photo + name + address
// (NotifyPeople.tsx:168-186). The port listed bare addresses, having fetched
// firstName, lastName and employeeThumbnail and then discarded them.
describe("picking someone to notify", () => {
  async function openPicker() {
    const user = userEvent.setup();
    show();
    const field = screen.getByPlaceholderText("Add people to notify (optional)");
    await user.click(field);
    return { user, field };
  }

  it("shows a name and a photo, not just an address", async () => {
    const { user, field } = await openPicker();
    await user.type(field, "@example.com");

    const option = await screen.findByText("Still Here");
    expect(option).toBeInTheDocument();
    const row = option.closest("li");
    expect(row?.querySelector("img")).toHaveAttribute("src", "https://photos.test/still.jpg");
    // The thumbnails are Google-hosted and 403 without this.
    expect(row?.querySelector("img")).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(row?.textContent).toContain("here@example.com");
  });

  it("can be searched by name, now that names are what is on screen", async () => {
    const { user, field } = await openPicker();
    // Pasted in one go: typed letter by letter, "M" alone would match here@example.com.
    await user.click(field);
    await user.paste("Marked");
    expect(await screen.findByText("Marked Leaver")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Still Here")).toBeNull());
  });

  it("still finds someone by address", async () => {
    const { user, field } = await openPicker();
    await user.type(field, "here@");
    expect(await screen.findByText("Still Here")).toBeInTheDocument();
  });
});

// The leave type buttons are the most-read copy on this form, and what a type
// is called depends on where the employee sits — LeaveSelection.tsx:57-109
// pairs each location's types with its own LeaveLabel. leaveTypeLabel was
// added for exactly this and then wired into the confirmation dialog alone,
// so every button still read the flat report-table name. Asserting the call
// site rather than the helper: the helper's own tests passed throughout.
describe("what a leave type is called where you are", () => {
  it("uses India's names for an employee in India", async () => {
    user.location = "India";
    show();
    expect(await screen.findByRole("button", { name: /Annual \/ Earned/ })).toBeInTheDocument();
    // India's casual is "Casual", not Sri Lanka's "Casual/Annual".
    expect(screen.getByRole("button", { name: /^Casual$/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Casual\/Annual/ })).not.toBeInTheDocument();
  });

  it("uses Spain's names for an employee in Spain", async () => {
    user.location = "Spain";
    show();
    expect(await screen.findByRole("button", { name: /Annual Leave/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Casual Leave/ })).toBeInTheDocument();
  });

  it("uses Sri Lanka's name for an employee in Sri Lanka", async () => {
    show();
    expect(await screen.findByRole("button", { name: /Casual\/Annual/ })).toBeInTheDocument();
  });

  it("falls back to Sri Lanka for a location we don't recognise", async () => {
    user.location = null;
    show();
    expect(await screen.findByRole("button", { name: /Casual\/Annual/ })).toBeInTheDocument();
  });
});

// GeneralLeave.tsx:345-349 puts this next to Submit. Without it nothing on the
// form says what the Public comment switch actually changes.
describe("who can read the comment", () => {
  it("names the excluded group while the comment is private", async () => {
    show();
    expect(
      await screen.findByText(
        "Your comment will be visible to all email recipients except the WSO2 Vacation Group.",
      ),
    ).toBeInTheDocument();
  });

  it("drops the exclusion once the comment is public", async () => {
    show();
    await userEvent.click(await screen.findByRole("switch", { name: /Public comment/ }));
    expect(
      await screen.findByText("Your comment will be visible to all email recipients."),
    ).toBeInTheDocument();
  });
});

// The Notify picker windows its options with react-window
// (VirtualizedListbox), which renders only the visible rows and positions each
// one absolutely. react-window passes that position as a `style` prop, cloned
// onto whatever the option renderer returned.
//
// EmployeeOption is a component, not an <li>, so the clone lands on the
// component's props — and unless it forwards `style` to the element it renders,
// the positioning is silently dropped. Every row then falls into normal flow
// inside a container sized for 36px rows, so the list collapses and the
// overflow paints outside the popup.
describe("the notify picker's option rows", () => {
  async function openNotify() {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByPlaceholderText("Add people to notify (optional)"));
    await user.type(screen.getByPlaceholderText("Add people to notify (optional)"), "@example.com");
  }

  it("positions each row where react-window put it", async () => {
    await openNotify();
    const options = await screen.findAllByRole("option");
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      expect(option.style.position).toBe("absolute");
      expect(option.style.top).not.toBe("");
    }
  });

  // Measured in a headless browser against the real MUI option styles: the two
  // lines and the padding come to 51.94px, so a row needs a 52px slot. It was
  // 36 — one line's worth — and every row overflowed by 16px.
  it("gives each row a slot as tall as the row really is", async () => {
    await openNotify();
    const options = await screen.findAllByRole("option");
    for (const option of options) {
      expect(option.style.height).toBe("52px");
    }
  });

  // Consecutive rows must not overlap, which is what a slot shorter than the
  // row produces.
  it("stacks the rows without overlapping them", async () => {
    await openNotify();
    const tops = (await screen.findAllByRole("option")).map((o) => parseFloat(o.style.top));
    expect(tops.length).toBeGreaterThan(1);
    for (let i = 1; i < tops.length; i++) {
      expect(tops[i] - tops[i - 1]).toBe(52);
    }
  });

  it("keeps the row's own layout while doing so", async () => {
    await openNotify();
    const [first] = await screen.findAllByRole("option");
    // The photo-and-name row still lays out as a flex row.
    expect(first.style.display).toBe("flex");
    expect(first.style.alignItems).toBe("center");
  });
});


// The directory takes a moment. Until it lands the field is unusable — typing
// into it would say there is no such person — so it says so plainly rather than
// looking ready and behaving like an empty address book.
describe("while the people list is still loading", () => {
  it("greys the picker out rather than letting someone type into nothing", () => {
    state.employeesLoading = true;
    show();
    // The placeholder no longer changes while loading — the disabled state and
    // the spinner carry that, and a third signal only made the field flicker
    // between two strings.
    expect(screen.getByPlaceholderText("Add people to notify (optional)")).toBeDisabled();
    state.employeesLoading = false;
  });

  it("shows a spinner in the field, not only inside an unopened dropdown", () => {
    state.employeesLoading = true;
    show();
    // Named: the field it sits in is disabled, and a disabled input is not in
    // the tab order, so the spinner is the only cue left for anyone not
    // looking at the screen.
    // Both pickers (notify and handover) wait on the same list.
    expect(screen.getAllByRole("progressbar", { name: "Loading options" }).length).toBeGreaterThan(0);
    state.employeesLoading = false;
  });

  it("hands the field over once the list arrives", async () => {
    show();
    const field = screen.getByPlaceholderText("Add people to notify (optional)");
    expect(field).toBeEnabled();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});

// France leave types, the sick note and lead approval.
describe("France leave on Apply", () => {
  const pdf = () => new File(["note"], "note.pdf", { type: "application/pdf" });
  const pick = (file: File) =>
    fireEvent.change(screen.getByTestId("sick-note-input"), { target: { files: [file] } });

  it("offers neither new type in Sri Lanka", () => {
    show();
    expect(screen.queryByText("Compassionate")).toBeNull();
    expect(screen.queryByText("Other Authorized")).toBeNull();
  });

  it("offers both in France", () => {
    user.location = "France";
    show();
    expect(screen.getByText("Compassionate")).toBeInTheDocument();
    expect(screen.getByText("Other Authorized")).toBeInTheDocument();
  });

  it("France options appear once the location loads", () => {
    user.location = null;
    const view = show();
    expect(screen.queryByText("Compassionate")).toBeNull();
    expect(screen.queryByText("Other Authorized")).toBeNull();
    user.location = "France";
    view.rerender(
      <MemoryRouter initialEntries={["/me/leave/apply/general"]}>
        <QueryClientProvider client={new QueryClient()}>
          <NotificationsProvider>
            <Routes>
              <Route path="/me/leave/apply/general" element={<LeaveApplyPage />} />
            </Routes>
          </NotificationsProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText("Compassionate")).toBeInTheDocument();
    expect(screen.getByText("Other Authorized")).toBeInTheDocument();
  });

  it("shows no sick-note field outside France sick leave", () => {
    show();
    expect(screen.queryByTestId("sick-note-input")).toBeNull();
  });

  it("requires a valid file for France sick leave and submits through the sick-leave call", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    await u.click(screen.getByText("Sick Leave"));
    expect(screen.getByTestId("sick-note-input")).toBeInTheDocument();
    const submit = await screen.findByRole("button", { name: /Submit Leave/ });
    expect(submit).toBeDisabled();

    pick(pdf());
    await waitFor(() => expect(submit).toBeEnabled(), { timeout: 3000 });
    await fillHandover(u);
    await u.click(submit);
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    expect(submitMutate).not.toHaveBeenCalled();
    expect(sickMutate).toHaveBeenCalledTimes(1);
    expect(sickMutate.mock.calls[0][0].sickNote.name).toBe("note.pdf");
    expect(sickMutate.mock.calls[0][0].payload.leaveType).toBe("sick");
  });

  it("names the sick-note buttons for what they act on", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    await u.click(screen.getByText("Sick Leave"));
    expect(screen.getByRole("button", { name: "Choose sick note file" })).toBeInTheDocument();
    pick(pdf());
    expect(await screen.findByRole("button", { name: "Change sick note file" })).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Remove sick note" }));
    expect(screen.queryByText("note.pdf")).toBeNull();
    expect(screen.getByRole("button", { name: "Choose sick note file" })).toBeInTheDocument();
  });

  it("shows the sick-note field for a half day too", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    await u.click(screen.getByText("Sick Leave"));
    await u.click(screen.getByRole("button", { name: "First half" }));
    expect(screen.getByTestId("sick-note-input")).toBeInTheDocument();
  });

  it("rejects a file over the limit", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    await u.click(screen.getByText("Sick Leave"));
    const big = new File([new Uint8Array(6 * 1024 * 1024)], "big.pdf", { type: "application/pdf" });
    pick(big);
    expect(await screen.findByText("This file is larger than 5.0 MB.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /Submit Leave/ })).toBeDisabled();
  });

  it("clears the file when the type changes away from sick", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    await u.click(screen.getByText("Sick Leave"));
    pick(pdf());
    expect(await screen.findByText("note.pdf")).toBeInTheDocument();
    await u.click(screen.getByText("Compassionate"));
    await u.click(screen.getByText("Sick Leave"));
    expect(screen.queryByText("note.pdf")).toBeNull();
    expect(await screen.findByRole("button", { name: /Submit Leave/ })).toBeDisabled();
  });

  // The sick-leave call is in flight while Congés Payés, which posts through
  // the other call, is selected: nothing may start a second request.
  it("holds Submit and the leave type while a sick-leave request is in flight", async () => {
    state.sickPending = true;
    user.location = "France";
    show();
    expect(await screen.findByRole("button", { name: /Submitting/ })).toBeDisabled();
    expect(screen.getByText("Compassionate").closest("button")).toBeDisabled();
    expect(screen.getByText("Sick Leave").closest("button")).toBeDisabled();

    // An invalid range normally leaves Submit pressable to explain itself, but
    // not while a request is in flight.
    setDate(screen.getByLabelText("End"), "2020-01-01");
    expect(screen.getByRole("button", { name: /Submitting/ })).toBeDisabled();
  });

  it("keeps Submit disabled while the upload limits are loading", async () => {
    const u = userEvent.setup();
    configState.withLimits = false;
    user.location = "France";
    show();
    await u.click(screen.getByText("Sick Leave"));
    expect(screen.getByText("Loading upload limits…")).toBeInTheDocument();
    expect(screen.queryByText(/0\.0 MB/)).toBeNull();
    expect(await screen.findByRole("button", { name: /Submit Leave/ })).toBeDisabled();
  });

  it("says Other Authorized goes to the lead, and reports it sent", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    await u.click(screen.getByText("Other Authorized"));
    await u.type(screen.getByPlaceholderText(/Tell your lead why/), "Jury service");
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled(), {
      timeout: 3000,
    });
    await fillHandover(u);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    expect(await screen.findByText(/This request goes to your lead for approval/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    submitMutate.mock.calls[0][1].onSuccess();
    expect(
      await screen.findByText("Your request has been sent to your lead for approval."),
    ).toBeInTheDocument();
  });

  it("needs a reason for Other Authorized, and keeps it private", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    // Made public for another type first: picking Other Authorized must undo that.
    await u.click(await screen.findByRole("switch", { name: /Public comment/ }));
    await u.click(screen.getByText("Other Authorized"));
    expect(screen.queryByRole("switch", { name: /Public comment/ })).toBeNull();
    expect(screen.getByText(/never made public/)).toBeInTheDocument();

    // The button reads "Validating…" until the dates are checked, so it is
    // looked up by name each time rather than held.
    const submit = () => screen.getByRole("button", { name: /Submit Leave/ });
    const reason = screen.getByPlaceholderText(/Tell your lead why/);
    await u.type(reason, "Jury service");
    await waitFor(() => expect(submit()).toBeEnabled(), { timeout: 3000 });

    await u.clear(reason);
    await u.type(reason, "   ");
    expect(submit()).toBeDisabled();

    await u.clear(reason);
    await u.type(reason, "Jury service");
    expect(submit()).toBeEnabled();
    await fillHandover(u);
    await u.click(submit());
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    expect(submitMutate.mock.calls[0][0]).toMatchObject({
      leaveType: "other_authorized",
      comment: "Jury service",
      isPublicComment: false,
    });
  });

  it("keeps the comment optional for Compassionate", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    await u.click(screen.getByText("Compassionate"));
    expect(screen.getByPlaceholderText("Add a comment (optional)…")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: /Public comment/ })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled(), {
      timeout: 3000,
    });
  });
});

// Who takes over the applicant's work: required for every leave, sent with the
// request, and only a warning when the person is on leave themselves.
describe("the responsibility handover", () => {
  it("marks the person and the note as required, and the emergency number as optional", async () => {
    show();
    expect(await screen.findByLabelText("Person taking over, row 1")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Work they'll take over, row 1")).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText("Emergency contact number (optional)")).not.toHaveAttribute("aria-required");
  });

  it("says what is missing instead of asking to confirm", async () => {
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    expect(
      (await screen.findAllByText("Choose the person taking over each piece of work.")).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Do you want to submit this leave?")).toBeNull();

    // Once the handover is filled in, the same Submit asks to confirm, so the
    // handover was what held it back.
    await fillHandover(u);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    expect(await screen.findByText("Do you want to submit this leave?")).toBeInTheDocument();
  });

  it("sends the people, their notes and the emergency contact number", async () => {
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(u, "Still Here", "  Payroll approvals for December ");
    await u.click(screen.getByRole("button", { name: "Add person" }));
    await fillHandover(u, "Marked Leaver", "Vendor calls", 2);
    fireEvent.change(screen.getByLabelText("Emergency contact number (optional)"), {
      target: { value: " +44 20 7946 0958 " },
    });

    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    expect(submitMutate.mock.calls[0][0]).toMatchObject({
      handovers: [
        { email: "here@example.com", note: "Payroll approvals for December" },
        { email: "going@example.com", note: "Vendor calls" },
      ],
      emergencyContact: "+44 20 7946 0958",
    });
  });

  it("leaves the emergency contact number out when it is empty", async () => {
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(u);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    expect(submitMutate.mock.calls[0][0].emergencyContact).toBeNull();
  });

  it("refuses an emergency contact that is not a phone number", async () => {
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(u);
    fireEvent.change(screen.getByLabelText("Emergency contact number (optional)"), {
      target: { value: "call my mum" },
    });
    const message = "Enter a phone number, using digits, spaces, a leading +, hyphens and brackets.";
    // Shown under the field as soon as it is typed.
    expect(screen.getAllByText(message)).toHaveLength(1);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    // Submit says it again in a toast and does not ask to confirm.
    await waitFor(() => expect(screen.getAllByText(message)).toHaveLength(2));
    expect(screen.queryByText("Do you want to submit this leave?")).toBeNull();

    // With a valid number, the same Submit asks to confirm.
    fireEvent.change(screen.getByLabelText("Emergency contact number (optional)"), {
      target: { value: "+44 20 7946 0958" },
    });
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    expect(await screen.findByText("Do you want to submit this leave?")).toBeInTheDocument();
  });

  it("offers neither leavers nor the person already on another row", async () => {
    const u = userEvent.setup();
    show();
    await fillHandover(u, "Still Here");
    await u.click(screen.getByRole("button", { name: "Add person" }));
    await u.click(screen.getByRole("combobox", { name: "Person taking over, row 2" }));
    expect(await screen.findByRole("option", { name: /Marked Leaver/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Still Here/ })).toBeNull();
    expect(screen.queryByRole("option", { name: /Long Gone/ })).toBeNull();
  });

  it("warns, without blocking, when someone taking over is on leave", async () => {
    handoverAvailability.onLeave = ["here@example.com"];
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(u, "Still Here");
    expect(
      await screen.findByText("Still Here is on leave during these dates. You can still submit."),
    ).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
  });

  it("says when it couldn't check who is on leave, offers a retry, and still submits", async () => {
    handoverAvailability.failed = true;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    // Nothing to check until someone is chosen.
    expect(screen.queryByText(/Couldn't check whether these people are on leave/)).toBeNull();
    await fillHandover(u);
    expect(
      await screen.findByText(
        "Couldn't check whether these people are on leave during these dates. You can still submit.",
      ),
    ).toBeInTheDocument();
    // Logged once, with no email in it.
    const logged = warn.mock.calls.filter(([message]) => message === "Leave: the handover availability check failed");
    expect(logged).toHaveLength(1);
    expect(JSON.stringify(logged)).not.toContain("@");
    warn.mockRestore();
    await u.click(screen.getByRole("button", { name: "Retry" }));
    expect(availabilityRefetch).toHaveBeenCalledTimes(1);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
  });

  it("says when the employee list failed and offers a retry", async () => {
    state.employeesFailed = true;
    const u = userEvent.setup();
    show();
    expect(
      await screen.findByText("Couldn't load the employee list, so you can't choose anyone yet."),
    ).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Retry" }));
    expect(employeesRefetch).toHaveBeenCalledTimes(1);
  });

  it("says the details go only to the lead for Other Authorized", async () => {
    const u = userEvent.setup();
    user.location = "France";
    show();
    expect(screen.getByText(/The people you add get the leave email/)).toBeInTheDocument();
    await u.click(screen.getByText("Other Authorized"));
    expect(screen.getByText(/only in the application email to your lead/)).toBeInTheDocument();
  });

  it("clears the handover after a submit", async () => {
    user.privileges = [789];
    const u = userEvent.setup();
    show();
    await waitFor(() => expect(screen.getByRole("button", { name: /Submit Leave/ })).toBeEnabled());
    await fillHandover(u);
    await u.click(screen.getByRole("button", { name: /Submit Leave/ }));
    await u.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(submitMutate).toHaveBeenCalled());
    submitMutate.mock.calls[0][1].onSuccess();
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Work they'll take over, row 1" })).toHaveValue(""),
    );
    user.privileges = [987];
  });
});
