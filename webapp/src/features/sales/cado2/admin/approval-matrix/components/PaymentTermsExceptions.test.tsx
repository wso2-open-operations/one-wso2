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

import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PaymentTermsException } from "@features/sales/cado2/approvals/api/approvalTypes";
import type { Account } from "@features/sales/cado2/quotes/api/quoteTypes";
import PaymentTermsExceptions from "./PaymentTermsExceptions";

const accounts: Account[] = [
  { id: "001A0000001abcdAAA", name: "Acme Ltd", billingAddress: null, salesRegion: "EU", subRegion: null },
  { id: "001A0000001wxyzAAA", name: "Acme Holdings", billingAddress: null, salesRegion: "EU", subRegion: null },
];
const searchAccounts = (term: string): { data: Account[]; isFetching: boolean; error: Error | null } => ({
  data: term.trim().length >= 3 ? accounts : [],
  isFetching: false,
  error: null,
});
const search = vi.fn(searchAccounts);
vi.mock("@features/sales/cado2/approvals/api/useApprovalApi", () => ({
  useMatrixAccountSearch: (term: string) => search(term),
}));
vi.mock("@hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(v: T) => v }));

const acme: PaymentTermsException = {
  accountId: "001A0000001abcdAAA",
  accountName: "Acme Ltd",
  maxDays: 60,
  validUntil: "2020-12-31",
  reference: "MSA 2020 §5",
};

describe("PaymentTermsExceptions (D202)", () => {
  // A test that changes the search results mustn't leave them for the next.
  afterEach(() => {
    search.mockImplementation(searchAccounts);
  });

  it("adds an exception for a searched account, above the limit for everyone", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PaymentTermsExceptions exceptions={[]} limitDays={45} onChange={onChange} />);
    expect(screen.getByText("No exceptions yet. For every account, payment terms above Net 45 need the CFO.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add exception" }));
    const dialog = within(screen.getByRole("dialog"));
    const add = dialog.getByRole("button", { name: "Add" });
    expect(add).toBeDisabled();

    await user.type(dialog.getByRole("combobox", { name: "Account" }), "Acme");
    await user.click(await screen.findByRole("option", { name: /^Acme Holdings/ }));
    const days = dialog.getByLabelText("Up to Net (days)");
    await user.type(days, "45");
    expect(dialog.getByText("Enter a number of days above 45 and at most 365")).toBeInTheDocument();
    for (const typed of ["6.0", "-60", "60.0", "6 0"]) {
      await user.clear(days);
      await user.type(days, typed);
      expect(days).toHaveValue(typed); // kept as typed, not turned into 60
      expect(dialog.getByText("Enter a number of days above 45 and at most 365")).toBeInTheDocument();
    }
    await user.clear(days);
    await user.type(days, "60");
    await user.type(dialog.getByLabelText("Valid until (optional)"), "2027-12-31");
    expect(add).toBeDisabled(); // no reference yet
    await user.type(dialog.getByLabelText("Reference"), " Contract 42 ");
    await user.click(add);

    expect(onChange).toHaveBeenCalledWith([
      { accountId: "001A0000001wxyzAAA", accountName: "Acme Holdings", maxDays: 60, validUntil: "2027-12-31", reference: "Contract 42" },
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("tells same-named accounts apart, and saves the one picked", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    search.mockImplementation((term: string) => ({
      data:
        term.trim().length >= 3
          ? [
              { id: "001A0000001abcdAAA", name: "Acme Ltd", billingAddress: null, salesRegion: "EU", subRegion: null },
              { id: "001A0000001wxyzAAA", name: "Acme Ltd", billingAddress: null, salesRegion: "APAC", subRegion: "South Asia" },
            ]
          : [],
      isFetching: false,
      error: null,
    }));
    render(<PaymentTermsExceptions exceptions={[]} limitDays={45} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "Add exception" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByRole("combobox", { name: "Account" }), "Acme");
    expect(await screen.findByText("EU · 001A0000001abcd")).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: /APAC · South Asia · 001A0000001wxyz/ }));
    await user.type(dialog.getByLabelText("Up to Net (days)"), "60");
    await user.type(dialog.getByLabelText("Reference"), "Contract 42");
    await user.click(dialog.getByRole("button", { name: "Add" }));
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ accountId: "001A0000001wxyzAAA", accountName: "Acme Ltd" })]);
  });

  it("won't save an edit into another row when the exception was removed meanwhile", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const other: PaymentTermsException = { ...acme, accountId: "001A0000001wxyzAAA", accountName: "Acme Holdings" };
    const { rerender } = render(<PaymentTermsExceptions exceptions={[acme, other]} limitDays={45} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "Edit the exception for Acme Ltd" }));
    // The matrix refreshes while the dialog is open: Acme Ltd is gone, Acme Holdings now first.
    rerender(<PaymentTermsExceptions exceptions={[other]} limitDays={45} onChange={onChange} />);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("This exception was removed from the matrix while you were editing it. Cancel, then check the list.")).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("refuses a second exception for the same account", async () => {
    const user = userEvent.setup();
    render(<PaymentTermsExceptions exceptions={[acme]} limitDays={45} onChange={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Add exception" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByRole("combobox", { name: "Account" }), "Acme");
    await user.click(await screen.findByRole("option", { name: /^Acme Ltd/ }));
    expect(dialog.getByText("This account already has an exception")).toBeInTheDocument();
  });

  it("marks an exception past its end date, and edits one in place", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<PaymentTermsExceptions exceptions={[acme]} limitDays={45} onChange={onChange} />);
    const table = within(screen.getByRole("table", { name: "Payment terms exceptions" }));
    expect(table.getByText("Ended")).toBeInTheDocument();
    expect(table.getByText("31 Dec 2020")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit the exception for Acme Ltd" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByLabelText("Account")).toBeDisabled();
    await user.clear(dialog.getByLabelText("Valid until (optional)"));
    await user.click(dialog.getByRole("button", { name: "Save" }));
    expect(onChange).toHaveBeenCalledWith([{ ...acme, validUntil: null }]);
  });
});
