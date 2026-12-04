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
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RewardsClaim } from "../api/rewardsTypes";
import { claim } from "../testing/fixtures";

const http = vi.hoisted(() => ({ authedGet: vi.fn(), authedPost: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sam" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
  authedPost: http.authedPost,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import ClaimDrawer from "./ClaimDrawer";
import WithdrawDialog from "./WithdrawDialog";

/** A moment at noon on the viewer's own calendar date, so a test reads the same in every timezone. */
const noon = (year: number, month: number, day: number): string => new Date(year, month - 1, day, 12).toISOString();
/** A moment at a clock time on the viewer's own calendar date. */
const at = (year: number, month: number, day: number, hour: number, minute: number): string =>
  new Date(year, month - 1, day, hour, minute).toISOString();

const ACTIVITY = "External certification passed (job-related)";

const waiting = claim({
  claimNo: "RW-0012",
  dateCompleted: "2027-03-02",
  createdAt: noon(2027, 3, 3),
  updatedAt: noon(2027, 3, 3),
  note: "Passed the exam on the first attempt.",
  history: [{ type: "SUBMITTED", at: at(2027, 3, 3, 9, 5), by: "you" }],
});
const approved = claim({
  ...waiting,
  status: "APPROVED",
  decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: noon(2027, 3, 6) },
  history: [
    { type: "SUBMITTED", at: at(2027, 3, 3, 9, 5), by: "you" },
    { type: "APPROVED", at: at(2027, 3, 6, 11, 20), by: "Nimal Perera" },
  ],
});
const rejected = claim({
  ...waiting,
  claimNo: "RW-0007",
  status: "REJECTED",
  decision: {
    outcome: "REJECTED",
    reason: "Certificate is not job-related",
    byName: "Nimal Perera",
    at: noon(2027, 2, 6),
  },
  history: [
    { type: "SUBMITTED", at: at(2027, 1, 29, 10, 12), by: "you" },
    { type: "REJECTED", at: at(2027, 2, 6, 16, 40), by: "Nimal Perera" },
  ],
});
const withdrawn = claim({
  ...waiting,
  status: "WITHDRAWN",
  updatedAt: noon(2027, 3, 9),
  history: [
    { type: "SUBMITTED", at: at(2027, 3, 3, 9, 5), by: "you" },
    { type: "WITHDRAWN", at: at(2027, 3, 9, 12, 0), by: "you" },
  ],
});

/** What the backend answers, which a test changes before the drawer asks. */
const server = { claim: waiting as RewardsClaim, fail: undefined as Error | undefined };

const gets = () => http.authedGet.mock.calls.map(([url]) => String(url));
const posts = () => http.authedPost.mock.calls.map(([url]) => String(url));

/** Holds the answer to the next withdrawal until the returned function is called. */
function holdNextWithdrawal(answer: () => RewardsClaim = () => withdrawn): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  http.authedPost.mockImplementationOnce(async () => {
    await gate;
    server.claim = answer();
    return server.claim;
  });
  return release;
}

const conflict = (claimNo = "RW-0012") =>
  new HttpError(
    rewardsServiceUrls.claimWithdrawal(claimNo),
    409,
    JSON.stringify({ message: "The claim is no longer waiting.", errorCode: "state_conflict" }),
  );

function newClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
}

function renderDrawer(claimNo = "RW-0012") {
  const onClose = vi.fn();
  const client = newClient();
  const view = render(
    <QueryClientProvider client={client}>
      <ClaimDrawer claimNo={claimNo} onClose={onClose} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onClose, client, ...view };
}

/** The drawer once the claim is in. */
const drawer = () => screen.findByRole("dialog", { name: ACTIVITY });
const standing = () => screen.getByRole("status", { name: "Where it stands" });
const withdrawButton = () => screen.queryByRole("button", { name: "Withdraw claim" });
const dialogNamed = (name: string) => screen.queryByRole("dialog", { name });

