/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toCsv } from "@utils/csv";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RULE_CSV_COLUMNS, rulesToCsvRows } from "./ccTaggingRuleCsv";
import type { CcTaggingRule } from "./ccTypes";
import type { CcRuleImportResult, CcRuleImportVars } from "./useCcMutations";

const CARD = "123456";

const rule = (over: Partial<CcTaggingRule> = {}): CcTaggingRule => ({
  id: 1,
  creditCardId: 10,
  ccNumber: CARD,
  employeeEmail: "jane@example.com",
  supplier: "Uber",
  account: null,
  amountMin: null,
  amountMax: null,
  expenseCategoryLabel: null,
  expenseTypeLabel: null,
  comment: "Client visit",
  subRegion: null,
  productUnit: null,
  businessUnit: null,
  source: "manual",
  active: true,
  outdated: false,
  ...over,
});

/** What the mocked hooks answer: the own cards, the rules as loaded and as refetched, and the import. */
const server = {
  ownCards: { isLoading: false, isFetching: false, isError: false, error: null as Error | null },
  retryOwnCards: vi.fn(),
  loadedRules: [] as CcTaggingRule[],
  refetch: vi.fn(),
  /** Each import started, with the steps sent and a way to finish it. */
  imports: [] as {
    vars: CcRuleImportVars;
    finish: (result: CcRuleImportResult) => void;
    fail: (error: Error) => void;
  }[],
};

/** Who re-renders when the own cards change while the dialog is open. */
const ownCardsListeners = new Set<() => void>();

/** Changes the own cards under an open dialog, as the queries behind them would. */
function setOwnCards(next: Partial<typeof server.ownCards>) {
  server.ownCards = { ...server.ownCards, ...next };
  for (const listener of ownCardsListeners) listener();
}

vi.mock("./useCc", async () => {
  const { useSyncExternalStore } = await vi.importActual<typeof import("react")>("react");
  const subscribe = (listener: () => void) => {
    ownCardsListeners.add(listener);
    return () => ownCardsListeners.delete(listener);
  };
  return {
    useCcOwnCards: () => {
      const ownCards = useSyncExternalStore(subscribe, () => server.ownCards);
      return { ...ownCards, cards: ownCards.isError ? [] : [{ ccNumber: CARD }], retry: server.retryOwnCards };
    },
    useCcTaggingRules: () => ({ data: server.loadedRules, refetch: server.refetch }),
  };
});

vi.mock("./useCcMutations", () => ({
  useCcImportTaggingRules: () => ({
    mutate: (
      vars: CcRuleImportVars,
      opts?: { onSuccess?: (result: CcRuleImportResult) => void; onError?: (error: Error) => void },
    ) => {
      server.imports.push({
        vars,
        finish: (result) => opts?.onSuccess?.(result),
        fail: (error) => opts?.onError?.(error),
      });
    },
  }),
}));

const { CcTaggingRuleImportDialog } = await import("./CcTaggingRuleImportDialog");

/** A rules file holding `rows`, as a browser would hand it over. jsdom's `File` has no `arrayBuffer()`. */
function csvFile(rows: string[][], header: readonly string[] = RULE_CSV_COLUMNS): File {
  const text = toCsv(header, rows);
  const file = new File([text], "autofill-rules.csv", { type: "text/csv" });
  const bytes = new TextEncoder().encode(text);
  Object.defineProperty(file, "arrayBuffer", { value: async () => bytes.buffer });
  return file;
}

/** The exported row for `r`, with the cells in `over` changed. */
function rowFor(r: CcTaggingRule, over: Record<string, string> = {}): string[] {
  const [cells] = rulesToCsvRows([r]);
  return RULE_CSV_COLUMNS.map((column, i) => over[column] ?? cells[i]);
}

/** The cells of the rows of `table`, header row first. */
const cellsOf = (table: HTMLElement) =>
  within(table)
    .getAllByRole("row")
    .map((row) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent));

/** The rules the refetch answers with. */
function rulesNow(rules: CcTaggingRule[]) {
  server.refetch.mockResolvedValue({ data: rules, isError: false, error: null });
}

const onClose = vi.fn();
const open = (file: File) => render(<CcTaggingRuleImportDialog file={file} onClose={onClose} />);

beforeEach(() => {
  server.ownCards = { isLoading: false, isFetching: false, isError: false, error: null };
  server.loadedRules = [];
  server.imports.length = 0;
  vi.clearAllMocks();
  rulesNow([]);
});

