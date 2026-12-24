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
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { HttpError, RequestTimeoutError } from "@api/http";
import type {
  RewardsAdminPayment,
  RewardsPaymentCounts,
  RewardsPaymentStatus,
  RewardsTreasury,
} from "@features/rewards/api/rewardsTypes";
import { adminPayment, paymentList, treasury as treasuryFixture } from "@features/rewards/testing/fixtures";
import { dayOf } from "@features/rewards/util/claimView";
import { formatInstant } from "@features/rewards/util/civilDate";
import { shortAddress } from "@features/rewards/util/wallets";
import { rewardsAdminPaths } from "../rewardsAdminItems";

// The data hooks have their own tests: here they answer what each case needs, and the page is read through them.
// The retry is a real mutation around a function the case controls, so the page sees it pending and then settled.
const hooks = vi.hoisted(() => ({
  usePayments: vi.fn(),
  useTreasury: vi.fn(),
  retry: vi.fn(),
}));
vi.mock("../api/usePayments", async (importOriginal) => {
  const { useMutation } = await import("@tanstack/react-query");
  return {
    PAYMENTS_REFRESH_MS: (await importOriginal<typeof import("../api/usePayments")>()).PAYMENTS_REFRESH_MS,
    usePayments: (...args: unknown[]) => hooks.usePayments(...args),
    useTreasury: (...args: unknown[]) => hooks.useTreasury(...args),
    useRetryPayment: () => useMutation({ mutationFn: (claimNo: string) => hooks.retry(claimNo) as Promise<unknown> }),
  };
});

import PaymentsPage from "./PaymentsPage";

const refetch = vi.fn();
const refetchTreasury = vi.fn();
const fetchNextPage = vi.fn();

/** What the payments query answers: a loaded first page, unless a case says otherwise. */
function answer(
  items: readonly RewardsAdminPayment[],
  counts?: RewardsPaymentCounts,
  overrides: Record<string, unknown> = {},
) {
  const list = paymentList(items, counts ? { counts } : {});
  return {
    data: { items: list.items, total: list.total, counts: list.counts, skewed: false },
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
    isPlaceholderData: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    pollError: null,
    fetchNextPage,
    refetch,
    ...overrides,
  };
}

/** Holds the payments query's answer for the next cases to render. */
const payments = (
  items: readonly RewardsAdminPayment[],
  counts?: RewardsPaymentCounts,
  overrides: Record<string, unknown> = {},
) => hooks.usePayments.mockReturnValue(answer(items, counts, overrides));

/** What the treasury query answers: the loaded treasury, unless a case says otherwise. */
const treasuryIs = (overrides: Partial<RewardsTreasury> = {}, query: Record<string, unknown> = {}) =>
  hooks.useTreasury.mockReturnValue({
    data: treasuryFixture(overrides),
    isPending: false,
    isError: false,
    error: null,
    isFetching: false,
    refetch: refetchTreasury,
    ...query,
  });

const treasuryFails = (error: unknown) =>
  hooks.useTreasury.mockReturnValue({
    data: undefined,
    isPending: false,
    isError: true,
    error,
    isFetching: false,
    refetch: refetchTreasury,
  });

const URL = "https://rewards.example/v1/admin/payments/RW-0012/retry";
const refusal = (status: number, errorCode?: string, message = "words the server chose") =>
  new HttpError(URL, status, JSON.stringify({ message, errorCode }));

const failedFunds = adminPayment();
const failedWallet = adminPayment({
  claimNo: "RW-0013",
  employee: { name: "Kamal Silva", email: "kamal.silva@example.com" },
  activityName: "Take part in a CSR, community, environmental or blood donation activity",
  coins: 5,
  walletAddress: "0x2222222222222222222222222222222222220A2C",
  failureCode: "wallet_not_found",
  nextAttemptAt: null,
});
const pending = adminPayment({
  claimNo: "RW-0014",
  status: "PENDING",
  failureCode: null,
  attempts: 0,
  failedSince: null,
  nextAttemptAt: "2026-12-04T12:00:00Z",
});
const paid = adminPayment({
  claimNo: "RW-0009",
  status: "PAID",
  failureCode: null,
  attempts: 1,
  failedSince: null,
  nextAttemptAt: null,
  paidAt: "2026-12-03T12:00:00Z",
});
const nowPaid = adminPayment({
  status: "PAID",
  failureCode: null,
  nextAttemptAt: null,
  paidAt: "2026-12-08T05:00:00Z",
});

/** The address the page is at, so a case can see what a click wrote to it. */
function Where() {
  const { pathname, search, state } = useLocation();
  return (
    <div data-testid="where" data-state={JSON.stringify(state)}>
      {`${pathname}${search}`}
    </div>
  );
}
const where = (): string => screen.getByTestId("where").textContent ?? "";

