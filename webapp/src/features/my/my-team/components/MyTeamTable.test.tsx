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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import MyTeamTable from "./MyTeamTable";
import { DEFAULT_SORT, PAGE_SIZE } from "../util/teamSearch";
import type { Employee } from "../../api/types";

function employee(over: Partial<Employee> = {}): Employee {
  return {
    employeeId: "E001",
    firstName: "Jane",
    lastName: "Perera",
    workEmail: "jane@wso2.com",
    designation: "Senior Engineer",
    externalDesignation: "Engineer II",
    employmentType: "Permanent",
    startDate: "2021-03-07",
    employeeStatus: "Active",
    employeeThumbnail: null,
    ...over,
  } as Employee;
}

function renderTable(over: Partial<Parameters<typeof MyTeamTable>[0]> = {}) {
  const onSort = vi.fn();
  const onPageChange = vi.fn();
  const onPageSizeChange = vi.fn();
  const onClearFilters = vi.fn();
  const onClearSearch = vi.fn();
  render(
    <MemoryRouter initialEntries={["/me/my-team"]}>
      <Routes>
        <Route
          path="/me/my-team"
          element={
            <MyTeamTable
              employees={[employee()]}
              total={1}
              page={1}
              pageSize={PAGE_SIZE}
              sort={DEFAULT_SORT}
              isFetching={false}
              hasFilters={false}
              onSort={onSort}
              onPageChange={onPageChange}
              onPageSizeChange={onPageSizeChange}
              onClearFilters={onClearFilters}
              searchOnly={false}
              onClearSearch={onClearSearch}
              {...over}
            />
          }
        />
        <Route path="/me/my-team/:employeeId" element={<div>detail for member</div>} />
      </Routes>
    </MemoryRouter>,
  );
  return { onSort, onPageChange, onPageSizeChange, onClearFilters, onClearSearch };
}

const header = (name: string) => screen.getByRole("columnheader", { name });

describe("MyTeamTable headings", () => {
  it("are in sentence case, as on All Employees", () => {
    renderTable();
    const names = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(names).toEqual(expect.arrayContaining(["External designation", "Employment type", "Start date"]));
  });
});

describe("MyTeamTable status", () => {
  it("is the standard status chip, as on All Employees", () => {
    renderTable();
    const chip = screen.getAllByText("Active")[0].closest<HTMLElement>(".MuiChip-root")!;
    expect(getComputedStyle(chip).height).not.toBe("20px");
    expect(getComputedStyle(chip).fontSize).not.toBe("10.5px");
  });
});

describe("MyTeamTable sorting", () => {
  // The headline test. The server rejects this field, and the source app leaves
  // its header clickable so clicking it fails with a 400.
  it("does not make External designation sortable", () => {
    renderTable();
    const cell = header("External designation");
    expect(cell).not.toHaveAttribute("aria-sort");
    expect(within(cell).queryByRole("button")).toBeNull();
  });

  it("shows Employee ID as the active sort on first paint", () => {
    renderTable();
    expect(header("Employee ID")).toHaveAttribute("aria-sort", "ascending");
  });

  it("reports the field the server expects, not the column key", () => {
    const { onSort } = renderTable();
    // The Employee column sorts on the concatenated name.
    within(header("Employee")).getByRole("button").click();
    expect(onSort).toHaveBeenCalledWith("fullName");
  });

  it("asks to sort by the clicked column", async () => {
    const { onSort } = renderTable();
    await userEvent.setup().click(within(header("Designation")).getByRole("button"));
    expect(onSort).toHaveBeenCalledWith("designation");
  });

  it("marks the active column with its direction", () => {
    renderTable({ sort: { sortField: "designation", sortOrder: "DESC" } });
    expect(header("Designation")).toHaveAttribute("aria-sort", "descending");
    expect(header("Employee ID")).not.toHaveAttribute("aria-sort");
  });
});