describe("CcTaggingRuleImportDialog", () => {
  it("lists row errors and sends nothing", async () => {
    const blankCard = rowFor(rule(), { "Card Number": "" });
    const badAmount = rowFor(rule({ supplier: "Lyft" }), { "Min Amount ($)": "lots" });
    open(csvFile([blankCard, RULE_CSV_COLUMNS.map(() => ""), badAmount]));

    expect(await screen.findByText("Fix these rows and import again. No rules were changed.")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toBe("Row 2: Card Number: Enter the card number.");
    expect(items[1]).toMatch(/^Row 4: Min Amount \(\$\): /);
    expect(items).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
    expect(server.imports).toHaveLength(0);
  });

  it("shows the size error for a file over 5 MB", async () => {
    const file = csvFile([rowFor(rule())]);
    Object.defineProperty(file, "size", { value: 5 * 1024 * 1024 + 1 });
    open(file);

    expect(await screen.findByRole("listitem")).toHaveTextContent(/^Files over 5 MB can't be imported\.$/);
    expect(server.refetch).not.toHaveBeenCalled();
  });

  it("refetches the rules before planning, so a rule added since load is matched", async () => {
    server.loadedRules = [];
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" })]));

    expect(await screen.findByText("1 to update · 0 unchanged")).toBeInTheDocument();
    expect(server.refetch).toHaveBeenCalledTimes(1);
  });

  it("previews the counts, then imports on Import", async () => {
    const same = rule({ id: 1, supplier: "Uber" });
    const changed = rule({ id: 2, supplier: "Lyft" });
    rulesNow([same, changed]);
    open(csvFile([rowFor(same), rowFor(changed, { Comment: "Airport" }), rowFor(rule({ supplier: "Grab" }))]));

    expect(await screen.findByText("1 to add · 1 to update · 1 unchanged")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(server.imports).toHaveLength(1);
    expect(server.imports[0].vars.steps.map((step) => [step.rowNumber, step.kind])).toEqual([
      [2, "skip"],
      [3, "update"],
      [4, "create"],
    ]);
  });

  it("says there is nothing to change and offers no Import when every row is unchanged", async () => {
    const rules = [rule({ id: 1 }), rule({ id: 2, supplier: "Lyft", active: false })];
    rulesNow(rules);
    open(csvFile(rulesToCsvRows(rules)));

    expect(await screen.findByText("Nothing to change. The file matches your rules.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeEnabled();
  });

  it("shows progress and can't be closed while importing", async () => {
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" }), rowFor(rule({ supplier: "Grab" }))]));
    await userEvent.click(await screen.findByRole("button", { name: "Import" }));
    act(() => server.imports[0].vars.onProgress?.(1, 2));

    expect(screen.getByText("Importing 1 of 2…")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Stop stops the import and shows what was and wasn't sent", async () => {
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" }), rowFor(rule({ supplier: "Grab" }))]));
    await userEvent.click(await screen.findByRole("button", { name: "Import" }));
    const { vars, finish } = server.imports[0];
    expect(vars.signal?.aborted).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(vars.signal?.aborted).toBe(true);
    act(() => finish({ created: 0, updated: 0, skipped: 0, failed: [], stopped: { unsent: 1, pendingRow: 2 } }));

    expect(screen.getByRole("alert")).toHaveTextContent("0 unchanged · 1 not sent");
    expect(screen.getByRole("alert")).toHaveClass(/MuiAlert-standardWarning|MuiAlert-colorWarning/);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Row 2 may have been imported. Import the file again to finish.",
    );
  });

  it("ignores Close for a moment after Stop, so a double-click on Stop keeps the result", async () => {
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" })]));
    await userEvent.click(await screen.findByRole("button", { name: "Import" }));
    vi.useFakeTimers();
    try {
      fireEvent.click(screen.getByRole("button", { name: "Stop" }));
      act(() => server.imports[0].finish({ created: 0, updated: 0, skipped: 0, failed: [], stopped: { unsent: 1 } }));
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).not.toHaveBeenCalled();

      act(() => vi.advanceTimersByTime(500));
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("stops the import when the dialog goes away while importing", async () => {
    rulesNow([rule()]);
    const { unmount } = open(csvFile([rowFor(rule(), { Comment: "Airport" })]));
    await userEvent.click(await screen.findByRole("button", { name: "Import" }));
    expect(server.imports[0].vars.signal?.aborted).toBe(false);

    unmount();
    expect(server.imports[0].vars.signal?.aborted).toBe(true);
  });

  it("shows the result with each failed row and its message", async () => {
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" }), rowFor(rule({ supplier: "Grab" }))]));
    await userEvent.click(await screen.findByRole("button", { name: "Import" }));
    const overlap = "A rule with the same card, supplier and account has an overlapping amount range.";
    const result = { created: 0, updated: 1, skipped: 0, failed: [{ rowNumber: 3, message: overlap }] };
    act(() => server.imports[0].finish(result));

    expect(screen.getByRole("alert")).toHaveTextContent("1 updated · 0 unchanged · 1 failed");
    expect(screen.getByRole("alert")).toHaveClass(/MuiAlert-standardWarning|MuiAlert-colorWarning/);
    expect(screen.getByText("These rows weren't imported:")).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent(`Row 3: ${overlap}`);
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("can be closed if the import itself fails", async () => {
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" })]));
    await userEvent.click(await screen.findByRole("button", { name: "Import" }));
    act(() => server.imports[0].fail(new Error("Out of memory.")));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The import failed. Some rules may have changed. Out of memory.",
    );
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("lists a repeated header problem once", async () => {
    open(csvFile([], [...RULE_CSV_COLUMNS, "Notes", "Notes"]));

    expect(await screen.findByRole("listitem")).toHaveTextContent("Row 1: Unknown column: Notes.");
  });

  // As when the sign-in identity failed: its retry only asks again, and the cards report the fetch on a later tick.
  it("Retry after the cards fail to load checks the file once they load", async () => {
    server.ownCards = { ...server.ownCards, isError: true, error: new Error("Cards are down.") };
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" })]));
    expect(await screen.findByText(/Couldn't check the file against your rules\./)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(server.retryOwnCards).toHaveBeenCalledTimes(1);
    act(() => setOwnCards({ isFetching: true }));
    act(() => setOwnCards({ isFetching: false, isError: false, error: null }));

    expect(await screen.findByText("1 to update · 0 unchanged")).toBeInTheDocument();
    expect(screen.queryByText(/Couldn't check the file against your rules\./)).toBeNull();
    expect(server.retryOwnCards).toHaveBeenCalledTimes(1);
  });

  it("offers Retry when the rules can't be loaded", async () => {
    server.ownCards = { ...server.ownCards, isError: true, error: new Error("Cards are down.") };
    open(csvFile([rowFor(rule(), { Comment: "Airport" })]));

    expect(await screen.findByText(/Couldn't check the file against your rules\./)).toBeInTheDocument();
    expect(server.refetch).not.toHaveBeenCalled();

    server.ownCards = { ...server.ownCards, isError: false, error: null };
    server.refetch.mockResolvedValueOnce({ data: undefined, isError: true, error: new Error("Rules are down.") });
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(server.retryOwnCards).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/Rules are down\./)).toBeInTheDocument();

    rulesNow([rule()]);
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("1 to update · 0 unchanged")).toBeInTheDocument();
  });

  it("lists the rules to add with their card, supplier, account and range", async () => {
    open(csvFile([rowFor(rule({ supplier: "Grab", account: "ACC-1", amountMin: 5, amountMax: 20 }))]));

    const table = await screen.findByRole("table", { name: "To add (1)" });
    expect(screen.getByRole("heading", { name: "To add (1)" })).toBeInTheDocument();
    expect(cellsOf(table)).toEqual([
      ["Card", "Supplier", "Account", "Amount Range ($)"],
      ["123456", "Grab", "ACC-1", "5.00 – 20.00"],
    ]);
  });

  it("lists the rules to update with the existing rule's values and the changed columns", async () => {
    const existing = rule({ id: 3, supplier: "Uber Eats", account: "Acc-1", amountMin: 10, amountMax: 50 });
    rulesNow([existing]);
    open(csvFile([rowFor(existing, { Supplier: "UBER EATS", Account: "acc-1", Comment: "Lunch", Active: "No" })]));

    const table = await screen.findByRole("table", { name: "To update (1)" });
    expect(cellsOf(table)).toEqual([
      ["Card", "Supplier", "Account", "Amount Range ($)", "Changes"],
      ["123456", "Uber Eats", "Acc-1", "10.00 – 50.00", "Comment, Active"],
    ]);
  });

  it("shows only the list that has rows", async () => {
    open(csvFile([rowFor(rule({ supplier: "Grab" }))]));
    await screen.findByRole("table", { name: "To add (1)" });
    expect(screen.queryByRole("heading", { name: /To update/ })).toBeNull();
    expect(screen.getAllByRole("table")).toHaveLength(1);
  });

  it("shows only the update list when nothing is to be added", async () => {
    rulesNow([rule()]);
    open(csvFile([rowFor(rule(), { Comment: "Airport" })]));
    await screen.findByRole("table", { name: "To update (1)" });
    expect(screen.queryByRole("heading", { name: /To add/ })).toBeNull();
    expect(screen.getAllByRole("table")).toHaveLength(1);
  });

  it("shows a dash for a blank account and an open range", async () => {
    open(csvFile([rowFor(rule({ supplier: "Grab" }))]));

    const table = await screen.findByRole("table", { name: "To add (1)" });
    expect(cellsOf(table)[1]).toEqual(["123456", "Grab", "—", "—"]);
  });

  it("shows no lists when there is nothing to change", async () => {
    rulesNow([rule()]);
    open(csvFile(rulesToCsvRows([rule()])));

    await screen.findByText("Nothing to change. The file matches your rules.");
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("heading", { name: /To add|To update/ })).toBeNull();
  });
});
