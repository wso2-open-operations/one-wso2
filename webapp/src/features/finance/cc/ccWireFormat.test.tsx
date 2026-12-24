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

import { focusManager, onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { localIsoDateOffset } from "@utils/localDate";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// These exercise the query functions themselves. The expense port taught us
// that hook-mocked screen tests cannot see a broken data path — a search that
// fired, returned 200 and was discarded passed 42 of them.

const requests: { method: string; url: string; body?: unknown }[] = [];
/** The `timeoutMs` each request was sent with, by method and URL. */
const timeouts = new Map<string, number | undefined>();
type Options = { timeoutMs?: number } | undefined;
const responses = {
  cards: [] as unknown[],
  userInfo: {} as unknown,
  cardsFail: false,
  rules: [] as unknown[],
  rule: {} as unknown,
  /** What each POST or PATCH does in turn: rejects with the error, or resolves when there is none. */
  writeFailures: [] as (Error | undefined)[],
  /** Set to hold back the answer to every POST after the first `n`. */
  writesAnswered: Number.POSITIVE_INFINITY,
  /** Answers the POST last held back. */
  answerHeldWrite: () => {},
  /** The access token a request is sent with. */
  token: () => Promise.resolve("token"),
  mappings: [] as unknown[],
  mapping: {} as unknown,
  /** Set to leave every GET of the supplier mappings unanswered. */
  holdMappings: false,
};

// A 4xx, which `financeRetry` doesn't retry, so a failure shows at once.
const { MockHttpError } = vi.hoisted(() => ({
  MockHttpError: class extends Error {
    /** An HTTP failure with `status`, and the body the server sent, if any. */
    constructor(
      public status: number,
      public responseBody = "",
    ) {
      super(`HTTP ${status}`);
    }
  },
}));

vi.mock("@api/http", () => ({
  authedGet: (url: string, _token: string, _headers: unknown, options: Options) => {
    requests.push({ method: "GET", url });
    timeouts.set(`GET ${url}`, options?.timeoutMs);
    if (url.endsWith("/user-info")) return Promise.resolve(responses.userInfo);
    if (url.endsWith("/tagging-rules")) return Promise.resolve(responses.rules);
    if (url.includes("/tagging-rules/")) return Promise.resolve(responses.rule);
    if (url.endsWith("/supplier-mappings")) {
      return responses.holdMappings ? new Promise(() => {}) : Promise.resolve(responses.mappings);
    }
    if (responses.cardsFail) return Promise.reject(new MockHttpError(403));
    return Promise.resolve(responses.cards);
  },
  authedPost: (url: string, _token: string, body: unknown, _headers: unknown, options: Options) => {
    requests.push({ method: "POST", url, body });
    timeouts.set(`POST ${url}`, options?.timeoutMs);
    if (url.includes("/supplier-mappings")) return Promise.resolve(responses.mapping);
    if (responses.writesAnswered-- <= 0) {
      return new Promise((resolve) => {
        responses.answerHeldWrite = () => resolve(responses.rule);
      });
    }
    const failure = responses.writeFailures.shift();
    return failure ? Promise.reject(failure) : Promise.resolve(responses.rule);
  },
  authedPatch: (url: string, _token: string, body: unknown, _headers: unknown, options: Options) => {
    requests.push({ method: "PATCH", url, body });
    timeouts.set(`PATCH ${url}`, options?.timeoutMs);
    if (url.includes("/supplier-mappings")) return Promise.resolve(responses.mapping);
    const failure = responses.writeFailures.shift();
    return failure ? Promise.reject(failure) : Promise.resolve(responses.rule);
  },
  authedPostText: (url: string, _token: string, body: unknown) => {
    requests.push({ method: "POST", url, body });
    return Promise.resolve("");
  },
  authedDelete: (url: string, _token: string, _headers: unknown, options: Options) => {
    requests.push({ method: "DELETE", url });
    timeouts.set(`DELETE ${url}`, options?.timeoutMs);
    const failure = responses.writeFailures.shift();
    return failure ? Promise.reject(failure) : Promise.resolve(undefined);
  },
  fetchWithReauth: vi.fn(),
  HttpError: MockHttpError,
}));
vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => () => responses.token() }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sub-1" }, retry: vi.fn() }),
  foldIdentityError: (q: unknown) => q,
}));
vi.mock("@config/apiConfig", () => ({
  isCcBackendConfigured: () => true,
  ccServiceUrls: {
    userInfo: "https://cc.test/user-info",
    creditCards: "https://cc.test/credit-cards",
    creditCardLabel: (id: number, label: string) =>
      `https://cc.test/credit-cards/${id}?label=${encodeURIComponent(label)}`,
    transactions: (q: string) => `https://cc.test/transactions${q}`,
    jobNumberDetails: (j: string) => `https://cc.test/travels/${encodeURIComponent(j)}`,
    taggingRules: "https://cc.test/tagging-rules",
    taggingRule: (id: number) => `https://cc.test/tagging-rules/${id}`,
    supplierMappings: "https://cc.test/supplier-mappings",
    supplierMapping: (id: number) => `https://cc.test/supplier-mappings/${id}`,
    uploadTransactions: (bank: string, file: string) => `https://cc.test/transactions/upload/${bank}/${file}`,
    transactionSummary: "https://cc.test/transactions/new-transaction-summary",
    submittedByCategory: "https://cc.test/transactions/submitted-transaction-summary",
    cardHolderCompliance: "https://cc.test/transactions/card-holder-compliance-summary",
  },
}));