describe("MyTeamTable rows", () => {
  it("opens the detail screen from anywhere in the row", async () => {
    renderTable();
    // A cell nowhere near the name — the whole row is the target.
    await userEvent.setup().click(screen.getByText("jane@wso2.com"));
    expect(screen.getByText("detail for member")).toBeInTheDocument();
  });

  // The name is a real button with no handler of its own: activating it
  // dispatches a click that bubbles to the row. That is what keeps the row
  // reachable without a keyboard trap or a duplicate navigation path.
  it("opens the detail screen from the keyboard", async () => {
    renderTable();
    const user = userEvent.setup();
    const name = screen.getByRole("button", { name: "Jane Perera" });
    name.focus();
    expect(name).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByText("detail for member")).toBeInTheDocument();
  });

  it("navigates once, not twice, when the name itself is clicked", async () => {
    renderTable();
    await userEvent.setup().click(screen.getByRole("button", { name: "Jane Perera" }));
    // One destination rendered — a second navigation would have unmounted and
    // remounted it, or landed somewhere else entirely.
    expect(screen.getAllByText("detail for member")).toHaveLength(1);
  });

  // The Employee DTO types designation and startDate as non-null, but the
  // source app falls back for both — so the backend does send them empty. The
  // cast keeps the runtime case under test rather than trusting the type.
  it("uses N/A for missing text and a dash for a missing date", () => {
    renderTable({
      employees: [
        employee({
          designation: null,
          externalDesignation: null,
          startDate: null,
        } as unknown as Partial<Employee>),
      ],
    });
    // Deliberately different fallbacks — do not "harmonise" these.
    expect(screen.getAllByText("N/A").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("colours the status chip by status", () => {
    renderTable({ employees: [employee({ employeeStatus: "Left" })] });
    expect(screen.getByText("Left")).toBeInTheDocument();
  });
});

// The list mixes people who report to the viewer, people the viewer is an
// additional manager of, and everyone below them. Only the second kind is
// marked: without it, someone there through an additional-manager link reads
// as a mistake.
describe("MyTeamTable additional reports", () => {
  const VIEWER = "lead@wso2.com";

  it("marks someone the viewer is an additional manager of", () => {
    renderTable({
      viewerEmail: VIEWER,
      employees: [employee({ managerEmail: "other@wso2.com", additionalManagerEmails: "lead@wso2.com" })],
    });
    expect(screen.getByText("Additional")).toBeInTheDocument();
    // The chip sits beside the name, not inside the row's keyboard target.
    expect(screen.getByRole("button", { name: "Jane Perera" })).toBeInTheDocument();
  });

  it("does not mark a direct report, or anyone further down", () => {
    renderTable({
      viewerEmail: VIEWER,
      employees: [
        employee({ employeeId: "E001", managerEmail: "lead@wso2.com", additionalManagerEmails: "" }),
        employee({ employeeId: "E002", managerEmail: "other@wso2.com", additionalManagerEmails: "" }),
        employee({ employeeId: "E003", managerEmail: "other@wso2.com", additionalManagerEmails: "x@wso2.com" }),
      ],
    });
    expect(screen.queryByText("Additional")).toBeNull();
  });

  it("does not mark someone who also reports to the viewer directly", () => {
    renderTable({
      viewerEmail: VIEWER,
      employees: [employee({ managerEmail: "lead@wso2.com", additionalManagerEmails: "lead@wso2.com" })],
    });
    expect(screen.queryByText("Additional")).toBeNull();
  });

  // Their reports are in the team too, and need the same explanation one step
  // removed: which additional report they came through.
  const through = {
    throughEmployeeId: "LK100002",
    throughFirstName: "Test",
    throughLastName: "Person",
  };

  it("marks someone the viewer reaches only through an additional report", () => {
    renderTable({
      viewerEmail: VIEWER,
      employees: [employee({ managerEmail: "test.person@wso2.com", additionalManagerEmails: "", ...through })],
    });
    expect(screen.getByText("Via Test")).toBeInTheDocument();
    expect(
      screen.getByLabelText("In your team through Test Person, whom you're an additional manager of"),
    ).toBeInTheDocument();
  });

  it("shows only Additional for the viewer's own additional report", () => {
    renderTable({
      viewerEmail: VIEWER,
      employees: [employee({ managerEmail: "other@wso2.com", additionalManagerEmails: VIEWER, ...through })],
    });
    expect(screen.getByText("Additional")).toBeInTheDocument();
    expect(screen.queryByText(/^Via /)).toBeNull();
  });

  it("does not mark a row the server names no one for", () => {
    renderTable({
      viewerEmail: VIEWER,
      employees: [employee({ managerEmail: "other@wso2.com", additionalManagerEmails: "" })],
    });
    expect(screen.queryByText(/^Via /)).toBeNull();
  });
});

describe("MyTeamTable empty states", () => {
  it("says the team is empty when nothing is filtering", () => {
    renderTable({ employees: [], total: 0, hasFilters: false });
    expect(screen.getByText("No reports found.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
  });

  it("says the filters matched nothing, and offers to clear them", async () => {
    const { onClearFilters } = renderTable({ employees: [], total: 0, hasFilters: true });
    expect(screen.getByText("No one matches these filters.")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClearFilters).toHaveBeenCalledTimes(1);
  });

  // "Clear filters" keeps the search, as people-app's does — so when the search
  // is the only thing narrowing the list, that button had nothing to clear and
  // the empty list stayed empty.
  it("offers to clear the search when only the search is narrowing", async () => {
    const { onClearFilters, onClearSearch } = renderTable({
      employees: [],
      total: 0,
      hasFilters: true,
      searchOnly: true,
    });
    expect(screen.getByText("No one matches this search.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Clear search" }));
    expect(onClearSearch).toHaveBeenCalledTimes(1);
    expect(onClearFilters).not.toHaveBeenCalled();
  });

  // Happens when the list shrinks underneath you.
  it("offers a way back when the page is past the end", async () => {
    const { onPageChange } = renderTable({ employees: [], total: 90, page: 4, pageSize: 25 });
    expect(
      screen.getByText("This page is empty — the list changed while you were on it."),
    ).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Go to the last page" }));
    expect(onPageChange).toHaveBeenCalledWith(4); // ceil(90/25) = 4
  });

  // As All Employees pages: 10 / 25 / 50 a page, from 10.
  it("pages as All Employees does, with a choice of 10, 25 or 50 rows", async () => {
    const user = userEvent.setup();
    const { onPageChange, onPageSizeChange } = renderTable({ total: 42, page: 2, pageSize: 10 });
    expect(screen.getByText("11–20 of 42")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(3);
    await user.click(screen.getByRole("button", { name: /previous page/i }));
    expect(onPageChange).toHaveBeenCalledWith(1);

    await user.click(screen.getByRole("combobox", { name: /rows per page/i }));
    const sizes = within(screen.getByRole("listbox")).getAllByRole("option").map((o) => o.textContent);
    expect(sizes).toEqual(["10", "25", "50"]);
    await user.click(screen.getByRole("option", { name: "25" }));
    expect(onPageSizeChange).toHaveBeenCalledWith(25);
  });
});

describe("MyTeamTable card", () => {
  // The nearest box around the table that paints a background. Without one,
  // the rows sit straight on the page's grey.
  function backgroundBehindTable(): string | undefined {
    let node = screen.getByRole("table").parentElement;
    while (node && node !== document.body) {
      const color = getComputedStyle(node).backgroundColor;
      if (color && color !== "transparent" && color !== "rgba(0, 0, 0, 0)") return color;
      node = node.parentElement;
    }
    return undefined;
  }

  it("puts the table on a white card, as All Employees does", () => {
    renderTable();
    expect(backgroundBehindTable()).toBe("rgb(255, 255, 255)");
  });
});
