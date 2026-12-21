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
import type { RewardsApprovalClaim } from "@features/rewards/api/rewardsTypes";
import { approvalClaim } from "@features/rewards/testing/fixtures";

const http = vi.hoisted(() => ({ authedPost: vi.fn() }));
const token = vi.hoisted(() => ({ get: vi.fn<() => Promise<string>>() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => token.get }));
vi.mock("@hooks/useAsgardeoSub", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@hooks/useAsgardeoSub")>()),
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "nimal" }, retry: vi.fn() }),
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPost: http.authedPost,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { APPROVAL_UNCLEAR_COPY } from "../util/decisionRules";
import ApproveDialog from "./ApproveDialog";

/** What the dialog used to say while the approval was on its way, when the request paid the coins. */
const PAYING = /Paying the coins|half a minute/;

const claim = approvalClaim({ claimNo: "RW-0012", version: 3 });
const approved: RewardsApprovalClaim = {
  ...claim,
  status: "APPROVED",
  canDecide: false,
  decision: { outcome: "APPROVED", reason: null, byName: "Nimal Perera", at: "2027-02-06T12:00:00Z" },
  payment: { status: "PENDING", paidAt: null },
};

const failure = (status: number, message: string, errorCode?: string) =>
  new HttpError(rewardsServiceUrls.approvalApproval("RW-0012"), status, JSON.stringify({ message, errorCode }));

/** Holds the answer to the next approval until the returned function is called. */
function holdNextApproval(): () => void {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  http.authedPost.mockImplementationOnce(async () => {
    await gate;
    return approved;
  });
  return release;
}

function renderDialog(shown: RewardsApprovalClaim = claim) {
  const calls: string[] = [];
  const onClose = vi.fn(() => calls.push("close"));
  const onApproved = vi.fn(() => calls.push("approved"));
  const onConflict = vi.fn((message: string) => calls.push(`conflict: ${message}`));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <ApproveDialog claim={shown} onClose={onClose} onApproved={onApproved} onConflict={onConflict} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onClose, onApproved, onConflict, calls, client, ...view };
}

const dialog = () => screen.getByRole("dialog", { name: "Approve RW-0012?" });
const approveButton = () => within(dialog()).getByRole("button", { name: /^Approv/ });
const cancelButton = () => within(dialog()).getByRole("button", { name: "Cancel" });
/** What a click on the scrim around the dialog lands on. */
const outsideOfDialog = (): Element => {
  const containers = document.querySelectorAll(".MuiDialog-container");
  return containers[containers.length - 1];
};

beforeEach(() => {
  token.get.mockReset().mockResolvedValue("token");
  http.authedPost.mockReset().mockResolvedValue(approved);
});

afterEach(() => {
  cleanup();
});

