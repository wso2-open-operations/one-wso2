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

// New Joiners: everyone who accepted an ATS offer, as the spec
// (docs/specs/new-joiners.md) lays the page out, and a joiner's documents at
// their own address (docs/specs/new-joiners-documents.md). The list rules are
// the real ones; only the requests and "30 days ago" are faked.

import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { NewJoiner } from "../api/peopleOpsTypes";
import type { StartRange } from "../onboarding/newJoiners";

const state = vi.hoisted(() => ({
  data: [] as unknown[] | undefined,
  isPending: false,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  ranges: [] as unknown[],
  mines: [] as boolean[],
  isAdmin: true,
}));
// The one new joiner a link names, asked for when the list hasn't got them.
const one = vi.hoisted(() => ({
  data: undefined as unknown,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  ids: [] as (number | null)[],
}));
vi.mock("../api/useNewJoiners", () => ({
  useNewJoiners: (range: unknown, mine: boolean) => {
    state.ranges.push(range);
    state.mines.push(mine);
    return state;
  },
  useNewJoiner: (candidateVacancyId: number | null) => {
    one.ids.push(candidateVacancyId);
    return one;
  },
}));
vi.mock("../api/usePeopleOpsGate", () => ({ usePeopleOpsGate: () => ({ isAdmin: state.isAdmin }) }));
// The documents dialog has its own tests; here it only shows whose it is for.
vi.mock("../onboarding/NewJoinerDocumentsDialog", () => ({
  default: ({ joiner, onClose }: { joiner: NewJoiner | null; onClose: () => void }) =>
    joiner === null ? null : (
      <div role="dialog" aria-label="Documents">
        {`${joiner.firstName} ${joiner.lastName} (${joiner.candidateVacancyId})`}
        <button onClick={onClose}>Close</button>
      </div>
    ),
}));
// The preview dialog has its own tests; here it only shows whose email it is for.
vi.mock("../onboarding/OnboardingEmailDialog", () => ({
  default: ({ joiner, onClose }: { joiner: NewJoiner | null; onClose: () => void }) =>
    joiner === null ? null : (
      <div role="dialog" aria-label="Onboarding email">
        {`${joiner.firstName} ${joiner.lastName} (${joiner.candidateVacancyId})`}
        <button onClick={onClose}>Close</button>
      </div>
    ),
}));
vi.mock("../components/PeopleOpsShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
// "30 days ago" is pinned; turning a picked date into yyyy-MM-dd stays real.
vi.mock("@utils/localDate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@utils/localDate")>()),
  localIsoDateOffset: () => "2026-11-14",
}));

const { default: NewJoinersPage } = await import("./NewJoinersPage");
const { default: NewJoinerDocumentsRoute } = await import("../onboarding/NewJoinerDocumentsRoute");

const LIST = "/people-ops/onboarding/new-joiners";

// Where the app is: the page's own address, or a joiner's documents on it.
function Address() {
  return <output aria-label="Address">{useLocation().pathname}</output>;
}
const address = () => screen.getByLabelText("Address").textContent;

// The page as App.tsx routes it.
function renderPage(path = LIST) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={LIST} element={<NewJoinersPage />}>
          <Route path=":candidateVacancyId/documents" element={<NewJoinerDocumentsRoute />} />
        </Route>
      </Routes>
      <Address />
    </MemoryRouter>,
  );
}

function joiner(overrides: Partial<NewJoiner>): NewJoiner {
  return {
    offerId: 1,
    candidateVacancyId: 1,
    firstName: "Jane",
    lastName: "Doe",
    personalEmail: "jane@example.com",
    position: "Software Engineer",
    offerType: "General",
    employmentType: "Permanent",
    offerCountry: "LK",
    offerLocation: "Colombo",
    startDate: "2027-01-05",
    acceptedOn: "2026-12-10",
    onboardingEmailStatus: null,
    documentsStatus: null,
    ...overrides,
  };
}

const SEARCH = "Search name, email or position";
const BAD_DATES = "Enter full dates, with “to” on or after “from”.";
const WIDEN = "Widen the start dates to see more.";

// The request's start dates: what the page last handed the hook.
const lastRange = () => state.ranges.at(-1);
const lastMine = () => state.mines.at(-1);
// MUI X 8 renders a date field as a group of Month / Day / Year spinbuttons.
const field = (label: string) => screen.getByRole("group", { name: label });
async function typeDate(label: string, mmddyyyy: string) {
  await userEvent.click(within(field(label)).getByRole("spinbutton", { name: "Month" }));
  await userEvent.keyboard(mmddyyyy);
}
async function clearDate(label: string) {
  await userEvent.click(within(field(label)).getByRole("spinbutton", { name: "Month" }));
  await userEvent.keyboard("{Control>}a{/Control}{Backspace}");
}