const {
  useCreditCards,
  useCcTransactions,
  useCcCardHolderCompliance,
  useCcSubmittedByCategory,
  useCcTransactionSummary,
  useCcOwnCards,
  useCcTaggingRules,
  useCcTaggingRule,
  useCcSupplierMappings,
} = await import("./useCc");
const {
  useCcCreateTaggingRule,
  useCcUpdateTaggingRule,
  useCcDeleteTaggingRule,
  useCcImportTaggingRules,
  useCcCreateSupplierMapping,
  useCcUpdateSupplierMapping,
  useCcDeleteSupplierMapping,
  useCcRefreshSupplierMappings,
  useCcUploadTransactions,
} = await import("./useCcMutations");

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const active = { id: 1, ccNumber: "1111", label: "Travel", status: "Active" };
const closed = { id: 2, ccNumber: "2222", label: "Old", status: "Inactive" };

beforeEach(() => {
  requests.length = 0;
  timeouts.clear();
  responses.cards = [active, closed];
  responses.userInfo = {};
  responses.cardsFail = false;
  responses.rules = [];
  responses.rule = {};
  responses.writeFailures = [];
  responses.writesAnswered = Number.POSITIVE_INFINITY;
  responses.token = () => Promise.resolve("token");
  responses.mappings = [];
  responses.mapping = {};
  responses.holdMappings = false;
});