describe("ApproveDialog", () => {
  describe("the question", () => {
    it("is named for the claim", () => {
      renderDialog();
      expect(screen.getByRole("heading", { level: 2, name: "Approve RW-0012?" })).toBeInTheDocument();
    });

    it("says how many coins go to whom and to which wallet, and that an approval is final", () => {
      renderDialog();
      expect(dialog()).toHaveTextContent(
        "10 coins go to Sam Shopper's wallet …8F3A. " +
          "Approvals are final: once the coins move, this can't be undone here.",
      );
    });

    it("says 1 coin goes, not 1 coin go, for a claim of one coin", () => {
      renderDialog({ ...claim, coins: 1 });
      expect(dialog()).toHaveTextContent("1 coin goes to Sam Shopper's wallet …8F3A.");
    });

    it("names a claimant with no name by their email", () => {
      renderDialog({ ...claim, employee: { name: null, email: "sam.shopper@example.com" } });
      expect(dialog()).toHaveTextContent("10 coins go to sam.shopper@example.com's wallet …8F3A.");
    });

    it("never shows the whole wallet address", () => {
      renderDialog();
      expect(dialog()).not.toHaveTextContent(claim.walletAddress);
    });

    it("has a Cancel and an Approve button, both ready", () => {
      renderDialog();
      expect(cancelButton()).toBeEnabled();
      expect(approveButton()).toBeEnabled();
      expect(approveButton()).toHaveTextContent("Approve");
    });

    it("sends nothing on its own", () => {
      renderDialog();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("closes with Cancel, without sending anything", async () => {
      const { user, onClose, onApproved, onConflict } = renderDialog();
      await user.click(cancelButton());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onApproved).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(http.authedPost).not.toHaveBeenCalled();
    });

    it("closes with Escape", async () => {
      const { user, onClose } = renderDialog();
      await user.keyboard("{Escape}");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("closes with a click outside", async () => {
      const { user, onClose } = renderDialog();
      await user.click(outsideOfDialog());
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(http.authedPost).not.toHaveBeenCalled();
    });
  });

  describe("approving", () => {
    it("sends the claim's version, then tells the drawer and closes", async () => {
      const { user, onClose, onApproved, onConflict, calls } = renderDialog();
      await user.click(approveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledWith(rewardsServiceUrls.approvalApproval("RW-0012"), "token", {
        version: 3,
      });
      expect(onApproved).toHaveBeenCalledTimes(1);
      expect(onConflict).not.toHaveBeenCalled();
      expect(calls).toEqual(["approved", "close"]);
    });

    it("shows Approving… and disables both buttons while the request is in flight", async () => {
      const release = holdNextApproval();
      const { user, onClose } = renderDialog();
      await user.click(approveButton());

      const pending = await within(dialog()).findByRole("button", { name: "Approving…" });
      expect(pending).toBeDisabled();
      expect(cancelButton()).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("says nothing of paying while the request is in flight: the payout pays later", async () => {
      const release = holdNextApproval();
      const { user, onClose } = renderDialog();
      await user.click(approveButton());
      await within(dialog()).findByRole("button", { name: "Approving…" });

      expect(dialog()).not.toHaveTextContent(PAYING);
      expect(within(dialog()).queryByRole("status")).not.toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("shows no status line after a failure brings the dialog back to Approve", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(500, "Rewards is busy."));
      const { user } = renderDialog();
      await user.click(approveButton());

      expect(await within(dialog()).findByText("Rewards is busy.")).toBeInTheDocument();
      expect(dialog()).not.toHaveTextContent(PAYING);
      expect(within(dialog()).queryByRole("status")).not.toBeInTheDocument();
    });

    it("Approve sends once: two fast presses before the dialog has drawn the first make one request", async () => {
      const release = holdNextApproval();
      const { onClose, onApproved } = renderDialog();
      const button = approveButton();
      // Both presses read the same render, in which nothing is pending yet.
      act(() => {
        fireEvent.click(button);
        fireEvent.click(button);
      });
      await within(dialog()).findByRole("button", { name: "Approving…" });
      expect(http.authedPost).toHaveBeenCalledTimes(1);

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(http.authedPost).toHaveBeenCalledTimes(1);
      expect(onApproved).toHaveBeenCalledTimes(1);
    });

    it("ignores Escape while the request is in flight", async () => {
      const release = holdNextApproval();
      const { user, onClose } = renderDialog();
      await user.click(approveButton());
      await within(dialog()).findByRole("button", { name: "Approving…" });

      await user.keyboard("{Escape}");
      expect(onClose).not.toHaveBeenCalled();
      expect(dialog()).toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("ignores a click outside while the request is in flight", async () => {
      const release = holdNextApproval();
      const { user, onClose } = renderDialog();
      await user.click(approveButton());
      await within(dialog()).findByRole("button", { name: "Approving…" });

      await user.click(outsideOfDialog());
      expect(onClose).not.toHaveBeenCalled();
      expect(dialog()).toBeInTheDocument();

      release();
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it("keeps the dialog when a click outside follows Approve before the dialog has drawn the press", async () => {
      const release = holdNextApproval();
      const { onClose, onApproved } = renderDialog();
      const outside = outsideOfDialog();
      act(() => {
        fireEvent.click(approveButton());
        fireEvent.mouseDown(outside);
        fireEvent.click(outside);
      });
      await within(dialog()).findByRole("button", { name: "Approving…" });
      expect(onClose).not.toHaveBeenCalled();

      release();
      await waitFor(() => expect(onApproved).toHaveBeenCalledTimes(1));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe("a claim that is not what the approver opened", () => {
    it("second approval shows who decided first: the server's words go to the drawer, then it closes", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(409, "This claim was already rejected by Nimal Perera.", "already_decided"));
      const { user, onClose, onApproved, onConflict, calls } = renderDialog();
      await user.click(approveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledTimes(1);
      expect(onConflict).toHaveBeenCalledWith("This claim was already rejected by Nimal Perera.");
      expect(onApproved).not.toHaveBeenCalled();
      expect(calls).toEqual(["conflict: This claim was already rejected by Nimal Perera.", "close"]);
    });

    it("hands the drawer the server's words for a claim the employee withdrew first", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(409, "The employee withdrew this claim.", "claim_withdrawn"));
      const { user, onClose, onConflict } = renderDialog();
      await user.click(approveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledWith("The employee withdrew this claim.");
    });

    it("hands the drawer an approver's wording of a stale version, not M1's", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(409, "Server words.", "state_conflict"));
      const { user, onClose, onConflict } = renderDialog();
      await user.click(approveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledWith("This claim changed since you opened it. Reload it and try again.");
    });

    it("hands the drawer the server's words for an employee who has left: the backend rejected the claim", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(failure(409, "This employee has left WSO2, so the claim was rejected and no coins will be paid.", "claimant_left"));
      const { user, onClose, onApproved, onConflict, calls } = renderDialog();
      await user.click(approveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledTimes(1);
      expect(onConflict).toHaveBeenCalledWith("This employee has left WSO2, so the claim was rejected and no coins will be paid.");
      expect(onApproved).not.toHaveBeenCalled();
      expect(calls).toEqual(["conflict: This employee has left WSO2, so the claim was rejected and no coins will be paid.", "close"]);
    });

    it("treats a 404 the same: the claim is no longer the reader's, so the dialog goes", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(404, "The requested resource was not found!"));
      const { user, onClose, onApproved, onConflict } = renderDialog();
      await user.click(approveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledTimes(1);
      expect(onApproved).not.toHaveBeenCalled();
    });
  });

  describe("an approval that got no answer", () => {
    it.each([
      ["a lost connection", () => new TypeError("Failed to fetch")],
      ["a gateway timeout", () => new HttpError(rewardsServiceUrls.approvalApproval("RW-0012"), 504, "<html></html>")],
    ])("says it could not tell, hands that to the drawer and closes (%s)", async (_name, error) => {
      http.authedPost.mockReset().mockRejectedValue(error());
      const { user, onClose, onApproved, onConflict, calls } = renderDialog();
      await user.click(approveButton());

      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onConflict).toHaveBeenCalledTimes(1);
      expect(onConflict).toHaveBeenCalledWith(APPROVAL_UNCLEAR_COPY);
      expect(onApproved).not.toHaveBeenCalled();
      expect(calls).toEqual([`conflict: ${APPROVAL_UNCLEAR_COPY}`, "close"]);
    });

    it("never shows the browser's own words for it", async () => {
      http.authedPost.mockReset().mockRejectedValue(new TypeError("Failed to fetch"));
      const { user, onClose } = renderDialog();
      await user.click(approveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
    });
  });

  describe("any other failure", () => {
    it("stays in the dialog, with the server's message, and Approve sends again", async () => {
      http.authedPost.mockReset().mockRejectedValueOnce(failure(500, "Rewards is busy.")).mockResolvedValue(approved);
      const { user, onClose, onApproved, onConflict } = renderDialog();
      await user.click(approveButton());

      expect(await within(dialog()).findByText("Rewards is busy.")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(approveButton()).toBeEnabled();
      expect(cancelButton()).toBeEnabled();

      await user.click(approveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onApproved).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledTimes(2);
    });

    it.each([
      ["a missing access token", () => new Error("No access_token available from Asgardeo")],
      ["a token refresh that could not reach the identity provider", () => new TypeError("Failed to fetch")],
    ])("shows the failure of the token step as it is when %s, and not as a lost answer", async (_name, error) => {
      // Nothing was sent, so "we couldn't tell whether your approval went through" would be untrue.
      token.get.mockRejectedValueOnce(error());
      const { user, onClose, onApproved, onConflict } = renderDialog();
      await user.click(approveButton());

      expect(await within(dialog()).findByText(error().message)).toBeInTheDocument();
      expect(dialog()).not.toHaveTextContent(APPROVAL_UNCLEAR_COPY);
      expect(http.authedPost).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(onApproved).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(approveButton()).toBeEnabled();
      expect(cancelButton()).toBeEnabled();
    });

    it("sends again on the next press once the token can be had", async () => {
      token.get.mockRejectedValueOnce(new Error("No access_token available from Asgardeo"));
      const { user, onClose, onApproved } = renderDialog();
      await user.click(approveButton());
      await within(dialog()).findByText("No access_token available from Asgardeo");

      await user.click(approveButton());
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
      expect(onApproved).toHaveBeenCalledTimes(1);
      expect(http.authedPost).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["HR has no record of the employee (409 claimant_not_found)", 409, "HR has no record of this employee, so the claim can't be approved now. It is still waiting; check with People Operations.", "claimant_not_found"],
      ["HR can't be read (503 hr_unavailable), not as a lost answer", 503, "The employee's HR record can't be read right now, so the claim can't be approved. Please try again later.", "hr_unavailable"],
    ])("shows the server's words when %s, and stays: nothing was stored", async (_name, status, message, code) => {
      http.authedPost.mockReset().mockRejectedValue(failure(status, message, code));
      const { user, onClose, onApproved, onConflict } = renderDialog();
      await user.click(approveButton());

      expect(await within(dialog()).findByText(message)).toBeInTheDocument();
      expect(dialog()).not.toHaveTextContent(APPROVAL_UNCLEAR_COPY);
      expect(onClose).not.toHaveBeenCalled();
      expect(onApproved).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
      expect(approveButton()).toBeEnabled();
      expect(cancelButton()).toBeEnabled();
    });

    it("shows the server's words for a claim of the reader's own (403 own_claim), and stays", async () => {
      http.authedPost.mockReset().mockRejectedValue(failure(403, "You can't decide your own claim.", "own_claim"));
      const { user, onClose, onConflict } = renderDialog();
      await user.click(approveButton());

      expect(await within(dialog()).findByText("You can't decide your own claim.")).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(onConflict).not.toHaveBeenCalled();
    });

    it("shows Rewards' wording for the rate limit, and stays", async () => {
      http.authedPost
        .mockReset()
        .mockRejectedValue(new HttpError("x", 429, JSON.stringify({ errorCode: "rate_limited" })));
      const { user, onClose } = renderDialog();
      await user.click(approveButton());

      expect(
        await within(dialog()).findByText("Too many requests. Wait a minute, then try again."),
      ).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });
  });
});