function renderPage(search = "") {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`${rewardsAdminPaths.payments}${search}`]}>
        <Where />
        <Routes>
          <Route path={rewardsAdminPaths.payments} element={<PaymentsPage />} />
          {/* Where a claim's link goes: the case reads the address, and the router has no warning to print. */}
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const rowOf = (claimNo: string): HTMLElement => screen.getByRole("link", { name: claimNo }).closest("tr")!;
const treasuryCard = () => screen.getByRole("region", { name: "Treasury" });

/** The page's one Alert once a Retry has been answered (every case that asks has an ok treasury and a loaded list). */
const alertOf = (): HTMLElement | null => document.querySelector<HTMLElement>(".MuiAlert-root");
async function outcomeAlert(): Promise<HTMLElement> {
  await waitFor(() => expect(alertOf()).not.toBeNull());
  return alertOf()!;
}

/** Presses a failed payment's Retry and confirms it in the dialog that asks first. */
async function confirmRetry(user: ReturnType<typeof userEvent.setup>, claimNo: string): Promise<void> {
  await user.click(screen.getByRole("button", { name: `Retry ${claimNo}` }));
  const dialog = await screen.findByRole("dialog", { name: `Retry ${claimNo}?` });
  await user.click(within(dialog).getByRole("button", { name: "Retry" }));
}

