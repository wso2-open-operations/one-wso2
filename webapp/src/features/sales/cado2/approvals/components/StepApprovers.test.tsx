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
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  ApprovalStep,
  ApproversStatus,
  StepStatus,
} from "@features/sales/cado2/approvals/api/approvalTypes";
import ApprovalReasons from "./ApprovalReasons";
import StepApprovers from "./StepApprovers";

const step = (
  status: StepStatus | null,
  approversStatus: ApproversStatus | null,
  approvers: string[] | null = null,
): ApprovalStep => ({
  stepId: null,
  role: "REGIONAL_DIRECTOR",
  roleLabel: "Regional Director · AFRICA",
  region: "AFRICA",
  branches: ["DISCOUNT"],
  dependsOn: ["DEAL_DESK"],
  triggers: [
    {
      rule: "X",
      branch: "DISCOUNT",
      lineNumber: 1,
      reason: "50% is above the limit",
    },
  ],
  status,
  requestedAt: null,
  actedAt: null,
  actedByEmail: null,
  comment: null,
  canAct: false,
  cantActReason: null,
  approvers,
  approversStatus,
});

describe("StepApprovers (D206)", () => {
  it("says nobody holds the role when a lookup found no one, rather than an empty list", () => {
    for (const approvers of [[], null]) {
      const { unmount } = render(<StepApprovers step={step("PENDING", "FOUND", approvers)} />);
      expect(screen.getByText(/No Regional Director · AFRICA found\./)).toBeInTheDocument();
      expect(screen.queryByRole("button")).toBeNull();
      unmount();
    }
  });

  it("shows nothing on a decided step, even if approvers came with it", () => {
    for (const status of ["APPROVED", "RETURNED", "CANCELLED"] as StepStatus[]) {
      const { container, unmount } = render(
        <StepApprovers step={step(status, "FOUND", ["rd@example.com"])} />,
      );
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });

  it("says whom the step goes to: in a preview, on its turn, and after it", () => {
    const { rerender } = render(
      <StepApprovers step={step(null, "FOUND", ["rd@example.com"])} />,
    );
    expect(screen.getByText(/Will go to:/)).toBeInTheDocument();
    expect(screen.getByText(/rd@example\.com/)).toBeInTheDocument();

    rerender(
      <StepApprovers
        step={step("PENDING", "FOUND", ["rd@example.com", "rd2@example.com"])}
      />,
    );
    expect(screen.getByText(/Waiting on:/)).toBeInTheDocument();
    expect(
      screen.getByText(/rd@example\.com, rd2@example\.com/),
    ).toBeInTheDocument();

    rerender(
      <StepApprovers step={step("WAITING", "FOUND", ["gm@example.com"])} />,
    );
    expect(screen.getByText(/Next:/)).toBeInTheDocument();
  });

  it("warns when nobody holds the role in the region, and says when the lookup failed", () => {
    const { rerender } = render(
      <StepApprovers step={step("PENDING", "NONE", [])} />,
    );
    expect(
      screen.getByText(
        "No Regional Director · AFRICA found. Ask an Admin to assign this role in Asgardeo.",
      ),
    ).toBeInTheDocument();

    rerender(<StepApprovers step={step("PENDING", "UNAVAILABLE", [])} />);
    expect(
      screen.getByText("Couldn't load the approvers right now."),
    ).toBeInTheDocument();
  });

  it("shows nothing for a step that wasn't looked up (decided, or no lookup)", () => {
    const { container } = render(
      <StepApprovers step={step("APPROVED", null)} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("copies the emails", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(
      <StepApprovers
        step={step("PENDING", "FOUND", ["rd@example.com", "rd2@example.com"])}
      />,
    );

    await user.click(
      screen.getByRole("button", {
        name: "Copy the Regional Director · AFRICA approvers' emails",
      }),
    );

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("rd@example.com, rd2@example.com"),
    );
  });

  it("says when the browser refuses the copy, and shows no tick", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("NotAllowed")) },
      configurable: true,
    });
    render(
      <StepApprovers step={step("PENDING", "FOUND", ["rd@example.com"])} />,
    );

    await user.click(
      screen.getByRole("button", { name: /Copy the Regional Director/ }),
    );

    expect(
      await screen.findByText("Couldn't copy. Select the emails and copy them."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
  });

  it("drops the tick when the approvers change after a copy", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    const { rerender } = render(
      <StepApprovers step={step("PENDING", "FOUND", ["rd@example.com"])} />,
    );
    await user.click(
      screen.getByRole("button", { name: /Copy the Regional Director/ }),
    );
    expect(await screen.findByText("Copied")).toBeInTheDocument();

    rerender(
      <StepApprovers step={step("PENDING", "FOUND", ["new.rd@example.com"])} />,
    );

    expect(screen.queryByText("Copied")).not.toBeInTheDocument();
  });

  it("sits on the step card, outside the card's button, so clicking copy doesn't select the step", async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    const onSelect = vi.fn();
    render(
      <ApprovalReasons
        steps={[step("PENDING", "FOUND", ["rd@example.com"])]}
        onSelect={onSelect}
      />,
    );

    expect(screen.getByText(/Waiting on:/)).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /Copy the Regional Director/ }),
    );
    expect(onSelect).not.toHaveBeenCalled();
  });
});