describe("NewJoinersPage", () => {
  beforeEach(() => {
    Object.assign(state, { data: [], isPending: false, isError: false, error: null, refetch: vi.fn(), ranges: [], mines: [], isAdmin: true });
    Object.assign(one, { data: undefined, isError: false, error: null, refetch: vi.fn(), ids: [] });
  });

  it("lists each new joiner under the ten columns, with — for an empty value", () => {
    state.data = [joiner({ offerCountry: null, offerLocation: null })];
    renderPage();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Candidate",
      "Personal email",
      "Position",
      "Employment type",
      "Country",
      "Location",
      "Start date",
      "Accepted on",
      "Onboarding email",
      "Documents",
    ]);
    const row = screen.getByRole("row", { name: /Jane Doe/ });
    // The offer type (General, Secondment or Consultancy) isn't shown; the employment type is the one that matters.
    expect(within(row).queryByText("General")).not.toBeInTheDocument();
    expect(within(row).getByText("jane@example.com")).toBeInTheDocument();
    expect(within(row).getByText("2027-01-05")).toBeInTheDocument();
    expect(within(row).getAllByText("—")).toHaveLength(2);
  });

  it("shows the requisition's employment type beside the position, or — when it has none", () => {
    // The onboarding email is picked by this type, so HR sees it before sending.
    state.data = [
      joiner({ offerId: 1, candidateVacancyId: 1, firstName: "Jane", employmentType: "Internship" }),
      joiner({ offerId: 2, candidateVacancyId: 2, firstName: "John", employmentType: "" }),
    ];
    renderPage();
    const headers = screen.getAllByRole("columnheader").map((header) => header.textContent);
    expect(headers.indexOf("Employment type")).toBe(headers.indexOf("Position") + 1);
    expect(within(screen.getByRole("row", { name: /Jane Doe/ })).getByText("Internship")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /John Doe/ })).getAllByText("—")).toHaveLength(1);
  });

  it("names each joiner's offer country, or shows just its code when it has no hiring location", () => {
    state.data = [
      joiner({ offerId: 1, candidateVacancyId: 1, firstName: "Jane", offerCountry: "LK", offerCountryName: "Sri Lanka" }),
      joiner({ offerId: 2, candidateVacancyId: 2, firstName: "John", offerCountry: "AR", offerCountryName: null }),
    ];
    renderPage();
    expect(within(screen.getByRole("row", { name: /Jane Doe/ })).getByText("Sri Lanka (LK)")).toBeInTheDocument();
    expect(within(screen.getByRole("row", { name: /John Doe/ })).getByText("AR")).toBeInTheDocument();
  });

  it("opens the onboarding email and documents from eye buttons, named for the joiner and with a tooltip", async () => {
    state.data = [joiner({ onboardingEmailStatus: "SENT", documentsStatus: "NOT_STARTED" })];
    renderPage();
    const row = screen.getByRole("row", { name: /Jane Doe/ });
    const preview = within(row).getByRole("button", { name: "Preview onboarding email for Jane Doe" });
    const documents = within(row).getByRole("button", { name: "Open documents for Jane Doe" });
    // Icons only: no "Preview" or "Documents" text in the row.
    expect(preview).toHaveTextContent(/^$/);
    expect(documents).toHaveTextContent(/^$/);
    expect(within(row).queryByText("Preview")).not.toBeInTheDocument();
    expect(within(row).queryByText("Documents")).not.toBeInTheDocument();
    await userEvent.hover(preview);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Preview onboarding email");
    await userEvent.unhover(preview);
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    await userEvent.hover(documents);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("View documents");
  });

  it("puts each status chip before its eye button", () => {
    state.data = [joiner({ onboardingEmailStatus: "SENT", documentsStatus: "READY" })];
    renderPage();
    const row = screen.getByRole("row", { name: /Jane Doe/ });
    const before = (first: HTMLElement, second: HTMLElement) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(within(row).getByText("Sent"), within(row).getByRole("button", { name: /^Preview onboarding email/ }))).toBe(true);
    expect(before(within(row).getByText("Ready to verify"), within(row).getByRole("button", { name: /^Open documents/ }))).toBe(true);
  });

  it("opens a joiner's onboarding email from their row, and closes it", async () => {
    state.data = [
      joiner({ offerId: 1, candidateVacancyId: 11, firstName: "Jane" }),
      joiner({ offerId: 2, candidateVacancyId: 22, firstName: "John" }),
    ];
    renderPage();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Preview onboarding email for John Doe" }));
    expect(screen.getByRole("dialog", { name: "Onboarding email" })).toHaveTextContent("John Doe (22)");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("marks a sent onboarding email Sent and a saved draft Draft, beside the preview button", () => {
    state.data = [
      joiner({ offerId: 1, candidateVacancyId: 1, firstName: "Jane", onboardingEmailStatus: "SENT" }),
      joiner({ offerId: 2, candidateVacancyId: 2, firstName: "John", onboardingEmailStatus: "DRAFT" }),
      joiner({ offerId: 3, candidateVacancyId: 3, firstName: "Jim", onboardingEmailStatus: null }),
    ];
    renderPage();
    const cell = (name: string) => within(screen.getByRole("row", { name: new RegExp(name) })).getAllByRole("cell").at(-2)!;
    expect(cell("Jane Doe")).toHaveTextContent(/^Sent$/);
    expect(cell("John Doe")).toHaveTextContent(/^Draft$/);
    // Nothing saved yet: no chip, as some new joiners have no template at all.
    expect(cell("Jim Doe")).toHaveTextContent(/^$/);
    for (const name of ["Jane Doe", "John Doe", "Jim Doe"]) {
      expect(within(cell(name)).getByRole("button", { name: `Preview onboarding email for ${name}` })).toBeInTheDocument();
    }
  });

  it("leaves the Documents cell empty until the documents step opens", () => {
    state.data = [joiner({ documentsStatus: null })];
    renderPage();
    const cell = within(screen.getByRole("row", { name: /Jane Doe/ })).getAllByRole("cell").at(-1)!;
    expect(cell).toBeEmptyDOMElement();
  });

  it("shows where each joiner's documents stand, beside the documents button", () => {
    state.data = [
      joiner({ offerId: 1, candidateVacancyId: 1, firstName: "Ann", documentsStatus: "NOT_STARTED" }),
      joiner({ offerId: 2, candidateVacancyId: 2, firstName: "Bob", documentsStatus: "IN_PROGRESS" }),
      joiner({ offerId: 3, candidateVacancyId: 3, firstName: "Cat", documentsStatus: "READY" }),
      joiner({ offerId: 4, candidateVacancyId: 4, firstName: "Dan", documentsStatus: "VERIFIED" }),
    ];
    renderPage();
    const cell = (name: string) => within(screen.getByRole("row", { name: new RegExp(name) })).getAllByRole("cell").at(-1)!;
    expect(cell("Ann Doe")).toHaveTextContent(/^Not started$/);
    expect(cell("Bob Doe")).toHaveTextContent(/^In progress$/);
    expect(cell("Cat Doe")).toHaveTextContent(/^Ready to verify$/);
    expect(cell("Dan Doe")).toHaveTextContent(/^Verified$/);
    for (const name of ["Ann Doe", "Bob Doe", "Cat Doe", "Dan Doe"]) {
      expect(within(cell(name)).getByRole("button", { name: `Open documents for ${name}` })).toBeInTheDocument();
    }
    expect(within(cell("Cat Doe")).getByText("Ready to verify")).toHaveClass("MuiChip-label");
    expect(within(cell("Cat Doe")).getByText("Ready to verify").closest(".MuiChip-root")).toHaveClass("MuiChip-colorWarning");
    expect(within(cell("Dan Doe")).getByText("Verified").closest(".MuiChip-root")).toHaveClass("MuiChip-colorSuccess");
  });

  it("opens a joiner's documents from their row at their own address, and closes back to the list", async () => {
    state.data = [
      joiner({ offerId: 1, candidateVacancyId: 11, firstName: "Jane", documentsStatus: "READY" }),
      joiner({ offerId: 2, candidateVacancyId: 22, firstName: "John", documentsStatus: "VERIFIED" }),
    ];
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Open documents for John Doe" }));
    expect(screen.getByRole("dialog", { name: "Documents" })).toHaveTextContent("John Doe (22)");
    expect(address()).toBe(`${LIST}/22/documents`);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(address()).toBe(LIST);
  });

  it("keeps the search and dates while a joiner's documents open and close", async () => {
    state.data = [joiner({ candidateVacancyId: 11, documentsStatus: "READY" })];
    renderPage();
    await userEvent.type(screen.getByPlaceholderText(SEARCH), "Jane");
    await clearDate("Start date from");
    await userEvent.click(screen.getByRole("button", { name: "Open documents for Jane Doe" }));
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByPlaceholderText(SEARCH)).toHaveValue("Jane");
    // Dates are asked for once they settle; a page that started again would settle back on 30 days ago.
    await waitFor(() => expect(lastRange()).toEqual({ from: null, to: null }));
  });

  it("opens the documents a link names from the list, without asking for the joiner again", () => {
    state.data = [joiner({ candidateVacancyId: 11, documentsStatus: "READY" })];
    renderPage(`${LIST}/11/documents`);
    expect(screen.getByRole("dialog", { name: "Documents" })).toHaveTextContent("Jane Doe (11)");
    expect(one.ids.every((id) => id === null)).toBe(true);
  });

  it("asks for a linked joiner the list hasn't got, whatever its dates, and opens their documents", () => {
    state.data = [joiner({ candidateVacancyId: 11 })];
    one.data = joiner({ candidateVacancyId: 99, firstName: "Early" });
    renderPage(`${LIST}/99/documents`);
    expect(one.ids.at(-1)).toBe(99);
    expect(screen.getByRole("dialog", { name: "Documents" })).toHaveTextContent("Early Doe (99)");
  });

  it("waits for the list before asking for a linked joiner", () => {
    Object.assign(state, { data: undefined, isPending: true });
    renderPage(`${LIST}/99/documents`);
    expect(one.ids.every((id) => id === null)).toBe(true);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes a linked joiner's documents to the list", async () => {
    state.data = [joiner({ candidateVacancyId: 11 })];
    renderPage(`${LIST}/11/documents`);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(address()).toBe(LIST);
  });

  it("says why a linked joiner can't be opened, above the list", () => {
    state.data = [joiner({ candidateVacancyId: 11 })];
    Object.assign(one, {
      isError: true,
      error: new HttpError("/new-joiners/99", 403, JSON.stringify({ message: "You are not this new joiner's recruiter" })),
    });
    renderPage(`${LIST}/99/documents`);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Couldn't open that new joiner's documents. You are not this new joiner's recruiter",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Jane Doe/ })).toBeInTheDocument();
  });

  it("says a link with no application ID in it names no new joiner, and asks for nothing", () => {
    renderPage(`${LIST}/abc/documents`);
    expect(screen.getByRole("alert")).toHaveTextContent("That link doesn't name a new joiner.");
    expect(one.ids.every((id) => id === null)).toBe(true);
  });

  it("shows a named spinner while loading", () => {
    Object.assign(state, { data: undefined, isPending: true });
    renderPage();
    expect(screen.getByLabelText("Loading new joiners")).toBeInTheDocument();
    expect(screen.queryByText("No one has accepted an offer yet.")).not.toBeInTheDocument();
  });

  it("shows the server's message with Retry when the list fails, never an empty list", async () => {
    Object.assign(state, {
      data: undefined,
      isError: true,
      error: new HttpError("/new-joiners", 500, JSON.stringify({ message: "Error getting new joiners" })),
    });
    renderPage();
    expect(screen.getByText(/Error getting new joiners/)).toBeInTheDocument();
    expect(screen.queryByText("No one has accepted an offer yet.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(state.refetch).toHaveBeenCalled();
  });

  it("says nothing matches a search that hides everyone", async () => {
    state.data = [joiner({})];
    renderPage();
    await userEvent.type(screen.getByPlaceholderText(SEARCH), "nobody");
    expect(screen.getByText(`No new joiners match your search. ${WIDEN}`)).toBeInTheDocument();
  });

  it("goes back to the first page when the search changes", async () => {
    // 60 rows: a search that keeps all 60 still has a page 2, so only a reset shows Person00.
    state.data = Array.from({ length: 60 }, (_, i) =>
      joiner({ offerId: i, firstName: `Person${String(i).padStart(2, "0")}`, startDate: "2027-01-05" }),
    );
    renderPage();
    expect(screen.getAllByRole("row")).toHaveLength(26); // header + 25
    await userEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(screen.getByText("Person25 Doe")).toBeInTheDocument();
    await userEvent.type(screen.getByPlaceholderText(SEARCH), "Person");
    expect(screen.getByText("Person00 Doe")).toBeInTheDocument();
    expect(screen.queryByText("Person25 Doe")).not.toBeInTheDocument();
  });

  it("asks for starts from 30 days ago, with no end, when it opens", () => {
    renderPage();
    expect(lastRange()).toEqual({ from: "2026-11-14", to: null });
    expect(field("Start date from")).toHaveTextContent("11/14/2026");
    expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
  });

  it("asks for the start dates picked", async () => {
    renderPage();
    await typeDate("Start date to", "01312027");
    await waitFor(() => expect(lastRange()).toEqual({ from: "2026-11-14", to: "2027-01-31" }));
  });

  it("never asks for a year still being typed", async () => {
    // Typing 2026 passes through year 2 first. That must load nothing (localIsoDate
    // would write it "2-11-…", unpadded), and the page should say what's missing.
    renderPage();
    await clearDate("Start date from");
    await typeDate("Start date from", "11142");
    await waitFor(() => expect(lastRange()).toBeNull());
    expect(screen.getByText(BAD_DATES)).toBeInTheDocument();
    for (const range of state.ranges as (StartRange | null)[]) {
      expect(range === null || range.from === null || /^\d{4}-\d{2}-\d{2}$/.test(range.from)).toBe(true);
    }
  });

  it("asks for everyone, and says nobody has accepted yet, when both dates are cleared", async () => {
    renderPage();
    await clearDate("Start date from");
    await waitFor(() => expect(lastRange()).toEqual({ from: null, to: null }));
    expect(screen.getByText("No one has accepted an offer yet.")).toBeInTheDocument();
  });

  it("empties a start date with its Clear button, and asks for everyone once both are empty", async () => {
    // The spec's route to the whole history must work with the mouse, not only Ctrl+A, Backspace.
    renderPage();
    const from = field("Start date from").closest(".MuiFormControl-root") as HTMLElement;
    await userEvent.click(within(from).getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(lastRange()).toEqual({ from: null, to: null }));
    expect(screen.getByText("No one has accepted an offer yet.")).toBeInTheDocument();
  });

  it("loads nothing, and says why, while to is before from", async () => {
    renderPage();
    await typeDate("Start date to", "11012026");
    expect(await screen.findByText(BAD_DATES)).toBeInTheDocument();
    expect(lastRange()).toBeNull();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says nobody starts in these dates, and to widen them", () => {
    renderPage();
    expect(screen.getByText(`No new joiners start in these dates. ${WIDEN}`)).toBeInTheDocument();
  });

  it("Reset puts the dates back and clears the search", async () => {
    state.data = [joiner({})];
    renderPage();
    await typeDate("Start date to", "01312027");
    await userEvent.type(screen.getByRole("textbox", { name: SEARCH }), "jane");
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(lastRange()).toEqual({ from: "2026-11-14", to: null }));
    expect(screen.getByRole("textbox", { name: SEARCH })).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Reset" })).not.toBeInTheDocument();
  });

  it("goes back to the first page when the dates change", async () => {
    // Even when the change returns to dates seen before, as the search and the old filter did.
    state.data = Array.from({ length: 60 }, (_, i) =>
      joiner({ offerId: i, firstName: `Person${String(i).padStart(2, "0")}`, startDate: "2027-01-05" }),
    );
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(screen.getByText("Person25 Doe")).toBeInTheDocument();
    await typeDate("Start date to", "01312027");
    expect(await screen.findByText("Person00 Doe")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /next page/i }));
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(await screen.findByText("Person00 Doe")).toBeInTheDocument();
    expect(screen.queryByText("Person25 Doe")).not.toBeInTheDocument();
  });

  it("gives an admin a Mine only switch, off, that asks for their own and goes back to the first page", async () => {
    state.data = Array.from({ length: 60 }, (_, i) =>
      joiner({ offerId: i, firstName: `Person${String(i).padStart(2, "0")}` }),
    );
    renderPage();
    const mine = screen.getByRole("switch", { name: "Mine only" });
    expect(mine).not.toBeChecked();
    expect(lastMine()).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: /next page/i }));
    expect(screen.getByText("Person25 Doe")).toBeInTheDocument();
    await userEvent.click(mine);
    expect(mine).toBeChecked();
    expect(lastMine()).toBe(true);
    expect(await screen.findByText("Person00 Doe")).toBeInTheDocument();
    expect(screen.queryByText("Person25 Doe")).not.toBeInTheDocument();
  });

  it("Reset turns Mine only off", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("switch", { name: "Mine only" }));
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByRole("switch", { name: "Mine only" })).not.toBeChecked();
    expect(lastMine()).toBe(false);
  });

  it("shows a recruiter who isn't an admin no switch, and always asks for their own", () => {
    state.isAdmin = false;
    renderPage();
    expect(screen.queryByRole("switch", { name: "Mine only" })).not.toBeInTheDocument();
    expect(lastMine()).toBe(true);
  });
});
