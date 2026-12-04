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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { HttpError } from "@api/http";
import type { AskEvent } from "./askTypes";
import IsacAskPage from "./AskPage";

vi.mock("../components/IsacShell", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock("@hooks/useAsgardeoUser", () => ({ useAsgardeoUser: () => ({ ready: true, givenName: "ada", initials: "A" }) }));

const m = vi.hoisted(() => ({
  stream: vi.fn(),
  openThread: vi.fn(),
  deleteThread: vi.fn(),
  rate: vi.fn(),
  resolve: vi.fn(),
  upload: vi.fn(),
  discover: vi.fn(),
  saveContacts: vi.fn(),
  startLeads: vi.fn(),
  saveList: vi.fn(),
  revealed: null as null | ((r: unknown) => void),
  revealProps: null as null | Record<string, unknown>,
  threads: { sessions: [] as unknown[], retention_days: 30 },
}));
const mutation = (mutate: unknown) => ({ mutate, isPending: false, isError: false, error: null });
vi.mock("../api/useIsac", () => ({
  useIsacAskApi: () => m,
  useIsacAskThreads: () => ({ data: m.threads, isError: false, refetch: vi.fn() }),
  useRefreshIsacAskThreads: () => () => {},
  useStartIsacBulkEnrich: () => mutation(m.startLeads),
  useIsacBulkRun: () => ({ data: undefined, error: null, isFetching: false, refetch: vi.fn() }),
}));
vi.mock("../companies/useCompanyActions", () => ({
  MAX_COMPANY_BULK: 200,
  useStartCompanyBulkEnrich: () => mutation(vi.fn()),
  useCompanyBulkRun: () => ({ data: undefined, error: null, isFetching: false, refetch: vi.fn() }),
}));
vi.mock("../search/useSearch", () => ({ useSaveApolloList: () => m.saveList }));
vi.mock("../companies/RevealContactsDialog", () => ({
  default: (props: { onRevealed: (r: unknown) => void }) => {
    m.revealProps = props;
    m.revealed = props.onRevealed;
    return <div role="dialog" aria-label="Reveal" />;
  },
}));

const csv = (name: string, body: string) => new File([body], name, { type: "text/csv" });
async function attach(file: File, mode?: string) {
  await userEvent.upload(screen.getByLabelText("Attach a CSV"), file);
  if (mode) await userEvent.click(screen.getByRole("button", { name: mode }));
}

function renderPage() {
  return render(
    <MemoryRouter>
      <IsacAskPage />
    </MemoryRouter>,
  );
}

const replyWith = (events: AskEvent[]) =>
  m.stream.mockImplementationOnce(async (_body: unknown, onEvent: (e: AskEvent) => void) => events.forEach(onEvent));

async function ask(text: string) {
  await userEvent.type(screen.getByRole("textbox", { name: "Ask ISAC" }), text);
  await userEvent.keyboard("{Enter}");
}

beforeEach(() => {
  vi.clearAllMocks();
  m.revealed = null;
  m.revealProps = null;
  m.threads = { sessions: [], retention_days: 30 };
});

describe("ISAC Ask AI", () => {
  it("greets you and offers example questions", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: /Ada/ })).toBeInTheDocument();
    expect(screen.getByText("Net-new banks with decision-stage intent")).toBeInTheDocument();
  });

  it("streams an answer with its steps and results, then lets you rate it", async () => {
    replyWith([
      { type: "session", session_id: 5 },
      { type: "tool", name: "search_accounts", input: { region: "APAC" } },
      { type: "tool_result", name: "search_accounts", total: 1, ms: 800 },
      { type: "rows", tool: "search_accounts", kind: "accounts", total: 1, items: [{ id: 3, name: "Acme", source: "isac" }] },
      { type: "token", text: "One hot account in APAC." },
      { type: "done", trace: { id: "t1" } },
    ]);
    renderPage();
    await ask("Hot accounts in APAC");

    expect(await screen.findByText("One hot account in APAC.")).toBeInTheDocument();
    expect(screen.getByText("Searched accounts")).toBeInTheDocument();
    expect(screen.getByText("— 1 result · 0.8s")).toBeInTheDocument();
    expect(screen.getByText("Acme")).toBeInTheDocument();
    expect(m.stream).toHaveBeenCalledWith({ prompt: "Hot accounts in APAC", session_id: null }, expect.any(Function));

    await userEvent.click(screen.getByRole("button", { name: "Good answer" }));
    expect(m.rate).toHaveBeenCalledWith(5, "t1", 1);
  });

  it("continues the same conversation on the next question", async () => {
    replyWith([{ type: "done", session_id: 9, text: "First.", trace: { id: "a" } }]);
    replyWith([{ type: "done", text: "Second.", trace: { id: "b" } }]);
    renderPage();
    await ask("one");
    await screen.findByText("First.");
    await ask("two");
    await screen.findByText("Second.");
    expect(m.stream).toHaveBeenLastCalledWith({ prompt: "two", session_id: 9 }, expect.any(Function));
  });

  it("says ISAC isn't reachable on a gateway error, and retries the same question", async () => {
    m.stream.mockRejectedValueOnce(new HttpError("/ask", 503, "<html>"));
    replyWith([{ type: "done", text: "Back again." }]);
    renderPage();
    await ask("Hot accounts");
    expect(await screen.findByText("ISAC isn't reachable right now (503). Try again in a moment.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Back again.")).toBeInTheDocument();
    expect(screen.getAllByText("Hot accounts")).toHaveLength(1);
  });

  it("offers Retry when the connection drops mid-answer, keeping the text so far", async () => {
    m.stream.mockImplementationOnce(async (_body: unknown, onEvent: (e: AskEvent) => void) => {
      onEvent({ type: "token", text: "Three accounts so" });
      throw new Error("The connection to ISAC dropped before the answer finished.");
    });
    renderPage();
    await ask("Hot accounts");
    expect(await screen.findByText("The connection to ISAC dropped before the answer finished.")).toBeInTheDocument();
    expect(screen.getByText("Three accounts so")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Good answer" })).not.toBeInTheDocument();
  });

  it("sends the option you pick on a question card", async () => {
    replyWith([
      { type: "token", text: "Which region?" },
      { type: "question", question: "Which region?", options: [{ label: "APAC", prompt: "Use APAC" }] },
      { type: "done" },
    ]);
    replyWith([{ type: "done", text: "APAC it is." }]);
    renderPage();
    await ask("Hot accounts");
    await userEvent.click(await screen.findByRole("button", { name: /APAC/ }));
    await waitFor(() => expect(m.stream).toHaveBeenLastCalledWith(expect.objectContaining({ prompt: "Use APAC" }), expect.any(Function)));
  });

  it("shows only the conversation opened last, even if an earlier one loads later", async () => {
    m.threads = {
      sessions: [
        { id: 1, title: "Slow one", turns: 1, updated_at: null },
        { id: 2, title: "Fast one", turns: 1, updated_at: null },
      ],
      retention_days: 30,
    };
    let finishSlow: (v: unknown) => void = () => {};
    m.openThread
      .mockImplementationOnce(() => new Promise((resolve) => (finishSlow = resolve)))
      .mockResolvedValueOnce({ id: 2, turns: [{ id: "b", prompt: "Fast one", answer: "Fast answer.", rating: null, steps: [] }] });
    renderPage();
    await userEvent.click(screen.getAllByText("Slow one")[0]);
    await userEvent.click(screen.getAllByText("Fast one")[0]);
    expect(await screen.findByText("Fast answer.")).toBeInTheDocument();

    finishSlow({ id: 1, turns: [{ id: "a", prompt: "Slow one", answer: "Slow answer.", rating: null, steps: [] }] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("Slow answer.")).not.toBeInTheDocument();
    expect(screen.getByText("Fast answer.")).toBeInTheDocument();
  });

  it("keeps a new chat empty when an earlier conversation finishes loading", async () => {
    m.threads = { sessions: [{ id: 1, title: "Slow one", turns: 1, updated_at: null }], retention_days: 30 };
    let finishSlow: (v: unknown) => void = () => {};
    m.openThread.mockImplementationOnce(() => new Promise((resolve) => (finishSlow = resolve)));
    renderPage();
    await userEvent.click(screen.getAllByText("Slow one")[0]);
    await userEvent.click(screen.getAllByRole("button", { name: "New chat" })[0]);
    finishSlow({ id: 1, turns: [{ id: "a", prompt: "Slow one", answer: "Slow answer.", rating: null, steps: [] }] });
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByText("Slow answer.")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Ask ISAC" })).toBeInTheDocument();
  });

  it("keeps the open conversation and says so when deleting it fails", async () => {
    m.threads = { sessions: [{ id: 4, title: "Banks in Europe", turns: 1, updated_at: null }], retention_days: 30 };
    m.openThread.mockResolvedValueOnce({
      id: 4,
      turns: [{ id: "t", prompt: "Banks in Europe", answer: "Twelve banks.", rating: null, steps: [] }],
    });
    m.deleteThread.mockRejectedValueOnce(new HttpError("/ask/sessions/4", 500, JSON.stringify({ detail: "Database unavailable" })));
    renderPage();
    await userEvent.click(screen.getAllByText("Banks in Europe")[0]);
    await screen.findByText("Twelve banks.");
    await userEvent.click(screen.getAllByRole("button", { name: "Delete Banks in Europe" })[0]);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Couldn't delete the conversation. Database unavailable")).toBeInTheDocument();
    expect(screen.getByText("Twelve banks.")).toBeInTheDocument();
  });

  it("reopens a saved conversation and asks before deleting one", async () => {
    m.threads = { sessions: [{ id: 4, title: "Banks in Europe", turns: 1, updated_at: null }], retention_days: 30 };
    m.openThread.mockResolvedValueOnce({
      id: 4,
      turns: [{ id: "t", prompt: "Banks in Europe", answer: "Twelve banks.", rating: null, steps: [] }],
    });
    renderPage();
    await userEvent.click(screen.getAllByText("Banks in Europe")[0]);
    expect(await screen.findByText("Twelve banks.")).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole("button", { name: "Delete Banks in Europe" })[0]);
    expect(m.deleteThread).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(m.deleteThread).toHaveBeenCalledWith(4);
  });

  it("asks before enriching an uploaded list, with the cost, then shows what was filled", async () => {
    m.upload.mockResolvedValue({
      kind: "enriched_people",
      total: 1,
      items: [{ email: "a@x.com", job_title: "CTO", country: "Spain", _filled: { job_title: "apollo" } }],
      columns: [
        { key: "email", label: "Email" },
        { key: "job_title", label: "Title" },
      ],
      summary: { enriched: 1, no_match: 0, skipped: 0, values_added: 1, fields_added: ["job_title"], by_provider: { apollo: 1 } },
    });
    renderPage();
    await attach(csv("leads.csv", "email\na@x.com\nb@x.com\nc@x.com\n"));
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Enrich 3 rows from leads.csv?")).toBeInTheDocument();
    expect(within(dialog).getByText(/up to about 6 credits/)).toBeInTheDocument();
    expect(m.upload).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Enrich" }));
    expect(m.upload).toHaveBeenCalledWith("enrich", expect.any(File));
    await userEvent.hover(await screen.findByText("CTO"));
    expect(screen.getByText(/Highlighted cells are the ones enrichment filled/)).toBeInTheDocument();
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Filled by Apollo");

    // A row opens to every field, not only the table's columns, naming who filled each.
    await userEvent.click(screen.getByText("CTO"));
    const details = screen.getByRole("region", { name: "a@x.com details" });
    expect(within(details).getByText("Spain")).toBeInTheDocument();
    expect(within(details).getByText("Apollo")).toBeInTheDocument();
    expect(within(details).queryByText(/_filled/)).not.toBeInTheDocument();
    await userEvent.click(within(details).getByRole("button", { name: "Close details" }));
    expect(screen.queryByRole("region", { name: "a@x.com details" })).not.toBeInTheDocument();
  });

  it("finds who ISAC holds at an account list straight away, then searches for more only when asked", async () => {
    m.upload.mockResolvedValue({
      kind: "contacts",
      total: 2,
      items: [
        { first_name: "Kim", source: "isac" },
        { first_name: "Lee", source: "isac" },
      ],
      accounts: [
        { name: "Acme", domain: "acme.com", people: 2 },
        { name: "Globex", domain: "globex.com", people: 0 },
      ],
    });
    m.discover.mockResolvedValue({ items: [{ first_name: "Ana", account_name: "Globex", isac_company_id: 9, provider: "apollo", has_email: true }], accounts: [] });
    renderPage();
    await attach(csv("accounts.csv", "company_name,domain\nAcme,acme.com\nGlobex,globex.com\n"), "Find contacts at these accounts");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(m.upload).toHaveBeenCalledWith("contacts", expect.any(File));
    await userEvent.click(await screen.findByRole("button", { name: /Show the 2 we already hold/ }));
    expect(screen.getByText("Kim")).toBeInTheDocument();
    expect(m.discover).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /Find new people at the 1 with no one/ }));
    expect(m.discover).toHaveBeenCalledWith([{ name: "Globex", domain: "globex.com" }]);
    expect(await screen.findByRole("table", { name: "New people" })).toHaveTextContent("Ana");
  });

  it("saves the picked people, then shows the reveal cost before spending anything", async () => {
    m.upload.mockResolvedValue({ kind: "contacts", total: 0, items: [], accounts: [{ name: "Globex", people: 0 }] });
    m.discover.mockResolvedValue({ items: [{ first_name: "Ana", account_name: "Globex", isac_company_id: 9, provider: "apollo", has_email: true, total_available: 4 }] });
    m.saveContacts.mockResolvedValue({ saved: [{ id: 77 }] });
    renderPage();
    await attach(csv("a.csv", "company_name\nGlobex\n"), "Find contacts at these accounts");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));
    await userEvent.click(await screen.findByRole("button", { name: /Yes, find people/ }));
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select Ana" }));
    await userEvent.click(screen.getByRole("button", { name: "Reveal 1: see the cost first" }));
    expect(m.saveContacts).toHaveBeenCalledWith(9, [expect.objectContaining({ first_name: "Ana", source: "apollo" })], 4);
    expect(await screen.findByRole("dialog", { name: "Reveal" })).toBeInTheDocument();
    expect(m.revealProps).toMatchObject({ companyId: [9], contactIds: [77] });
    act(() => m.revealed?.({ results: [{ contact_id: 77, status: "revealed" }], revealed: 1, total_credits_used: 2 }));
    expect(screen.getByText(/Revealed 1 of 1, using 2 credits/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Globex, Contacts tab" })).toHaveAttribute("href", "/marketing-ops/isac/companies/9/contacts");
  });

  it("runs a proposed enrichment only once it is confirmed", async () => {
    replyWith([
      { type: "action", action: "enrich_leads", target: "leads", ids: [4, 5], count: 2, labels: ["Kim", "Lee"] },
      { type: "token", text: "I can enrich these two." },
      { type: "done", trace: { id: "t1" } },
    ]);
    renderPage();
    await ask("Enrich Kim and Lee");
    const button = await screen.findByRole("button", { name: "Enrich 2 leads" });
    expect(screen.getByText("Kim, Lee")).toBeInTheDocument();
    expect(m.startLeads).not.toHaveBeenCalled();
    await userEvent.click(button);
    expect(m.startLeads).toHaveBeenCalledWith([4, 5], expect.anything());
  });

  it("saves a proposed Apollo list from its own filters once confirmed", async () => {
    m.resolve.mockResolvedValue({ total: 2, items: [{ name: "Acme", domain: "acme.com" }, { name: " " }] });
    m.saveList.mockResolvedValue({ created: 1, failed: 0, error: null });
    replyWith([
      { type: "action", action: "save_apollo_list", name: "APAC banks", total: 2, will_save: 2, filters: { region: "APAC" } },
      { type: "done", trace: { id: "t1" } },
    ]);
    renderPage();
    await ask("Save them to Apollo");
    await userEvent.click(await screen.findByRole("button", { name: "Save to Apollo" }));
    expect(m.resolve).toHaveBeenCalledWith("search_accounts", { region: "APAC" }, 2);
    expect(m.saveList).toHaveBeenCalledWith("APAC banks", [{ name: "Acme", domain: "acme.com" }], expect.any(Function));
    expect(await screen.findByText('Saved 1 companies to "APAC banks" in Apollo.')).toBeInTheDocument();
  });
});