/** What the details list gives for a label such as "Date completed". */
const detail = (label: string): string => {
  const term = within(screen.getByRole("dialog")).getByText(label, { selector: "dt" });
  return term.nextElementSibling?.textContent ?? "";
};

beforeEach(() => {
  server.claim = waiting;
  server.fail = undefined;
  http.authedGet.mockReset().mockImplementation(async (url: string) => {
    if (server.fail) throw server.fail;
    if (url !== rewardsServiceUrls.claim(server.claim.claimNo)) throw new Error(`Unexpected GET ${url}`);
    return server.claim;
  });
  http.authedPost.mockReset().mockImplementation(async (url: string) => {
    if (url !== rewardsServiceUrls.claimWithdrawal(server.claim.claimNo)) throw new Error(`Unexpected POST ${url}`);
    server.claim = withdrawn;
    return server.claim;
  });
});

afterEach(() => {
  cleanup();
});

describe("ClaimDrawer", () => {
  describe("the drawer", () => {
    it("is a dialog named by the activity, with the claim number, the state and the path", async () => {
      renderDrawer();
      const dialog = await drawer();
      expect(within(dialog).getByText("RW-0012")).toBeInTheDocument();
      expect(within(dialog).getByText("Waiting")).toBeInTheDocument();
      expect(within(dialog).getByRole("heading", { level: 2, name: ACTIVITY })).toBeInTheDocument();
      expect(within(dialog).getByText("Learning › Certifications")).toBeInTheDocument();
    });

    it("asks GET /claims/{claimNo} for the claim it is opened on", async () => {
      renderDrawer();
      await drawer();
      expect(gets()).toEqual([rewardsServiceUrls.claim("RW-0012")]);
    });

    it("holds the drawer with a loading state until the claim arrives", async () => {
      renderDrawer();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByLabelText("Loading the claim")).toBeInTheDocument();
      await drawer();
      expect(screen.queryByLabelText("Loading the claim")).not.toBeInTheDocument();
    });

    it("moves focus into the dialog when it opens", async () => {
      renderDrawer();
      const dialog = await drawer();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    });

    it("closes with its Close button", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes with Escape", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await user.keyboard("{Escape}");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("names the browser tab after the claim while it is open, and gives the tab back", async () => {
      const { unmount } = renderDrawer();
      await drawer();
      expect(document.title).toBe("RW-0012 · Rewards · One App");
      unmount();
      expect(document.title).toBe("One App");
    });

    it("shows no email address anywhere", async () => {
      renderDrawer();
      await drawer();
      expect(document.body.textContent).not.toMatch(/@/);
    });
  });

  describe("where the claim stands", () => {
    it("says who a waiting claim waits for, and offers to withdraw it", async () => {
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Waiting for your lead, Nimal Perera.");
      expect(withdrawButton()).toBeEnabled();
    });

    it("says who approved a claim and when, and which wallet its coins go to", async () => {
      server.claim = approved;
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("Approved by Nimal Perera on 6 Mar 2027.");
      expect(standing()).toHaveTextContent("10 coins go to wallet …8F3A.");
      expect(withdrawButton()).not.toBeInTheDocument();
    });

    it("says who rejected a claim and when, with the reason in a box of its own", async () => {
      server.claim = rejected;
      renderDrawer("RW-0007");
      await screen.findByRole("dialog", { name: ACTIVITY });
      expect(standing()).toHaveTextContent("Rejected by Nimal Perera on 6 Feb 2027.");
      expect(within(standing()).getByText("Reason:")).toBeInTheDocument();
      expect(standing()).toHaveTextContent("Reason: Certificate is not job-related");
      expect(standing()).toHaveTextContent("You can send a new claim with different evidence.");
      expect(withdrawButton()).not.toBeInTheDocument();
    });

    it("rejects without a name when the decision has none", async () => {
      server.claim = {
        ...rejected,
        decision: { outcome: "REJECTED", reason: "No", byName: null, at: noon(2027, 2, 6) },
      };
      renderDrawer("RW-0007");
      await screen.findByRole("dialog", { name: ACTIVITY });
      expect(standing()).toHaveTextContent("Rejected on 6 Feb 2027.");
    });

    it("says when the caller withdrew a claim", async () => {
      server.claim = withdrawn;
      renderDrawer();
      await drawer();
      expect(standing()).toHaveTextContent("You withdrew this claim on 9 Mar 2027.");
      expect(withdrawButton()).not.toBeInTheDocument();
    });

    it("gives each state a mark as well as words", async () => {
      server.claim = rejected;
      renderDrawer("RW-0007");
      await screen.findByRole("dialog", { name: ACTIVITY });
      expect(standing().querySelector("svg")).not.toBeNull();
      expect(standing().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });
  });

  describe("the details", () => {
    it("lists the coins, the dates, the approver and the wallet", async () => {
      renderDrawer();
      await drawer();
      expect(detail("Coins")).toBe("10");
      expect(detail("Date completed")).toBe("2 Mar 2027");
      expect(detail("Sent")).toBe("3 Mar 2027");
      expect(detail("Approver")).toBe("Your lead, Nimal Perera");
      expect(detail("Pay to")).toBe("Wallet …8F3A");
    });

    it("names the hackathon a claim was for", async () => {
      server.claim = { ...waiting, eventName: "Choreo Hack 2027" };
      renderDrawer();
      await drawer();
      expect(detail("Event")).toBe("Choreo Hack 2027");
    });

    it("has no event row for a claim that names none", async () => {
      renderDrawer();
      await drawer();
      expect(within(screen.getByRole("dialog")).queryByText("Event", { selector: "dt" })).not.toBeInTheDocument();
    });

    it("shows the note as text, keeping its lines, never as markup", async () => {
      server.claim = { ...waiting, note: "Line one\n<img src=x onerror=alert(1)>" };
      renderDrawer();
      const dialog = await drawer();
      const note = within(dialog).getByRole("region", { name: "Your note" });
      expect(note).toHaveTextContent("Line one <img src=x onerror=alert(1)>");
      expect(dialog.querySelector("img")).toBeNull();
    });
  });

  describe("the evidence", () => {
    it("opens a file in a new tab from its signed URL, named by the file", async () => {
      renderDrawer();
      await drawer();
      const link = screen.getByRole("link", { name: "certificate.pdf" });
      expect(link).toHaveAttribute(
        "href",
        "https://acc.blob.core.windows.net/rewards-evidence/certificate.pdf?sig=test",
      );
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
      expect(within(screen.getByRole("region", { name: "Evidence" })).getByText("178 KB")).toBeInTheDocument();
    });

    it("says so when a file has no URL, and does not link it", async () => {
      server.claim = {
        ...waiting,
        evidence: [{ ...waiting.evidence[0], fileName: "scan.png", contentType: "image/png", url: null }],
      };
      renderDrawer();
      await drawer();
      expect(screen.queryByRole("link", { name: "scan.png" })).not.toBeInTheDocument();
      expect(screen.getByText("scan.png")).toBeInTheDocument();
      expect(screen.getByText("Can't open this file right now")).toBeInTheDocument();
    });

    it.each([
      ["a data: URL", "data:text/html,<script>alert(1)</script>"],
      ["a javascript: URL", "javascript:alert(1)"],
      ["a blob: URL", "blob:https://evil.example/0b1c"],
      ["a file: URL", "file:///etc/passwd"],
      ["something that is not a URL", "certificate.pdf"],
      ["an empty string", ""],
    ])("does not link a file whose URL is %s, and says it can't be opened", async (_what, url) => {
      server.claim = { ...waiting, evidence: [{ ...waiting.evidence[0], fileName: "scan.pdf", url }] };
      renderDrawer();
      const dialog = await drawer();
      expect(screen.queryByRole("link", { name: "scan.pdf" })).not.toBeInTheDocument();
      expect(screen.getByText("scan.pdf")).toBeInTheDocument();
      expect(screen.getByText("Can't open this file right now")).toBeInTheDocument();
      expect(
        dialog.querySelectorAll('a[href^="data:"], a[href^="javascript:"], a[href^="blob:"], a[href^="file:"]'),
      ).toHaveLength(0);
    });

    it("links a file whose URL is http or https", async () => {
      server.claim = {
        ...waiting,
        evidence: [
          {
            ...waiting.evidence[0],
            id: "e1",
            fileName: "one.pdf",
            url: "http://127.0.0.1:10000/rewards/one.pdf?sig=1",
          },
          { ...waiting.evidence[0], id: "e2", fileName: "two.pdf", url: "https://acc.example/rewards/two.pdf?sig=2" },
        ],
      };
      renderDrawer();
      await drawer();
      expect(screen.getByRole("link", { name: "one.pdf" })).toHaveAttribute(
        "href",
        "http://127.0.0.1:10000/rewards/one.pdf?sig=1",
      );
      expect(screen.getByRole("link", { name: "two.pdf" })).toHaveAttribute(
        "href",
        "https://acc.example/rewards/two.pdf?sig=2",
      );
    });

    it("shows a file name as text, never as markup", async () => {
      server.claim = { ...waiting, evidence: [{ ...waiting.evidence[0], fileName: "<b>boom</b>.pdf" }] };
      renderDrawer();
      const dialog = await drawer();
      expect(screen.getByRole("link", { name: "<b>boom</b>.pdf" })).toBeInTheDocument();
      expect(dialog.querySelector("b")).toBeNull();
    });

    it("shows a user's https link as a link that opens in a new tab", async () => {
      renderDrawer();
      await drawer();
      const link = screen.getByRole("link", { name: "https://example.com/badge/123" });
      expect(link).toHaveAttribute("href", "https://example.com/badge/123");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    });

    it("shows a link that is not https as text, so it is never one to click", async () => {
      server.claim = {
        ...waiting,
        links: [
          "http://insecure.example/badge",
          "javascript:alert(1)",
          "ftp://files.example/a",
          "https://ok.example/b",
        ],
      };
      renderDrawer();
      await drawer();
      const evidence = screen.getByRole("region", { name: "Evidence" });
      for (const text of ["http://insecure.example/badge", "javascript:alert(1)", "ftp://files.example/a"]) {
        expect(within(evidence).getByText(text)).toBeInTheDocument();
        expect(within(evidence).queryByRole("link", { name: text })).not.toBeInTheDocument();
      }
      expect(within(evidence).getByRole("link", { name: "https://ok.example/b" })).toBeInTheDocument();
      expect(evidence.querySelectorAll('a[href^="http:"], a[href^="javascript:"], a[href^="ftp:"]')).toHaveLength(0);
    });

    it("shows a link's text as text, never as markup", async () => {
      server.claim = { ...waiting, links: ['https://x.example/"><img src=x onerror=alert(1)>'] };
      renderDrawer();
      const dialog = await drawer();
      expect(dialog.querySelector("img")).toBeNull();
    });
  });

  describe("the lists", () => {
    it("carry the list role, which Safari drops from a list shown without its bullets", async () => {
      renderDrawer();
      const dialog = await drawer();
      const lists = within(dialog).getAllByRole("list");
      // The evidence (files and links) and the history.
      expect(lists.map((list) => list.tagName).sort()).toEqual(["OL", "UL"]);
      for (const list of lists) expect(list).toHaveAttribute("role", "list");
    });
  });

  describe("the history", () => {
    it("is an ordered list, oldest first, with who and when", async () => {
      server.claim = approved;
      renderDrawer();
      const dialog = await drawer();
      const history = within(within(dialog).getByRole("region", { name: "History" })).getByRole("list");
      expect(history.tagName).toBe("OL");
      const items = within(history).getAllByRole("listitem");
      expect(items).toHaveLength(2);
      expect(items[0]).toHaveTextContent("Sent");
      expect(items[0]).toHaveTextContent("3 Mar 2027, 09:05");
      expect(items[1]).toHaveTextContent("Approved by Nimal Perera");
      expect(items[1]).toHaveTextContent("6 Mar 2027, 11:20");
    });

    it("words a rejection and a withdrawal", async () => {
      server.claim = rejected;
      const rejectedView = renderDrawer("RW-0007");
      await screen.findByRole("dialog", { name: ACTIVITY });
      expect(screen.getByText("Rejected by Nimal Perera")).toBeInTheDocument();
      rejectedView.unmount();

      server.claim = withdrawn;
      renderDrawer();
      await drawer();
      expect(screen.getByText("Withdrawn by you")).toBeInTheDocument();
    });
  });

  describe("a claim number that is not one", () => {
    it("says so, and makes no request", async () => {
      renderDrawer("RW-12x");
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByText("RW-12x isn't a claim number.")).toBeInTheDocument();
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(http.authedGet).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("Loading the claim")).not.toBeInTheDocument();
      expect(withdrawButton()).not.toBeInTheDocument();
    });

    it("names the tab for a claim, not for the text that was typed", () => {
      renderDrawer("<img src=x>");
      expect(document.title).toBe("Claim · Rewards · One App");
    });

    it("can still be closed", async () => {
      const { user, onClose } = renderDrawer("RW-12x");
      await user.click(screen.getByRole("button", { name: "Close" }));
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("shows what was typed as text only, and not all of a very long one", async () => {
      renderDrawer("<img src=x onerror=alert(1)>");
      const dialog = screen.getByRole("dialog");
      expect(dialog.querySelector("img")).toBeNull();
      expect(dialog).toHaveTextContent("<img src=x onerror=alert(1)> isn't a claim number.");
      cleanup();

      renderDrawer("RW-".padEnd(500, "x"));
      expect(screen.getByRole("dialog").textContent?.length).toBeLessThan(200);
    });
  });

  describe("a claim that cannot be shown", () => {
    it("says it could not be found for a claim that is unknown or someone else's (404)", async () => {
      server.fail = new HttpError(
        rewardsServiceUrls.claim("RW-0099"),
        404,
        JSON.stringify({ message: "Claim not found" }),
      );
      renderDrawer("RW-0099");
      expect(await screen.findByText("We couldn't find that claim.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
      expect(withdrawButton()).not.toBeInTheDocument();
    });

    it("says what failed for any other error, and Retry asks again", async () => {
      server.fail = new HttpError(
        rewardsServiceUrls.claim("RW-0012"),
        503,
        JSON.stringify({ message: "Rewards is busy." }),
      );
      const { user } = renderDrawer();
      expect(await screen.findByText(/Couldn't load this claim\. Rewards is busy\./)).toBeInTheDocument();

      server.fail = undefined;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      expect(await drawer()).toBeInTheDocument();
      expect(screen.queryByText(/Couldn't load this claim/)).not.toBeInTheDocument();
    });
  });

  describe("a claim that cannot be refreshed", () => {
    const busy = () =>
      new HttpError(rewardsServiceUrls.claim("RW-0012"), 503, JSON.stringify({ message: "Rewards is busy." }));

    it("keeps the claim it has and says it couldn't refresh it, and Retry asks again", async () => {
      const { user, client } = renderDrawer();
      await drawer();
      expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument();

      // The claim goes stale (a withdrawal elsewhere, a decision) and asking again fails.
      server.fail = busy();
      await act(() => client.invalidateQueries({ queryKey: ["rewards", "sam", "claim", "RW-0012"] }));
      expect(await screen.findByText(/Couldn't refresh this claim\. Rewards is busy\./)).toBeInTheDocument();
      // What was loaded stays: the claim, its state and its Withdraw button.
      expect(screen.getByRole("dialog", { name: ACTIVITY })).toBeInTheDocument();
      expect(standing()).toHaveTextContent("Waiting for your lead, Nimal Perera.");
      expect(withdrawButton()).toBeEnabled();
      expect(screen.queryByText(/Couldn't load this claim/)).not.toBeInTheDocument();

      server.claim = approved;
      server.fail = undefined;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      expect(await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
      expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument();
    });

    it("says so beside the decision when the claim was decided first and the refresh then fails", async () => {
      const { user } = renderDrawer();
      await drawer();
      http.authedPost.mockReset().mockRejectedValue(conflict());
      server.fail = busy();

      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));

      expect(await screen.findByText("This claim has already been decided.")).toBeInTheDocument();
      expect(await screen.findByText(/Couldn't refresh this claim\. Rewards is busy\./)).toBeInTheDocument();
      await waitFor(() => expect(dialogNamed("Withdraw RW-0012?")).not.toBeInTheDocument());
      // The claim could not be asked for, so what the drawer has is the waiting claim, and it says so.
      expect(withdrawButton()).toBeInTheDocument();

      server.claim = approved;
      server.fail = undefined;
      await user.click(screen.getByRole("button", { name: "Retry" }));
      expect(await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
      expect(withdrawButton()).not.toBeInTheDocument();
      expect(screen.queryByText(/Couldn't refresh this claim/)).not.toBeInTheDocument();
    });
  });

  describe("withdrawing", () => {
    it("asks first, in the words of frontend-spec 6.4, and sends nothing yet", async () => {
      const { user } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      const dialog = screen.getByRole("dialog", { name: "Withdraw RW-0012?" });
      expect(dialog).toHaveTextContent(
        "The review stops and the claim can't be reopened. You can send a new one later.",
      );
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("Keep it closes the question and leaves the claim alone", async () => {
      const { user } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Keep it" }));
      await waitFor(() => expect(dialogNamed("Withdraw RW-0012?")).not.toBeInTheDocument());
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(withdrawButton()).toBeEnabled();
    });

    it("Escape closes the question, not the drawer", async () => {
      const { user, onClose } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.keyboard("{Escape}");
      await waitFor(() => expect(dialogNamed("Withdraw RW-0012?")).not.toBeInTheDocument());
      expect(onClose).not.toHaveBeenCalled();
    });

    it("withdraws the claim, then shows the answer as the claim, withdrawn, with no Withdraw button", async () => {
      const { user, onClose, client } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));

      expect(await screen.findByText("You withdrew this claim on 9 Mar 2027.")).toBeInTheDocument();
      expect(posts()).toEqual([rewardsServiceUrls.claimWithdrawal("RW-0012")]);
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.claimWithdrawal("RW-0012"), "token", {});
      // The answer is the whole claim with its signed file URLs, so it seeds the detail and nothing asks again.
      expect(client.getQueryData(["rewards", "sam", "claim", "RW-0012"])).toEqual(withdrawn);
      expect(gets()).toEqual([rewardsServiceUrls.claim("RW-0012")]);
      await waitFor(() => expect(dialogNamed("Withdraw RW-0012?")).not.toBeInTheDocument());
      expect(withdrawButton()).not.toBeInTheDocument();
      expect(within(screen.getByRole("dialog")).getByText("Withdrawn")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it("asks the backend again for the claims and the limits, so the list and the earn panel follow", async () => {
      const { user, client } = renderDrawer();
      client.setQueryData(["rewards", "sam", "claims", "all"], { pages: [], pageParams: [] });
      client.setQueryData(["rewards", "sam", "limits", 2027], []);
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));
      await screen.findByText("You withdrew this claim on 9 Mar 2027.");
      expect(client.getQueryState(["rewards", "sam", "claims", "all"])?.isInvalidated).toBe(true);
      expect(client.getQueryState(["rewards", "sam", "limits", 2027])?.isInvalidated).toBe(true);
    });

    // A claim decided first is refetched, and the drawer shows its decision with no Withdraw button.
    it("withdraw conflict refreshes", async () => {
      const { user } = renderDrawer();
      await drawer();
      // While the dialog was open, the approver decided.
      server.claim = approved;
      http.authedPost.mockReset().mockRejectedValue(conflict());

      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));

      expect(await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
      expect(screen.getByText("This claim has already been decided.")).toBeInTheDocument();
      await waitFor(() => expect(dialogNamed("Withdraw RW-0012?")).not.toBeInTheDocument());
      expect(withdrawButton()).not.toBeInTheDocument();
      expect(within(screen.getByRole("dialog")).getByText("Approved")).toBeInTheDocument();
      expect(gets()).toEqual([rewardsServiceUrls.claim("RW-0012"), rewardsServiceUrls.claim("RW-0012")]);
    });

    it("dismisses the conflict message with its Dismiss button, and leaves the decision on screen", async () => {
      const { user } = renderDrawer();
      await drawer();
      server.claim = approved;
      http.authedPost.mockReset().mockRejectedValue(conflict());
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));

      const message = await screen.findByText("This claim has already been decided.");
      const alert = message.closest('[role="alert"]') as HTMLElement;
      await user.click(within(alert).getByRole("button", { name: "Dismiss" }));
      expect(screen.queryByText("This claim has already been decided.")).not.toBeInTheDocument();
      expect(screen.getByText("Approved by Nimal Perera on 6 Mar 2027.")).toBeInTheDocument();
    });

    it("moves focus to Where it stands after a withdrawal, as the Withdraw button it was on is gone", async () => {
      const { user } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));
      await screen.findByText("You withdrew this claim on 9 Mar 2027.");

      await waitFor(() => expect(standing()).toHaveFocus());
      expect(standing()).toHaveAttribute("tabindex", "-1");
      expect(withdrawButton()).not.toBeInTheDocument();
    });

    it("moves focus to Where it stands when the claim was decided first, for the same reason", async () => {
      const { user } = renderDrawer();
      await drawer();
      server.claim = approved;
      http.authedPost.mockReset().mockRejectedValue(conflict());
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));
      await screen.findByText("Approved by Nimal Perera on 6 Mar 2027.");

      await waitFor(() => expect(standing()).toHaveFocus());
    });

    it("leaves focus on the Withdraw claim button when the question is answered Keep it", async () => {
      const { user } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Keep it" }));
      await waitFor(() => expect(dialogNamed("Withdraw RW-0012?")).not.toBeInTheDocument());
      await waitFor(() => expect(withdrawButton()).toHaveFocus());
      expect(standing()).not.toHaveFocus();
    });

    it("keeps the question open with the message for any other failure, and sends again on a second try", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValueOnce(
          new HttpError(
            rewardsServiceUrls.claimWithdrawal("RW-0012"),
            503,
            JSON.stringify({ message: "Rewards is busy." }),
          ),
        )
        .mockImplementation(async () => {
          server.claim = withdrawn;
          return server.claim;
        });
      const { user } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));

      const dialog = await screen.findByRole("dialog", { name: "Withdraw RW-0012?" });
      expect(await within(dialog).findByText("Rewards is busy.")).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Withdraw" })).toBeEnabled();
      expect(within(dialog).getByRole("button", { name: "Keep it" })).toBeEnabled();
      // Nothing changed, so nothing was asked again.
      expect(gets()).toHaveLength(1);

      await user.click(within(dialog).getByRole("button", { name: "Withdraw" }));
      expect(await screen.findByText("You withdrew this claim on 9 Mar 2027.")).toBeInTheDocument();
    });

    it("does not close the drawer with Escape while the withdrawal is in flight", async () => {
      const release = holdNextWithdrawal();
      const { user, onClose } = renderDrawer();
      await drawer();
      await user.click(screen.getByRole("button", { name: "Withdraw claim" }));
      await user.click(screen.getByRole("button", { name: "Withdraw" }));
      await screen.findByRole("button", { name: "Withdrawing…" });

      await user.keyboard("{Escape}");
      expect(onClose).not.toHaveBeenCalled();
      expect(dialogNamed("Withdraw RW-0012?")).toBeInTheDocument();

      release();
      expect(await screen.findByText("You withdrew this claim on 9 Mar 2027.")).toBeInTheDocument();
    });
  });
});

describe("WithdrawDialog", () => {
  /** What a click on the scrim around the dialog lands on. */
  const outsideOfDialog = (): Element => {
    const containers = document.querySelectorAll(".MuiDialog-container");
    return containers[containers.length - 1];
  };

  function renderDialog() {
    const onClose = vi.fn();
    const onWithdrawn = vi.fn();
    const onConflict = vi.fn();
    render(
      <QueryClientProvider client={newClient()}>
        <WithdrawDialog claimNo="RW-0012" onClose={onClose} onWithdrawn={onWithdrawn} onConflict={onConflict} />
      </QueryClientProvider>,
    );
    return { user: userEvent.setup(), onClose, onWithdrawn, onConflict };
  }

  it("is named by the question and says what withdrawing does", () => {
    renderDialog();
    const dialog = screen.getByRole("dialog", { name: "Withdraw RW-0012?" });
    expect(dialog).toHaveTextContent("The review stops and the claim can't be reopened. You can send a new one later.");
    expect(within(dialog).getByRole("button", { name: "Withdraw" })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Keep it" })).toBeEnabled();
  });

  it("disables Confirm while pending, reads Withdrawing…, and cannot be closed mid-request", async () => {
    const release = holdNextWithdrawal();
    const { user, onClose } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Withdraw" }));

    const confirm = await screen.findByRole("button", { name: "Withdrawing…" });
    expect(confirm).toBeDisabled();
    expect(screen.getByRole("button", { name: "Keep it" })).toBeDisabled();

    await user.keyboard("{Escape}");
    await user.click(outsideOfDialog());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Withdraw RW-0012?" })).toBeInTheDocument();
    // One request only, whatever was pressed meanwhile.
    expect(http.authedPost).toHaveBeenCalledTimes(1);

    release();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it("closes with Keep it, with a click outside and with Escape when nothing is in flight", async () => {
    const { user, onClose } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    await user.click(outsideOfDialog());
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it("says the claim was withdrawn, just before it closes, and says it for nothing else", async () => {
    const { user, onClose, onWithdrawn } = renderDialog();
    const order: string[] = [];
    onWithdrawn.mockImplementation(() => order.push("withdrawn"));
    onClose.mockImplementation(() => order.push("closed"));
    await user.click(screen.getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(order).toEqual(["withdrawn", "closed"]);
  });

  it("does not say it was withdrawn for Keep it, for a conflict or for a failure", async () => {
    http.authedPost
      .mockReset()
      .mockRejectedValue(new HttpError(rewardsServiceUrls.claimWithdrawal("RW-0012"), 503, "{}"));
    const failed = renderDialog();
    await failed.user.click(screen.getByRole("button", { name: "Withdraw" }));
    await screen.findByRole("alert");
    expect(failed.onWithdrawn).not.toHaveBeenCalled();
    await failed.user.click(screen.getByRole("button", { name: "Keep it" }));
    cleanup();

    http.authedPost.mockReset().mockRejectedValue(conflict());
    const decided = renderDialog();
    await decided.user.click(screen.getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(decided.onClose).toHaveBeenCalledTimes(1));
    expect(decided.onWithdrawn).not.toHaveBeenCalled();
    expect(decided.onConflict).toHaveBeenCalledTimes(1);
  });

  it("hands a conflict to the drawer with the message of frontend-spec 5.5, then closes", async () => {
    http.authedPost.mockReset().mockRejectedValue(conflict());
    const { user, onClose, onConflict } = renderDialog();
    await user.click(screen.getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onConflict).toHaveBeenCalledWith("This claim has already been decided.");
  });
});