// creditCard.ts:57-62 keeps only active cards unless asked otherwise. The flag
// was already in the port's cache key but never applied, so a closed card still
// appeared in the picker.
describe("which credit cards reach the picker", () => {
  it("drops closed cards by default", async () => {
    const { result } = renderHook(() => useCreditCards(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([active]);
  });

  it("keeps them when inactive ones are asked for", async () => {
    const { result } = renderHook(() => useCreditCards(true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([active, closed]);
  });

  it("treats the status case-insensitively, as the source does", async () => {
    responses.cards = [{ ...active, status: "ACTIVE" }, { ...closed, status: "inactive" }];
    const { result } = renderHook(() => useCreditCards(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toHaveLength(1);
  });
});

// utils.ts:21-33 advances the window's end by a day before formatting it.
// Asking up to today can exclude transactions dated today.
describe("the transaction window", () => {
  it("asks up to tomorrow, not today", async () => {
    renderHook(() => useCcTransactions(), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    const url = requests[0].url;
    expect(url).toContain(`dateTo=${localIsoDateOffset(1)}`);
    expect(url).not.toContain(`dateTo=${localIsoDateOffset(0)}`);
  });

  // utils.ts:21-33 — fetchTransactions defaults to `range || 7`, and New /
  // Pending / Approve all call it with no range. The port opened on 30 days,
  // so those screens listed three weeks of transactions the source hides.
  it("looks back seven days by default", async () => {
    renderHook(() => useCcTransactions(), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(requests[0].url).toContain(`dateFrom=${localIsoDateOffset(-7)}`);
  });

  it("honours a caller's own window over the default", async () => {
    renderHook(() => useCcTransactions({ dateFrom: "2026-01-01", dateTo: "2026-02-01" }), {
      wrapper,
    });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(requests[0].url).toContain("dateFrom=2026-01-01");
    expect(requests[0].url).toContain("dateTo=2026-02-01");
  });

  it("sends all three parameters the backend requires", async () => {
    renderHook(() => useCcTransactions(), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    for (const p of ["dateFrom=", "dateTo=", "includeInactive="]) {
      expect(requests[0].url).toContain(p);
    }
  });
});

// transactionSummary.ts:54 / submittedExpensesByCategory.ts:50 /
// cardHolderCompliance.ts:52 all spread each parameter only when truthy, so a
// false flag or an absent date is left off the query string entirely.
describe("what the dashboard asks for", () => {
  it("omits ownedCardsOnly rather than sending false", async () => {
    renderHook(() => useCcTransactionSummary(undefined, false), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(requests[0].url).not.toContain("ownedCardsOnly");
  });

  it("sends it when the view is narrowed to own cards", async () => {
    renderHook(() => useCcTransactionSummary(undefined, true), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(requests[0].url).toContain("ownedCardsOnly=true");
  });

  it("leaves dateFrom off for the all-time period", async () => {
    renderHook(() => useCcTransactionSummary(undefined, false), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(requests[0].url).not.toContain("dateFrom");
  });

  it("bounds the category breakdown at both ends", async () => {
    renderHook(
      () => useCcSubmittedByCategory({ dateFrom: "2026-03-01", dateTo: "2026-08-31" }, false),
      { wrapper },
    );
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(requests[0].url).toContain("dateFrom=2026-03-01");
    expect(requests[0].url).toContain("dateTo=2026-08-31");
  });

  // index.tsx:80-83 dispatches the compliance fetch only inside the admin
  // guard, so a card holder's browser never issues the request at all.
  it("does not call compliance when it is not shown", async () => {
    renderHook(() => useCcCardHolderCompliance(undefined, false, false), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(requests).toHaveLength(0);
  });

  it("calls it once an approver is on the company view", async () => {
    renderHook(() => useCcCardHolderCompliance(undefined, false, true), { wrapper });
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
    expect(requests[0].url).toContain("card-holder-compliance-summary");
  });
});

describe("the autofill rule data", () => {
  it("asks for the caller's tagging rules, and returns them", async () => {
    responses.rules = [{ id: 7, supplier: "Uber" }, { id: 8, supplier: "AWS" }];
    const { result } = renderHook(() => useCcTaggingRules(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(responses.rules));
    expect(requests).toEqual([{ method: "GET", url: "https://cc.test/tagging-rules" }]);
  });

  it("asks for one rule by its ID, and returns it", async () => {
    responses.rule = { id: 7, supplier: "Uber" };
    const { result } = renderHook(() => useCcTaggingRule(7), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(responses.rule));
    expect(requests).toEqual([{ method: "GET", url: "https://cc.test/tagging-rules/7" }]);
  });

  // The app turns automatic refetching off; rules the bill processor adds would otherwise wait for a reload.
  describe("with the app's refetch settings", () => {
    const appWrapper = () => {
      const client = new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, refetchOnMount: false },
        },
      });
      return ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    };
    const ruleGets = () => requests.filter((r) => r.url.endsWith("/tagging-rules")).length;
    const RULES_STALE_MS = 30 * 1000;

    afterEach(() => {
      vi.useRealTimers();
      focusManager.setFocused(undefined);
    });

    it("asks for the rules again on returning to the tab, once they're stale", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      renderHook(() => useCcTaggingRules(), { wrapper: appWrapper() });
      await waitFor(() => expect(ruleGets()).toBe(1));

      vi.setSystemTime(Date.now() + RULES_STALE_MS + 1);
      act(() => focusManager.setFocused(false));
      act(() => focusManager.setFocused(true));
      await waitFor(() => expect(ruleGets()).toBe(2));
    });

    it("asks for the rules again when the page opens, once they're stale", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const wrapper = appWrapper();
      renderHook(() => useCcTaggingRules(), { wrapper });
      await waitFor(() => expect(ruleGets()).toBe(1));

      vi.setSystemTime(Date.now() + RULES_STALE_MS + 1);
      renderHook(() => useCcTaggingRules(), { wrapper });
      await waitFor(() => expect(ruleGets()).toBe(2));
    });
  });

  it("does not ask for rules while disabled", async () => {
    renderHook(() => useCcTaggingRules(false), { wrapper });
    renderHook(() => useCcTaggingRule(7, false), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(requests).toHaveLength(0);
  });

  // /credit-cards returns every card a lead or Finance user can see, but a rule
  // can only be added for the caller's own.
  it("keeps only the caller's own cards for rules", async () => {
    responses.userInfo = { workEmail: "jane@wso2.com" };
    const own = { ...active, employeeEmail: "jane@wso2.com" };
    const ownClosed = { ...closed, employeeEmail: "jane@wso2.com" };
    const others = { id: 3, ccNumber: "3333", label: null, status: "Active", employeeEmail: "ravi@wso2.com" };
    responses.cards = [own, others, ownClosed];

    const { result } = renderHook(() => useCcOwnCards(), { wrapper });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.cards).toEqual([own, ownClosed]);
  });

  it("matches the caller's email whatever its case", async () => {
    responses.userInfo = { workEmail: "Jane@WSO2.com" };
    const own = { ...active, employeeEmail: "jane@wso2.com" };
    responses.cards = [own];

    const { result } = renderHook(() => useCcOwnCards(), { wrapper });

    await waitFor(() => expect(result.current.cards).toEqual([own]));
  });

  it("reports a failed card request rather than an empty list", async () => {
    responses.userInfo = { workEmail: "jane@wso2.com" };
    responses.cardsFail = true;

    const { result } = renderHook(() => useCcOwnCards(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toEqual(new MockHttpError(403));
    expect(result.current.cards).toEqual([]);
  });

  it("reports a request in flight, so a retry can show it's running", async () => {
    responses.userInfo = { workEmail: "jane@wso2.com" };
    responses.cards = [];

    const { result } = renderHook(() => useCcOwnCards(), { wrapper });

    expect(result.current.isFetching).toBe(true);
    await waitFor(() => expect(result.current.isFetching).toBe(false));
  });

  it("asks again for what failed on retry", async () => {
    responses.userInfo = { workEmail: "jane@wso2.com" };
    responses.cardsFail = true;
    const { result } = renderHook(() => useCcOwnCards(), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    const own = { ...active, employeeEmail: "jane@wso2.com" };
    responses.cards = [own];
    responses.cardsFail = false;

    result.current.retry();

    await waitFor(() => expect(result.current.cards).toEqual([own]));
    expect(result.current.isError).toBe(false);
  });
});

describe("the autofill rule changes", () => {
  const input = {
    ccNumber: "123456",
    supplier: "Uber",
    account: null,
    amountMin: null,
    amountMax: 50,
    expenseCategoryLabel: null,
    expenseTypeLabel: null,
    comment: null,
    subRegion: null,
    productUnit: null,
    businessUnit: null,
    active: true,
  };
  const saved = { ...input, id: 7, creditCardId: 10, employeeEmail: "jane@wso2.com", source: "manual" };

  // The keys the queries in useCc.ts use, for user `sub-1`.
  const cached = {
    rules: ["cc-tagging-rules", "sub-1"],
    rule: ["cc-tagging-rule", "sub-1", 7],
    userInfo: ["cc-user-info", "sub-1"],
    transactions: ["cc-transactions", "sub-1", "2026-01-01", "2026-01-08", false],
    cards: ["cc-cards", "sub-1", true],
  };

  /** Renders a hook against a client holding every cached query, and reports which were invalidated. */
  function withClient<T>(hook: () => T) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    for (const key of Object.values(cached)) client.setQueryData(key, {});
    const { result } = renderHook(hook, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    const invalidated = () =>
      Object.entries(cached)
        .filter(([, key]) => client.getQueryState(key)?.isInvalidated)
        .map(([name]) => name);
    return { result, invalidated, client };
  }

  beforeEach(() => {
    responses.rule = saved;
  });

  it("adds a rule with the body given, and resolves to the rule", async () => {
    const { result } = withClient(() => useCcCreateTaggingRule());
    const rule = await act(() => result.current.mutateAsync(input));
    expect(requests).toEqual([{ method: "POST", url: "https://cc.test/tagging-rules", body: input }]);
    expect(rule).toEqual(saved);
  });

  it("changes a rule with exactly the patch given, nulls included, and resolves to the rule", async () => {
    const { result } = withClient(() => useCcUpdateTaggingRule());
    const rule = await act(() => result.current.mutateAsync({ id: 7, patch: { active: false, comment: null } }));
    expect(requests).toEqual([
      { method: "PATCH", url: "https://cc.test/tagging-rules/7", body: { active: false, comment: null } },
    ]);
    expect(rule).toEqual(saved);
  });

  it("deletes a rule by its ID", async () => {
    const { result } = withClient(() => useCcDeleteTaggingRule());
    await act(() => result.current.mutateAsync(7));
    expect(requests).toEqual([{ method: "DELETE", url: "https://cc.test/tagging-rules/7" }]);
  });

  it("refreshes only the rules, the single rule and /user-info after adding a rule", async () => {
    const { result, invalidated } = withClient(() => useCcCreateTaggingRule());
    await act(() => result.current.mutateAsync(input));
    expect(invalidated()).toEqual(["rules", "rule", "userInfo"]);
  });

  it("refreshes only the rules, the single rule and /user-info after changing a rule", async () => {
    const { result, invalidated } = withClient(() => useCcUpdateTaggingRule());
    await act(() => result.current.mutateAsync({ id: 7, patch: { comment: null } }));
    expect(invalidated()).toEqual(["rules", "rule", "userInfo"]);
  });

  // A deleted rule's transactions lose their link to it.
  it("also refreshes transactions after deleting a rule", async () => {
    const { result, invalidated } = withClient(() => useCcDeleteTaggingRule());
    await act(() => result.current.mutateAsync(7));
    expect(invalidated()).toEqual(["rules", "rule", "userInfo", "transactions"]);
  });

  const overlapBody = JSON.stringify({
    message: "A tagging rule with the same card, supplier and account has an overlapping amount range.",
  });

  it("useCcImportTaggingRules sends creates and updates in order and skips skips", async () => {
    const { result } = withClient(() => useCcImportTaggingRules());
    const outcome = await act(() =>
      result.current.mutateAsync({
        steps: [
          { rowNumber: 2, kind: "update", id: 7, patch: { comment: "Taxi" } },
          { rowNumber: 3, kind: "skip", id: 8 },
          { rowNumber: 4, kind: "create", input: input },
          { rowNumber: 5, kind: "update", id: 9, patch: { active: false } },
        ],
      }),
    );
    expect(requests).toEqual([
      { method: "PATCH", url: "https://cc.test/tagging-rules/7", body: { comment: "Taxi" } },
      { method: "POST", url: "https://cc.test/tagging-rules", body: input },
      { method: "PATCH", url: "https://cc.test/tagging-rules/9", body: { active: false } },
    ]);
    expect(outcome).toEqual({ created: 1, updated: 2, skipped: 1, failed: [] });
  });

  it("useCcImportTaggingRules records a failed row with its message and sends the rest", async () => {
    responses.writeFailures = [undefined, new MockHttpError(409, overlapBody)];
    const { result } = withClient(() => useCcImportTaggingRules());
    const outcome = await act(() =>
      result.current.mutateAsync({
        steps: [
          { rowNumber: 2, kind: "create", input: input },
          { rowNumber: 3, kind: "create", input: { ...input, supplier: "Lyft" } },
          { rowNumber: 4, kind: "update", id: 7, patch: { comment: "Taxi" } },
        ],
      }),
    );
    expect(requests).toHaveLength(3);
    expect(requests[2]).toEqual({ method: "PATCH", url: "https://cc.test/tagging-rules/7", body: { comment: "Taxi" } });
    expect(outcome).toEqual({
      created: 1,
      updated: 1,
      skipped: 0,
      failed: [
        { rowNumber: 3, message: "A rule with the same card, supplier and account has an overlapping amount range." },
      ],
    });
  });

  it("useCcImportTaggingRules refreshes the rules once, after the last request", async () => {
    responses.writeFailures = [new MockHttpError(409, overlapBody)];
    const { result, client } = withClient(() => useCcImportTaggingRules());
    const requestsAtRefresh: number[] = [];
    vi.spyOn(client, "invalidateQueries").mockImplementation(async (filters) => {
      if (filters?.queryKey?.[0] === "cc-tagging-rules") requestsAtRefresh.push(requests.length);
    });
    await act(() =>
      result.current.mutateAsync({
        steps: [
          { rowNumber: 2, kind: "create", input: input },
          { rowNumber: 3, kind: "update", id: 7, patch: { comment: "Taxi" } },
        ],
      }),
    );
    expect(requestsAtRefresh).toEqual([2]);
  });

  // The dialog leaves its importing phase from this callback, so a slow refresh must not hold it back.
  it("useCcImportTaggingRules delivers the result while the rules refresh is still pending", async () => {
    const { result, client } = withClient(() => useCcImportTaggingRules());
    const refresh = vi.spyOn(client, "invalidateQueries").mockReturnValue(new Promise<void>(() => {}));
    const onSuccess = vi.fn();
    act(() => result.current.mutate({ steps: [{ rowNumber: 2, kind: "create", input: input }] }, { onSuccess }));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(onSuccess.mock.calls[0][0]).toEqual({ created: 1, updated: 0, skipped: 0, failed: [] });
    expect(refresh).toHaveBeenCalledWith({ queryKey: ["cc-tagging-rules"] });
  });

  it("useCcImportTaggingRules sends no further row once stopped", async () => {
    const { result } = withClient(() => useCcImportTaggingRules());
    const stopper = new AbortController();
    const outcome = await act(() =>
      result.current.mutateAsync({
        steps: [
          { rowNumber: 2, kind: "create", input: input },
          { rowNumber: 3, kind: "create", input: { ...input, supplier: "Lyft" } },
          { rowNumber: 4, kind: "skip", id: 8 },
          { rowNumber: 5, kind: "update", id: 7, patch: { comment: "Taxi" } },
        ],
        onProgress: () => stopper.abort(),
        signal: stopper.signal,
      }),
    );
    expect(requests).toHaveLength(1);
    expect(outcome).toEqual({ created: 1, updated: 0, skipped: 1, failed: [], stopped: { unsent: 2 } });
  });

  it("useCcImportTaggingRules doesn't wait for a request with no answer once stopped", async () => {
    responses.writesAnswered = 1;
    const { result, client } = withClient(() => useCcImportTaggingRules());
    const refresh = vi.spyOn(client, "invalidateQueries").mockResolvedValue();
    const stopper = new AbortController();
    const importing = result.current.mutateAsync({
      steps: [
        { rowNumber: 2, kind: "create", input: input },
        { rowNumber: 3, kind: "create", input: { ...input, supplier: "Lyft" } },
        { rowNumber: 4, kind: "create", input: { ...input, supplier: "Bolt" } },
      ],
      signal: stopper.signal,
    });
    await waitFor(() => expect(requests).toHaveLength(2));
    stopper.abort();
    const outcome = await act(() => importing);
    expect(requests).toHaveLength(2);
    expect(outcome).toEqual({
      created: 1,
      updated: 0,
      skipped: 0,
      failed: [],
      stopped: { unsent: 1, pendingRow: 3 },
    });
    // The held write can still land, so the rules are refreshed again when it answers.
    const rulesRefreshes = () =>
      refresh.mock.calls.filter(([filters]) => filters?.queryKey?.[0] === "cc-tagging-rules");
    await waitFor(() => expect(rulesRefreshes()).toHaveLength(1));
    responses.answerHeldWrite();
    await waitFor(() => expect(rulesRefreshes()).toHaveLength(2));
  });

  it("useCcImportTaggingRules doesn't send a row whose token arrives after a stop", async () => {
    let giveToken: ((token: string) => void) | undefined;
    responses.token = () =>
      new Promise((resolve) => {
        giveToken = resolve;
      });
    const { result } = withClient(() => useCcImportTaggingRules());
    const stopper = new AbortController();
    const importing = result.current.mutateAsync({
      steps: [{ rowNumber: 2, kind: "create", input: input }],
      signal: stopper.signal,
    });
    await waitFor(() => expect(giveToken).toBeDefined());
    stopper.abort();
    const outcome = await act(() => importing);
    await act(async () => giveToken?.("token"));
    expect(requests).toHaveLength(0);
    expect(outcome).toEqual({ created: 0, updated: 0, skipped: 0, failed: [], stopped: { unsent: 1 } });
  });

  it("useCcImportTaggingRules reports progress excluding skips", async () => {
    responses.writeFailures = [undefined, new MockHttpError(409, overlapBody)];
    const { result } = withClient(() => useCcImportTaggingRules());
    const onProgress = vi.fn();
    await act(() =>
      result.current.mutateAsync({
        steps: [
          { rowNumber: 2, kind: "skip", id: 8 },
          { rowNumber: 3, kind: "create", input: input },
          { rowNumber: 4, kind: "create", input: { ...input, supplier: "Lyft" } },
          { rowNumber: 5, kind: "skip", id: 9 },
          { rowNumber: 6, kind: "update", id: 7, patch: { comment: "Taxi" } },
        ],
        onProgress,
      }),
    );
    expect(onProgress.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });
});

describe("the supplier mapping data", () => {
  it("asks for the supplier mappings, and returns them", async () => {
    responses.mappings = [{ id: 3, matchValue: "CONTOSO", supplierName: "Contoso", active: true }];
    const { result } = renderHook(() => useCcSupplierMappings(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(responses.mappings));
    expect(requests).toEqual([{ method: "GET", url: "https://cc.test/supplier-mappings" }]);
  });

  it("does not ask for them while disabled", async () => {
    renderHook(() => useCcSupplierMappings(false), { wrapper });
    await new Promise((r) => setTimeout(r, 20));
    expect(requests).toHaveLength(0);
  });
});

describe("the supplier mapping changes", () => {
  const input = { matchValue: "CONTOSO", supplierName: "Contoso" };
  const saved = { ...input, id: 3, active: true };

  // The keys the queries in useCc.ts use, for user `sub-1`.
  const cached = {
    mappings: ["cc-supplier-mappings", "sub-1"],
    transactions: ["cc-transactions", "sub-1", "2026-01-01", "2026-01-08", false],
    rules: ["cc-tagging-rules", "sub-1"],
  };

  /** Renders a hook against a client holding every cached query, and reports which were invalidated. */
  function withClient<T>(hook: () => T) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    for (const key of Object.values(cached)) client.setQueryData(key, {});
    const { result } = renderHook(hook, {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    const invalidated = () =>
      Object.entries(cached)
        .filter(([, key]) => client.getQueryState(key)?.isInvalidated)
        .map(([name]) => name);
    return { result, invalidated };
  }

  beforeEach(() => {
    responses.mapping = saved;
  });

  it("adds a mapping with the body given, and resolves to it", async () => {
    const { result } = withClient(() => useCcCreateSupplierMapping());
    const mapping = await act(() => result.current.mutateAsync(input));
    expect(requests).toEqual([{ method: "POST", url: "https://cc.test/supplier-mappings", body: input }]);
    expect(mapping).toEqual(saved);
  });

  it("configures a mapping with exactly the patch given, and resolves to it", async () => {
    const { result } = withClient(() => useCcUpdateSupplierMapping());
    const mapping = await act(() => result.current.mutateAsync({ id: 3, patch: { supplierName: "Contoso" } }));
    expect(requests).toEqual([
      { method: "PATCH", url: "https://cc.test/supplier-mappings/3", body: { supplierName: "Contoso" } },
    ]);
    expect(mapping).toEqual(saved);
  });

  it("enables or disables a mapping with exactly the patch given", async () => {
    const { result } = withClient(() => useCcUpdateSupplierMapping());
    await act(() => result.current.mutateAsync({ id: 3, patch: { active: false } }));
    expect(requests).toEqual([
      { method: "PATCH", url: "https://cc.test/supplier-mappings/3", body: { active: false } },
    ]);
  });

  it("deletes a mapping by its ID", async () => {
    const { result } = withClient(() => useCcDeleteSupplierMapping());
    await act(() => result.current.mutateAsync(3));
    expect(requests).toEqual([{ method: "DELETE", url: "https://cc.test/supplier-mappings/3" }]);
  });

  it("gives up on every supplier mapping request after 10 seconds", async () => {
    const { result } = withClient(() => ({
      mappings: useCcSupplierMappings(),
      create: useCcCreateSupplierMapping(),
      update: useCcUpdateSupplierMapping(),
      remove: useCcDeleteSupplierMapping(),
    }));
    await act(() => result.current.create.mutateAsync(input));
    await act(() => result.current.update.mutateAsync({ id: 3, patch: { active: false } }));
    await act(() => result.current.remove.mutateAsync(3));
    await waitFor(() => expect(timeouts.has("GET https://cc.test/supplier-mappings")).toBe(true));
    expect(Object.fromEntries(timeouts)).toEqual({
      "GET https://cc.test/supplier-mappings": 10_000,
      "POST https://cc.test/supplier-mappings": 10_000,
      "PATCH https://cc.test/supplier-mappings/3": 10_000,
      "DELETE https://cc.test/supplier-mappings/3": 10_000,
    });
  });

  // Adding or configuring a mapping renames the supplier on matching new transactions.
  it("refreshes the mappings and transactions after adding a mapping", async () => {
    const { result, invalidated } = withClient(() => useCcCreateSupplierMapping());
    await act(() => result.current.mutateAsync(input));
    expect(invalidated()).toEqual(["mappings", "transactions"]);
  });

  it("refreshes the mappings and transactions after changing a mapping", async () => {
    const { result, invalidated } = withClient(() => useCcUpdateSupplierMapping());
    await act(() => result.current.mutateAsync({ id: 3, patch: { active: true } }));
    expect(invalidated()).toEqual(["mappings", "transactions"]);
  });

  it("leaves the lists alone when told not to refresh, for a bulk save to refresh once at its end", async () => {
    const { result, invalidated } = withClient(() => ({
      create: useCcCreateSupplierMapping({ refresh: false }),
      update: useCcUpdateSupplierMapping({ refresh: false }),
      refresh: useCcRefreshSupplierMappings(),
    }));
    await act(() => result.current.create.mutateAsync(input));
    await act(() => result.current.update.mutateAsync({ id: 3, patch: { supplierName: "Contoso" } }));
    expect(invalidated()).toEqual([]);
    await act(() => result.current.refresh());
    expect(invalidated()).toEqual(["mappings", "transactions"]);
  });

  it("refreshes the mappings after a delete fails, since it may have happened", async () => {
    responses.writeFailures = [new Error("The server did not answer within 10 seconds. Try again.")];
    const { result, invalidated } = withClient(() => useCcDeleteSupplierMapping());
    await act(() => result.current.mutateAsync(3).catch(() => undefined));
    expect(invalidated()).toEqual(["mappings"]);
  });

  it("sends supplier mapping requests while offline instead of pausing them", async () => {
    onlineManager.setOnline(false);
    try {
      const { result } = withClient(() => ({
        mappings: useCcSupplierMappings(),
        create: useCcCreateSupplierMapping(),
        update: useCcUpdateSupplierMapping(),
        remove: useCcDeleteSupplierMapping(),
      }));
      await act(() => result.current.create.mutateAsync(input));
      await act(() => result.current.update.mutateAsync({ id: 3, patch: { active: false } }));
      await act(() => result.current.remove.mutateAsync(3));
      await waitFor(() => expect(result.current.mappings.isSuccess).toBe(true));
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it("refreshes only the mappings after deleting a mapping", async () => {
    const { result, invalidated } = withClient(() => useCcDeleteSupplierMapping());
    await act(() => result.current.mutateAsync(3));
    expect(invalidated()).toEqual(["mappings"]);
  });

  // Saving a statement adds an unconfigured mapping for each new supplier.
  it("refreshes the mappings after a statement is saved", async () => {
    const { result, invalidated } = withClient(() => useCcUploadTransactions());
    const group = { newItems: [], duplicateItems: [], invalidItems: [] };
    await act(() => result.current.mutateAsync({ bankCode: "amex", fileName: "statement.csv", group }));
    expect(invalidated()).toEqual(["mappings", "transactions"]);
  });

  // The Admin tabs keep the mappings query active, so the refresh refetches it.
  it("answers a saved statement without waiting for the mappings to load again", async () => {
    const { result } = withClient(() => ({ mappings: useCcSupplierMappings(), upload: useCcUploadTransactions() }));
    responses.holdMappings = true;
    const group = { newItems: [], duplicateItems: [], invalidItems: [] };
    await act(() => result.current.upload.mutateAsync({ bankCode: "amex", fileName: "statement.csv", group }));
    expect(requests.filter((r) => r.url.endsWith("/supplier-mappings"))).not.toEqual([]);
  });
});