/** A promise the case settles by hand, for a Retry that is still on its way. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  hooks.usePayments.mockReset();
  hooks.useTreasury.mockReset();
  hooks.retry.mockReset();
  // A query's reads answer with a promise, which the notices' Retry waits on.
  refetch.mockReset().mockResolvedValue(undefined);
  refetchTreasury.mockReset().mockResolvedValue(undefined);
  fetchNextPage.mockReset().mockResolvedValue(undefined);
  payments([failedFunds, failedWallet, pending], { PENDING: 1, FAILED: 2, PAID: 5 });
  treasuryIs();
  hooks.retry.mockResolvedValue(nowPaid);
});

afterEach(() => {
  cleanup();
});

describe("the Payments page", () => {
  describe("the heading", () => {
    it("has the overline, exactly one h1 and the help line", () => {
      renderPage();
      expect(screen.getByText("Rewards")).toBeInTheDocument();
      const headings = screen.getAllByRole("heading", { level: 1 });
      expect(headings).toHaveLength(1);
      expect(headings[0]).toHaveTextContent("Payments");
      expect(
        screen.getByText("Approved claims whose coins haven't arrived yet, and the treasury they're paid from."),
      ).toBeInTheDocument();
    });

    it("names the screen in the browser title", () => {
      renderPage();
      expect(document.title).toBe("Payments · Rewards · One App");
    });
  });

  describe("keeping current", () => {
    it("asks the treasury to be read again every 30 seconds while the page shows it", () => {
      renderPage();
      expect(hooks.useTreasury).toHaveBeenCalledWith(true, 30_000);
    });
  });

  describe("the treasury", () => {
    it("shows the wallet's last four characters and the balance", () => {
      renderPage();
      const card = treasuryCard();
      expect(within(card).getByRole("heading", { level: 2, name: "Treasury" })).toBeInTheDocument();
      expect(within(card).getByText("Wallet …0001")).toBeInTheDocument();
      expect(within(card).getByText("Balance")).toBeInTheDocument();
      expect(within(card).getByText("4,950 coins")).toBeInTheDocument();
      expect(within(card).queryByRole("alert")).not.toBeInTheDocument();
      expect(within(card).queryByRole("status")).not.toBeInTheDocument();
    });

    it("never shows the whole wallet address", () => {
      renderPage();
      expect(treasuryCard()).not.toHaveTextContent("0x7265");
    });

    it("asks for the treasury, whoever opens the page, since only People Operations can", () => {
      renderPage();
      expect(hooks.useTreasury).toHaveBeenCalledWith(true, expect.anything());
    });

    it("warns with the balance and the warning level when it is low", () => {
      treasuryIs({ low: true, balance: "950" });
      renderPage();
      const card = treasuryCard();
      expect(within(card).getByRole("status")).toHaveTextContent(
        "The treasury is running low: 950 coins left, below the warning level of 1,000 coins. " +
          "Payments fail once it can't cover them.",
      );
      expect(within(card).getByText("950 coins")).toBeInTheDocument();
    });

    it("warns that it is low without a balance when it has none to name", () => {
      treasuryIs({ low: true, balance: null });
      renderPage();
      const card = treasuryCard();
      expect(within(card).getByRole("status")).toHaveTextContent(/^The treasury is running low\.$/);
      expect(within(card).getByText("Unavailable")).toBeInTheDocument();
    });

    it("says payments are on hold when the wallet is not Rewards' own, and shows no balance", () => {
      treasuryIs({ pinState: "mismatch", balance: null });
      renderPage();
      const card = treasuryCard();
      expect(within(card).getByRole("alert")).toHaveTextContent(
        "The treasury wallet doesn't match Rewards' setup, so payments are on hold. " +
          "Ask the Rewards team to check it.",
      );
      expect(within(card).getByText("Unavailable")).toBeInTheDocument();
    });

    it("warns that payments are on hold when the guard could not check the wallet, and shows no balance", () => {
      treasuryIs({ pinState: "error", balance: null });
      renderPage();
      const card = treasuryCard();
      const warning = within(card).getByRole("status");
      expect(warning).toHaveTextContent(
        "Couldn't check the treasury wallet, so payments are on hold. They're tried again by themselves.",
      );
      expect(warning).toHaveClass("MuiAlert-colorWarning");
      expect(within(card).queryByText("Can't read the treasury balance right now.")).not.toBeInTheDocument();
      expect(within(card).getByText("Unavailable")).toBeInTheDocument();
    });

    it("says it cannot read the balance, as news, when the guard has not checked yet", () => {
      treasuryIs({ pinState: "unknown", balance: null });
      renderPage();
      const card = treasuryCard();
      const note = within(card).getByRole("status");
      expect(note).toHaveTextContent("Can't read the treasury balance right now.");
      expect(note).toHaveClass("MuiAlert-colorInfo");
      expect(card).not.toHaveTextContent(/on hold/);
      expect(within(card).getByText("Unavailable")).toBeInTheDocument();
    });

    it("shows a placeholder while the treasury loads, and the payments still show", () => {
      treasuryIs({}, { data: undefined, isPending: true });
      renderPage();
      expect(within(treasuryCard()).getByRole("status", { name: "Loading the treasury" })).toHaveAttribute(
        "aria-busy",
        "true",
      );
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
    });

    it("says it could not read the treasury in its own words, and the payments still show", async () => {
      treasuryFails(new HttpError("/admin/treasury", 503, JSON.stringify({ errorCode: "coins_unavailable" })));
      const user = renderPage();
      const card = treasuryCard();
      expect(within(card).getByRole("alert")).toHaveTextContent("Couldn't read the treasury. Try again in a minute.");
      // Not the wallets' words of M1's coins_unavailable.
      expect(card).not.toHaveTextContent(/wallets/i);
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
      await user.click(within(card).getByRole("button", { name: "Retry" }));
      expect(refetchTreasury).toHaveBeenCalledTimes(1);
      expect(refetch).not.toHaveBeenCalled();
    });

    it("waits for the read the person asked for to end before Retry asks again", async () => {
      treasuryFails(new HttpError("/admin/treasury", 503, "{}"));
      const reading = deferred<unknown>();
      refetchTreasury.mockReturnValue(reading.promise);
      const user = renderPage();
      await user.click(within(treasuryCard()).getByRole("button", { name: "Retry" }));
      expect(within(treasuryCard()).getByRole("button", { name: "Retry" })).toBeDisabled();

      await act(async () => reading.resolve(undefined));
      expect(within(treasuryCard()).getByRole("button", { name: "Retry" })).toBeEnabled();
    });

    it("does not call Retry busy for a read the page made itself, as the 30-second one is", () => {
      hooks.useTreasury.mockReturnValue({
        data: undefined,
        isPending: false,
        isError: true,
        error: new HttpError("/admin/treasury", 503, "{}"),
        isFetching: true,
        refetch: refetchTreasury,
      });
      renderPage();
      expect(within(treasuryCard()).getByRole("button", { name: "Retry" })).toBeEnabled();
    });

    it("keeps the treasury it has when a refresh fails, and says so", () => {
      treasuryIs({}, { isError: true, error: new HttpError("/admin/treasury", 503, "{}") });
      renderPage();
      const card = treasuryCard();
      expect(within(card).getByText("4,950 coins")).toBeInTheDocument();
      expect(within(card).getByRole("alert")).toHaveTextContent(
        "Couldn't refresh the treasury. Try again in a minute.",
      );
    });
  });

  describe("the filters", () => {
    it("shows Open, Failed, Pending and Paid with how many payments each holds", () => {
      renderPage();
      const group = screen.getByRole("group", { name: "Filter payments" });
      expect(
        within(group)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["Open 3", "Failed 2", "Pending 1", "Paid 5"]);
    });

    it("presses Open, and asks for the open payments, when the address names no status", () => {
      renderPage();
      expect(screen.getByRole("button", { name: "Open 3" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Failed 2" })).toHaveAttribute("aria-pressed", "false");
      expect(hooks.usePayments).toHaveBeenLastCalledWith(undefined);
    });

    it("reads the status from the address, and asks for that list", () => {
      renderPage("?status=failed");
      expect(screen.getByRole("button", { name: "Failed 2" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.getByRole("button", { name: "Open 3" })).toHaveAttribute("aria-pressed", "false");
      expect(hooks.usePayments).toHaveBeenLastCalledWith("FAILED");
    });

    it("puts a pick in the address, and leaves it clean for Open", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Paid 5" }));
      expect(where()).toBe("/people-ops/rewards/payments?status=paid");
      expect(hooks.usePayments).toHaveBeenLastCalledWith("PAID");
      await user.click(screen.getByRole("button", { name: "Open 3" }));
      expect(where()).toBe("/people-ops/rewards/payments");
      expect(hooks.usePayments).toHaveBeenLastCalledWith(undefined);
    });

    it("counts the open payments from the pending and the failed ones, whatever list is shown", () => {
      payments([paid], { PENDING: 4, FAILED: 7, PAID: 9 });
      renderPage("?status=paid");
      expect(screen.getByRole("button", { name: "Open 11" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Failed 7" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Pending 4" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Paid 9" })).toBeInTheDocument();
    });
  });

  describe("the payments", () => {
    // A failed payment's next try reads as a time only while it is still to come, so the clock is set: the day the
    // fixtures were written, before any of their next tries.
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-12-04T10:00:00Z"));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("shows each payment's claim, claimant, activity, coins, wallet and status", () => {
      renderPage();
      const table = screen.getByRole("table", { name: "Payments" });
      expect(
        within(table)
          .getAllByRole("columnheader")
          .map((h) => h.textContent),
      ).toEqual(["Claim", "Employee", "Activity", "Coins", "Wallet", "Status", "Details", "Actions"]);
      const row = rowOf("RW-0012");
      expect(within(row).getByText("Sam Shopper")).toBeInTheDocument();
      expect(within(row).getByText("sam.shopper@example.com")).toBeInTheDocument();
      expect(within(row).getByText("External certification passed (job-related)")).toBeInTheDocument();
      expect(within(row).getByText("10")).toBeInTheDocument();
      expect(within(row).getByText("…8F3A")).toBeInTheDocument();
      expect(within(row).getByText("Failed")).toBeInTheDocument();
      expect(row).not.toHaveTextContent("0x1111");
    });

    it("links the claim number to the claim over Approvals", () => {
      renderPage();
      expect(screen.getByRole("link", { name: "RW-0012" })).toHaveAttribute(
        "href",
        "/people-ops/rewards/approvals/RW-0012",
      );
    });

    it("opens the claim from the list, so closing it steps back to Payments", async () => {
      const user = renderPage("?status=failed");
      await user.click(screen.getByRole("link", { name: "RW-0012" }));
      expect(where()).toBe("/people-ops/rewards/approvals/RW-0012");
      expect(JSON.parse(screen.getByTestId("where").getAttribute("data-state") ?? "null")).toEqual({ fromList: true });
    });

    it("explains a failed payment: why, since when and when it is tried next", () => {
      renderPage();
      const row = rowOf("RW-0012");
      expect(within(row).getByText("The treasury didn't have enough coins.")).toBeInTheDocument();
      expect(within(row).getByText(`Failing since ${dayOf(failedFunds.failedSince!)}`)).toBeInTheDocument();
      expect(within(row).getByText(`Next try ${formatInstant(failedFunds.nextAttemptAt!)}`)).toBeInTheDocument();
      expect(row).not.toHaveTextContent("Won't retry by itself");
    });

    it("says a failed payment whose next try is due is tried in under a minute, not at a time in the past", () => {
      vi.setSystemTime(new Date("2026-12-04T10:30:00Z"));
      renderPage();
      const row = rowOf("RW-0012");
      expect(within(row).getByText("Next try in under a minute")).toBeInTheDocument();
      expect(row).not.toHaveTextContent(formatInstant(failedFunds.nextAttemptAt!));
      // A payment with no next try is still the person's to retry.
      expect(within(rowOf("RW-0013")).getByText("Won't retry by itself")).toBeInTheDocument();
    });

    it("says a failed payment with no next try will not retry by itself", () => {
      renderPage();
      const row = rowOf("RW-0013");
      expect(within(row).getByText("The employee's wallet no longer exists.")).toBeInTheDocument();
      expect(within(row).getByText("Won't retry by itself")).toBeInTheDocument();
      expect(row).not.toHaveTextContent("Next try");
    });

    it("tells whether the payout will try again from the payment's own next try, not from why it failed", () => {
      payments([
        adminPayment({ claimNo: "RW-0020", failureCode: "insufficient_funds", nextAttemptAt: null }),
        adminPayment({ claimNo: "RW-0021", failureCode: "wallet_not_found", nextAttemptAt: "2026-12-05T09:00:00Z" }),
      ]);
      renderPage();
      expect(within(rowOf("RW-0020")).getByText("Won't retry by itself")).toBeInTheDocument();
      const next = formatInstant("2026-12-05T09:00:00Z");
      expect(within(rowOf("RW-0021")).getByText(`Next try ${next}`)).toBeInTheDocument();
      expect(rowOf("RW-0021")).not.toHaveTextContent("Won't retry by itself");
    });

    it("words a failure with no code, or one it has no words for, plainly, never as a code", () => {
      payments([adminPayment({ claimNo: "RW-0020", failureCode: "brand_new_code" as never })]);
      renderPage();
      expect(within(rowOf("RW-0020")).getByText("The payment didn't go through.")).toBeInTheDocument();
      expect(screen.queryByText(/brand_new_code/)).not.toBeInTheDocument();
    });

    it("shows a payment not yet tried as pending", () => {
      renderPage();
      const row = rowOf("RW-0014");
      expect(within(row).getByText("Pending")).toBeInTheDocument();
      expect(within(row).getByText("Not tried yet")).toBeInTheDocument();
      expect(within(row).queryByRole("button")).not.toBeInTheDocument();
    });

    it("shows how many attempts a pending payment has had", () => {
      payments([adminPayment({ claimNo: "RW-0014", status: "PENDING", failureCode: null, attempts: 2 })]);
      renderPage();
      expect(within(rowOf("RW-0014")).getByText("Attempt 2")).toBeInTheDocument();
    });

    it("shows when a paid payment was paid", () => {
      payments([paid]);
      renderPage("?status=paid");
      const row = rowOf("RW-0009");
      expect(within(row).getByText("Paid")).toBeInTheDocument();
      expect(within(row).getByText(`Paid ${formatInstant(paid.paidAt!)}`)).toBeInTheDocument();
      expect(within(row).queryByRole("button")).not.toBeInTheDocument();
    });

    it("lists a payment in a status it does not know, with the status as written, and the page stands", () => {
      const refunded = adminPayment({ claimNo: "RW-0015", status: "REFUNDED" as RewardsPaymentStatus });
      payments([failedFunds, refunded]);
      renderPage();
      const row = rowOf("RW-0015");
      expect(within(row).getByText("REFUNDED")).toBeInTheDocument();
      expect(within(row).queryByRole("button")).not.toBeInTheDocument();
      expect(within(rowOf("RW-0012")).getByText("Failed")).toBeInTheDocument();
    });

    it("offers Retry on failed payments only, each named for its claim", () => {
      payments([failedFunds, failedWallet, pending, paid]);
      renderPage();
      expect(screen.getByRole("button", { name: "Retry RW-0012" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Retry RW-0013" })).toBeInTheDocument();
      expect(within(rowOf("RW-0014")).queryByRole("button")).not.toBeInTheDocument();
      expect(within(rowOf("RW-0009")).queryByRole("button")).not.toBeInTheDocument();
      expect(screen.getAllByRole("button", { name: /^Retry RW-/ })).toHaveLength(2);
    });
  });

  describe("Retry", () => {
    it("asks first, naming the coins and the wallet, and sends nothing until it is confirmed", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Retry RW-0012" }));
      const dialog = await screen.findByRole("dialog", { name: "Retry RW-0012?" });
      expect(dialog).toHaveTextContent("10 coins go to Sam Shopper's wallet");
      expect(dialog).toHaveTextContent(shortAddress(failedFunds.walletAddress));
      expect(dialog).toHaveTextContent("never sent twice");
      expect(hooks.retry).not.toHaveBeenCalled();
    });

    it("sends nothing when the ask is cancelled, and Retry can be pressed again", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Retry RW-0012" }));
      const dialog = await screen.findByRole("dialog", { name: "Retry RW-0012?" });
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(hooks.retry).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Retry RW-0012" })).toBeEnabled();
    });

    it("sends nothing when the ask is dismissed with Escape", async () => {
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Retry RW-0012" }));
      await screen.findByRole("dialog", { name: "Retry RW-0012?" });
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(hooks.retry).not.toHaveBeenCalled();
    });

    it("does not confirm on a second Enter after the one that opened the ask", async () => {
      const user = renderPage();
      screen.getByRole("button", { name: "Retry RW-0012" }).focus();
      await user.keyboard("{Enter}");
      await screen.findByRole("dialog", { name: "Retry RW-0012?" });
      await user.keyboard("{Enter}");
      expect(screen.getByRole("dialog", { name: "Retry RW-0012?" })).toBeInTheDocument();
      expect(hooks.retry).not.toHaveBeenCalled();
    });

    it("once confirmed, closes the ask and says it is retrying while it waits", async () => {
      const waiting = deferred<RewardsAdminPayment>();
      hooks.retry.mockReturnValue(waiting.promise);
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(hooks.retry).toHaveBeenCalledTimes(1);
      expect(hooks.retry).toHaveBeenCalledWith("RW-0012");
      const busy = await screen.findByRole("button", { name: "Retrying RW-0012" });
      expect(busy).toBeDisabled();
      expect(busy).toHaveTextContent("Retrying…");
      waiting.resolve(nowPaid);
      expect(await screen.findByText("RW-0012 was paid.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Retry RW-0012" })).toBeEnabled();
    });

    it("cannot be pressed twice while it is on its way", async () => {
      hooks.retry.mockReturnValue(deferred<RewardsAdminPayment>().promise);
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const busy = await screen.findByRole("button", { name: "Retrying RW-0012" });
      // The button is disabled, and a disabled button takes no click, even one that is forced.
      fireEvent.click(busy);
      expect(hooks.retry).toHaveBeenCalledTimes(1);
    });

    it("keeps the other failed payments' buttons free while one is retrying", async () => {
      hooks.retry.mockReturnValue(deferred<RewardsAdminPayment>().promise);
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      await screen.findByRole("button", { name: "Retrying RW-0012" });
      expect(screen.getByRole("button", { name: "Retry RW-0013" })).toBeEnabled();
      await confirmRetry(user, "RW-0013");
      expect(hooks.retry).toHaveBeenCalledTimes(2);
      expect(hooks.retry).toHaveBeenLastCalledWith("RW-0013");
      expect(screen.getByRole("button", { name: "Retrying RW-0012" })).toBeDisabled();
    });

    it("says a payment an older backend paid inside the Retry was paid", async () => {
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      expect(alert).toHaveTextContent("RW-0012 was paid.");
      expect(alert).toHaveClass("MuiAlert-colorSuccess");
    });

    it("says a queued payment will be retried within a minute, as news, though it still shows as failed", async () => {
      hooks.retry.mockResolvedValue(adminPayment({ failureCode: "insufficient_funds" }));
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      expect(alert).toHaveTextContent("RW-0012 will be retried within a minute.");
      expect(alert).toHaveClass("MuiAlert-colorInfo");
      expect(alert).not.toHaveTextContent(/failed again|treasury/i);
      expect(screen.getByRole("button", { name: "Retry RW-0012" })).toBeEnabled();
    });

    it("says the same of a payment that is still pending", async () => {
      hooks.retry.mockResolvedValue(adminPayment({ status: "PENDING", failureCode: null }));
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      expect(await screen.findByText("RW-0012 will be retried within a minute.")).toBeInTheDocument();
    });

    it("says a payment that was paid meanwhile was already paid", async () => {
      hooks.retry.mockRejectedValue(refusal(409, "already_paid"));
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      expect(alert).toHaveTextContent("RW-0012 was already paid.");
      expect(alert).toHaveClass("MuiAlert-colorError");
      expect(screen.queryByText("This payment has already gone through.")).not.toBeInTheDocument();
    });

    it("says a payment that is being sent is being sent right now", async () => {
      hooks.retry.mockRejectedValue(refusal(409, "payment_in_progress"));
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      expect(await screen.findByText("RW-0012 is being sent right now. Try again in a minute.")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Retry RW-0012" })).toBeEnabled();
    });

    it.each([
      ["a lost connection", new TypeError("Failed to fetch")],
      ["a request that gave up", new RequestTimeoutError(URL, 60_000)],
      ["a gateway timeout", new HttpError(URL, 504, "<html>Gateway Timeout</html>")],
      ["a bad gateway", new HttpError(URL, 502, "")],
      ["an unavailable gateway", new HttpError(URL, 503, "")],
    ])("says it cannot tell whether the retry went through after %s, as news and not as an error", async (_n, err) => {
      hooks.retry.mockRejectedValue(err);
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      expect(alert).toHaveTextContent(
        "We couldn't tell whether the retry of RW-0012 went through. The list shows it as it stands now.",
      );
      expect(alert).toHaveClass("MuiAlert-colorInfo");
      expect(alert).not.toHaveTextContent(/Failed to fetch|504/);
      expect(screen.getByRole("button", { name: "Retry RW-0012" })).toBeEnabled();
    });

    it("says it cannot tell when the answer holds no payment", async () => {
      hooks.retry.mockResolvedValue(null);
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      expect(await outcomeAlert()).toHaveTextContent(
        "We couldn't tell whether the retry of RW-0012 went through. The list shows it as it stands now.",
      );
    });

    it("shows the server's own words for any other refusal, never the raw body", async () => {
      hooks.retry.mockRejectedValue(refusal(404, undefined, "No payment found."));
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      expect(alert).toHaveTextContent("No payment found.");
      expect(alert).not.toHaveTextContent("errorCode");
    });

    it("moves focus to the outcome, so it is read wherever the list is scrolled to", async () => {
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      await waitFor(() => expect(alert).toHaveFocus());
    });

    it.each([
      ["paid", undefined, "RW-0012 was paid."],
      ["queued", adminPayment({ failureCode: "insufficient_funds" }), "RW-0012 will be retried within a minute."],
      ["lost", null, "We couldn't tell whether the retry of RW-0012 went through."],
    ])(
      "announces an outcome that was %s once, by the focus it takes, not also as a live region",
      async (_n, answer, text) => {
        if (answer !== undefined) hooks.retry.mockResolvedValue(answer);
        const user = renderPage();
        await confirmRetry(user, "RW-0012");
        const alert = await outcomeAlert();
        await waitFor(() => expect(alert).toHaveFocus());
        // A group named by its message: focus announces it, and nothing asks a screen reader to read it a second time.
        expect(alert).toHaveAttribute("role", "group");
        expect(alert).not.toHaveAttribute("aria-live");
        expect(screen.getByRole("group", { name: new RegExp(`^${text}`) })).toBe(alert);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
      },
    );

    it("can be dismissed", async () => {
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      await user.click(within(alert).getByRole("button", { name: "Dismiss" }));
      expect(alertOf()).toBeNull();
    });

    it("hands focus to the page's heading when it is dismissed, so it does not fall to the page's end", async () => {
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      const alert = await outcomeAlert();
      await user.click(within(alert).getByRole("button", { name: "Dismiss" }));
      expect(alertOf()).toBeNull();
      expect(screen.getByRole("heading", { level: 1, name: "Payments" })).toHaveFocus();
    });

    it("shows the latest outcome only, naming its claim", async () => {
      hooks.retry.mockResolvedValueOnce(nowPaid).mockRejectedValueOnce(refusal(409, "already_paid"));
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      await screen.findByText("RW-0012 was paid.");
      await confirmRetry(user, "RW-0013");
      expect(await screen.findByText("RW-0013 was already paid.")).toBeInTheDocument();
      expect(screen.queryByText("RW-0012 was paid.")).not.toBeInTheDocument();
    });

    it("still reports the outcome when the payment has left the list by the time it settles", async () => {
      const waiting = deferred<RewardsAdminPayment>();
      hooks.retry.mockReturnValue(waiting.promise);
      const user = renderPage();
      await confirmRetry(user, "RW-0012");
      await screen.findByRole("button", { name: "Retrying RW-0012" });
      // The list is read again before the Retry settles, and the paid payment is no longer an open one: its row,
      // and the button that asked, are gone when the answer comes.
      payments([failedWallet, pending], { PENDING: 1, FAILED: 1, PAID: 6 });
      // Picking a list makes the page read the payments again.
      await user.click(screen.getByRole("button", { name: "Failed 2" }));
      expect(screen.queryByRole("link", { name: "RW-0012" })).not.toBeInTheDocument();
      waiting.resolve(nowPaid);
      expect(await screen.findByText("RW-0012 was paid.")).toBeInTheDocument();
    });
  });

  describe("when there is nothing to list", () => {
    it.each<[RewardsPaymentStatus | undefined, string, string]>([
      [undefined, "", "No payments need attention."],
      ["FAILED", "?status=failed", "No failed payments."],
      ["PENDING", "?status=pending", "No pending payments."],
      ["PAID", "?status=paid", "No payments yet."],
    ])("says so for the %s list", (_status, search, copy) => {
      payments([], { PENDING: 0, FAILED: 0, PAID: 0 });
      renderPage(search);
      expect(screen.getByText(copy)).toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("keeps the filters, so another list can be tried", () => {
      payments([], { PENDING: 0, FAILED: 0, PAID: 5 });
      renderPage();
      expect(screen.getByRole("button", { name: "Paid 5" })).toBeInTheDocument();
    });
  });

  describe("load more", () => {
    it("shows none when every payment is loaded", () => {
      renderPage();
      expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    });

    it("asks for the next page", async () => {
      payments([failedFunds], undefined, { hasNextPage: true });
      const user = renderPage();
      await user.click(screen.getByRole("button", { name: "Load more" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
    });

    it("says it is loading while the next page comes, and cannot be pressed twice", () => {
      payments([failedFunds], undefined, { hasNextPage: true, isFetchingNextPage: true });
      renderPage();
      expect(screen.getByRole("button", { name: "Loading…" })).toBeDisabled();
    });
  });

  describe("while a list is on its way", () => {
    it("shows a busy placeholder while the first page loads, and the treasury still shows", () => {
      hooks.usePayments.mockReturnValue(answer([], undefined, { data: undefined, isPending: true }));
      renderPage();
      expect(screen.getByRole("status", { name: "Loading the payments" })).toHaveAttribute("aria-busy", "true");
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(within(treasuryCard()).getByText("4,950 coins")).toBeInTheDocument();
    });

    it("dims the earlier list's payments, marks them busy and hides Load more while the next list loads", () => {
      payments([failedFunds], undefined, { isPlaceholderData: true, hasNextPage: true });
      renderPage("?status=paid");
      const region = screen.getByRole("region", { name: "Payments" });
      expect(region).toHaveAttribute("aria-busy", "true");
      expect(region).toHaveStyle({ opacity: "0.6" });
      expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    });

    it("shows the loading block, not the empty copy as fact, while another list loads over an empty one", () => {
      payments([], { PENDING: 0, FAILED: 0, PAID: 5 }, { isPlaceholderData: true });
      renderPage("?status=paid");
      expect(screen.getByRole("status", { name: "Loading the payments" })).toBeInTheDocument();
      expect(screen.queryByText("No payments yet.")).not.toBeInTheDocument();
    });

    it("is not busy once its own payments are in", () => {
      renderPage();
      expect(screen.getByRole("region", { name: "Payments" })).toHaveAttribute("aria-busy", "false");
    });
  });

  describe("when the payments cannot be had", () => {
    it("says so with the server's words, and Retry asks again", async () => {
      hooks.usePayments.mockReturnValue(
        answer([], undefined, {
          data: undefined,
          isError: true,
          error: new HttpError("/admin/payments", 500, JSON.stringify({ message: "The service is busy." })),
        }),
      );
      const user = renderPage();
      const notice = screen.getByRole("alert");
      expect(notice).toHaveTextContent("Couldn't load the payments. The service is busy.");
      await user.click(within(notice).getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(refetchTreasury).not.toHaveBeenCalled();
    });

    it("waits for the read the person asked for to end before Retry asks again", async () => {
      hooks.usePayments.mockReturnValue(
        answer([], undefined, { data: undefined, isError: true, error: new HttpError("/admin/payments", 500, "{}") }),
      );
      const reading = deferred<unknown>();
      refetch.mockReturnValue(reading.promise);
      const user = renderPage();
      await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
      expect(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" })).toBeDisabled();

      await act(async () => reading.resolve(undefined));
      expect(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" })).toBeEnabled();
    });

    it("does the same for the next page that Retry asks for", async () => {
      payments([failedFunds], undefined, {
        isError: true,
        error: new HttpError("/admin/payments", 503, "{}"),
        hasNextPage: true,
        isFetchNextPageError: true,
      });
      const reading = deferred<unknown>();
      fetchNextPage.mockReturnValue(reading.promise);
      const user = renderPage();
      await user.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
      expect(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" })).toBeDisabled();

      await act(async () => reading.resolve(undefined));
      expect(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" })).toBeEnabled();
    });

    it.each([
      ["the payments never loaded", { data: undefined }],
      ["a refresh of the payments failed", {}],
    ])("does not call Retry busy for a read the page made itself, as the 30-second one is, when %s", (_n, shape) => {
      hooks.usePayments.mockReturnValue(
        answer([failedFunds], undefined, {
          ...shape,
          isError: true,
          error: new HttpError("/admin/payments", 503, "{}"),
          isFetching: true,
        }),
      );
      renderPage();
      expect(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" })).toBeEnabled();
    });

    it("keeps the heading and the treasury", () => {
      hooks.usePayments.mockReturnValue(
        answer([], undefined, { data: undefined, isError: true, error: new HttpError("/admin/payments", 500, "{}") }),
      );
      renderPage();
      expect(screen.getByRole("heading", { level: 1, name: "Payments" })).toBeInTheDocument();
      expect(within(treasuryCard()).getByText("4,950 coins")).toBeInTheDocument();
    });

    it("keeps the payments it has when a refresh fails, and says so", async () => {
      payments([failedFunds], undefined, { isError: true, error: new HttpError("/admin/payments", 503, "{}") });
      const user = renderPage();
      const notice = screen.getByRole("alert");
      expect(notice).toHaveTextContent("Couldn't refresh the payments.");
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
      await user.click(within(notice).getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(fetchNextPage).not.toHaveBeenCalled();
    });

    it("says the payments may be out of date when the background reads keep failing, and Retry reads again", async () => {
      payments([failedFunds], undefined, { pollError: new HttpError("/admin/payments", 503, "{}") });
      const user = renderPage();
      const notice = screen.getByRole("alert");
      expect(notice).toHaveTextContent("Couldn't refresh the payments.");
      expect(screen.getByRole("link", { name: "RW-0012" })).toBeInTheDocument();
      await user.click(within(notice).getByRole("button", { name: "Retry" }));
      expect(refetch).toHaveBeenCalledTimes(1);
      expect(fetchNextPage).not.toHaveBeenCalled();
    });

    it("shows no notice while the background reads are well", () => {
      payments([failedFunds]);
      renderPage();
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows one notice, the list's own, when both the list and the background reads have failed", () => {
      payments([failedFunds], undefined, {
        isError: true,
        error: new HttpError("/admin/payments", 503, "{}"),
        pollError: new HttpError("/admin/payments", 503, "{}"),
      });
      renderPage();
      expect(screen.getAllByRole("alert")).toHaveLength(1);
    });

    it("keeps the payments it has when the next page fails, and Retry asks for that page", async () => {
      payments([failedFunds], undefined, {
        isError: true,
        error: new HttpError("/admin/payments", 503, "{}"),
        hasNextPage: true,
        isFetchNextPageError: true,
      });
      const user = renderPage();
      const notice = screen.getByRole("alert");
      expect(notice).toHaveTextContent("Couldn't load more payments.");
      await user.click(within(notice).getByRole("button", { name: "Retry" }));
      expect(fetchNextPage).toHaveBeenCalledTimes(1);
      expect(refetch).not.toHaveBeenCalled();
    });
  });
});
