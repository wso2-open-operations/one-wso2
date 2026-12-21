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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

// The Edit tab keeps a client-side step pointer per update, and each readiness
// check applies only while its own step is showing. The backend checks nothing
// on ProductAnalyzed → StagingRequested, so a pointer left from another state,
// or a product left without a description, must not get through Proceed.
// Step bodies are stubbed: only the shell's gating is under test.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UmtUpdateProduct, UmtUpdateSummary } from "../../api/umtUpdates";

const state = vi.hoisted(() => ({
  transition: vi.fn<(next: string) => Promise<void>>(async () => undefined),
  isAdmin: false,
  isProductLead: false,
  additionalFileOperations: [] as unknown[],
  stagingResults: [] as unknown[],
  ignoredFiles: [] as string[],
  showError: vi.fn(),
}));

vi.mock("../../api/useUmtUpdateViewData", () => ({
  useUmtPullRequestAnalysis: () => ({
    isSuccess: true,
    data: { additionalFileOperations: state.additionalFileOperations },
  }),
  useUmtProductAnalysis: () => ({
    isSuccess: true,
    data: { ignoredFilePathsDuringPartialProductAnalysis: state.ignoredFiles },
  }),
}));

vi.mock("../../api/useUmtTesting", () => ({
  useUmtStagingTestResults: () => ({ isSuccess: true, data: state.stagingResults }),
}));

// Two log entries: the stay a saved pointer belongs to is the lifecycle state
// plus the length of this log.
vi.mock("../../api/useUmtLifecycleHistory", () => ({
  useUmtLifecycleHistory: () => ({ isSuccess: true, data: [{}, {}] }),
}));

vi.mock("../../api/useUmtHotfixRelease", () => ({
  useUmtHotfixTestStatus: () => ({ isSuccess: true, isPending: false, data: null }),
  useUmtReleaseHotfix: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));

vi.mock("./hotfix-release/UmtHotfixReleaseStep", () => ({
  default: () => <div data-testid="step-hotfix-release" />,
}));

vi.mock("../../api/useUmtGate", () => ({
  useUmtGate: () => ({
    isAuthorized: true,
    isUser: true,
    isAdmin: state.isAdmin,
    isProductLead: state.isProductLead,
    hasRole: () => true,
    isResolving: false,
    isError: false,
    retry: () => {},
  }),
}));

vi.mock("../../api/useUmtLifecycleTransition", () => ({
  useUmtLifecycleTransition: () => ({ isPending: false, mutateAsync: state.transition }),
}));

vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: vi.fn(), showError: state.showError, showWarning: vi.fn() }),
}));

// A step that can hold unsaved edits reports them through onDirtyChange; the
// stubs do so from a button.
type DirtyReporter = { onDirtyChange?: (dirty: boolean) => void };
const unsavedButton = ({ onDirtyChange }: DirtyReporter, label: string) => (
  <button onClick={() => onDirtyChange?.(true)}>{label}</button>
);

vi.mock("./files-analysis/UmtFilesAnalysisStep", () => ({
  default: (props: DirtyReporter) => (
    <div data-testid="step-files-analysis">{unsavedButton(props, "Leave changes unanalysed")}</div>
  ),
}));
vi.mock("./description-instruction/UmtDescriptionInstructionStep", () => ({
  default: (props: DirtyReporter) => (
    <div data-testid="step-description-instruction">{unsavedButton(props, "Leave rows unsaved")}</div>
  ),
}));
vi.mock("./security-advisory/UmtSecurityAdvisoryStep", () => ({
  default: () => <div data-testid="step-security-advisory" />,
}));
vi.mock("./integration-tests/UmtIntegrationTestsStep", () => ({
  default: (props: DirtyReporter) => (
    <div data-testid="step-integration-tests">{unsavedButton(props, "Leave test PRs unsaved")}</div>
  ),
}));
vi.mock("./testing/UmtTestingStep", () => ({
  default: (props: DirtyReporter) => (
    <div data-testid="step-testing">{unsavedButton(props, "Leave results unsaved")}</div>
  ),
}));
vi.mock("./validate/UmtValidateStep", () => ({
  default: (props: DirtyReporter) => (
    <div data-testid="step-validate">{unsavedButton(props, "Leave rows unsaved")}</div>
  ),
}));
vi.mock("./file-approval/UmtFileApprovalStep", () => ({
  default: () => <div data-testid="step-file-approval" />,
}));
vi.mock("./verifying/UmtVerifyingStep", () => ({
  default: () => <div data-testid="step-verifying" />,
}));
vi.mock("./verifying/UmtCompleteUpdateDialog", () => ({
  default: () => null,
}));

const { default: UmtUpdateEditTab } = await import("./UmtUpdateEditTab");

const COMPLETE: UmtUpdateProduct = {
  productId: 1,
  product: { name: "wso2am", version: "4.2.0.15.full" },
  description: "Fixes the token refresh.",
  instruction: "Restart the server.",
  testPr: "https://github.com/wso2-support/product-apim/pull/1",
};

// Added after the description step was passed (e.g. through a demote and a
// fresh analysis elsewhere): no description, but a Test PR, so Integration
// Tests' own check alone would let it through.
const UNDESCRIBED: UmtUpdateProduct = {
  productId: 2,
  product: { name: "wso2is", version: "7.0.0.3.full" },
  description: "",
  instruction: "",
  testPr: "https://github.com/wso2-support/product-is/pull/2",
};

function makeUpdate(overrides: Partial<UmtUpdateSummary> = {}): UmtUpdateSummary {
  return {
    id: 42,
    lifecycle: "UpdateLifecycle",
    lifecycleState: "ProductAnalyzed",
    promoteStages: ["StagingRequested"],
    isHotfix: false,
    products: [COMPLETE],
    ...overrides,
  };
}

const PERSISTED_STEP_KEY = "one-wso2.umt-edit-step.v2.42";

// Saved as reached in the current stay of `lifecycleState`, so only the run
// rules decide whether it is honoured; pass a different `stayKey` to save it
// under another stay instead.
function persistStep(stepId: string, lifecycleState = "ProductAnalyzed", stayKey = `${lifecycleState}#2`) {
  window.localStorage.setItem(PERSISTED_STEP_KEY, JSON.stringify({ stayKey, stepId }));
}

function renderTab(update: UmtUpdateSummary) {
  return render(<UmtUpdateEditTab id="42" update={update} />);
}

// Whatever the forward button is called on the current step.
function forwardButton() {
  return screen.getByRole("button", { name: /^(Next|Proceed|Approve and Proceed|Complete Update)$/ });
}

beforeEach(() => {
  window.localStorage.clear();
  state.transition.mockClear();
  state.isAdmin = false;
  state.isProductLead = false;
  state.additionalFileOperations = [];
  state.stagingResults = [];
  state.ignoredFiles = [];
  state.showError.mockClear();
});

describe("a step pointer saved under another lifecycle state", () => {
  // A "validate" saved during an earlier Staging visit survives a demotion
  // made elsewhere. Validate's Proceed has no check of its own for this state
  // and would send promoteStages[0], skipping descriptions, the security
  // advisory and Test PRs on the way out of ProductAnalyzed.
  it("lands on the backend's step instead", () => {
    persistStep("validate");
    renderTab(makeUpdate({ products: [COMPLETE, UNDESCRIBED] }));

    expect(screen.queryByTestId("step-validate")).not.toBeInTheDocument();
    expect(screen.getByTestId("step-description-instruction")).toBeInTheDocument();
  });

  it("never promotes out of ProductAnalyzed", async () => {
    persistStep("validate");
    renderTab(makeUpdate({ products: [COMPLETE, UNDESCRIBED] }));

    const button = forwardButton();
    if (!button.hasAttribute("disabled")) await userEvent.click(button);

    expect(state.transition).not.toHaveBeenCalled();
  });

  it("is dropped, so it doesn't come back on the next visit", () => {
    persistStep("validate");
    renderTab(makeUpdate());

    expect(window.localStorage.getItem(PERSISTED_STEP_KEY)).toBeNull();
  });

  it("from a later state also leaves Files Analysis alone", () => {
    persistStep("integration-tests", "PRAnalyzed");
    renderTab(makeUpdate({ lifecycleState: "PRAnalyzed", promoteStages: ["ProductAnalyzed"] }));

    expect(screen.getByTestId("step-files-analysis")).toBeInTheDocument();
  });
});

describe("a step pointer saved in another stay of the same state", () => {
  // The update left this state and came back since, so the pointer says
  // nothing about where it is now, though the step is within the state's run.
  it("is not restored", () => {
    persistStep("integration-tests", "ProductAnalyzed", "ProductAnalyzed#1");
    renderTab(makeUpdate());

    expect(screen.queryByTestId("step-integration-tests")).not.toBeInTheDocument();
    expect(screen.getByTestId("step-description-instruction")).toBeInTheDocument();
  });
});

describe("a step pointer within the current state's run", () => {
  it("is still honoured under ProductAnalyzed", () => {
    persistStep("integration-tests");
    renderTab(makeUpdate());

    expect(screen.getByTestId("step-integration-tests")).toBeInTheDocument();
  });

  it("is still honoured under Staging", () => {
    persistStep("validate", "Staging");
    renderTab(makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"] }));

    expect(screen.getByTestId("step-validate")).toBeInTheDocument();
  });
});

describe("Proceed from Files Analysis, once the product analysis has run", () => {
  const filesAnalysis = () => makeUpdate({ lifecycleState: "PRAnalyzed", promoteStages: ["ProductAnalyzed"] });
  const IGNORED = ["repository/conf/carbon.xml", "repository/conf/deployment.toml"];

  it("goes straight on when the product analysis ignored no files", async () => {
    renderTab(filesAnalysis());

    await userEvent.click(forwardButton());

    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("ProductAnalyzed"));
  });

  it("lists the files the product analysis ignored, and asks before going on", async () => {
    state.ignoredFiles = IGNORED;
    renderTab(filesAnalysis());

    await userEvent.click(forwardButton());

    expect(await screen.findByText("Ignored Files")).toBeInTheDocument();
    for (const file of IGNORED) expect(screen.getByText(file)).toBeInTheDocument();
    expect(state.transition).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Acknowledge and Proceed" }));

    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("ProductAnalyzed"));
  });

  it("does not go on when the ignored files are not acknowledged", async () => {
    state.ignoredFiles = IGNORED;
    renderTab(filesAnalysis());
    await userEvent.click(forwardButton());
    await screen.findByText("Ignored Files");

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    await vi.waitFor(() => expect(screen.queryByText("Ignored Files")).not.toBeInTheDocument());
    expect(state.transition).not.toHaveBeenCalled();
  });

  it("asks about unanalysed changes first, and the ignored files second", async () => {
    state.ignoredFiles = IGNORED;
    renderTab(filesAnalysis());
    await userEvent.click(screen.getByRole("button", { name: "Leave changes unanalysed" }));

    await userEvent.click(forwardButton());
    await userEvent.click(await screen.findByRole("button", { name: "Proceed Anyway" }));

    expect(await screen.findByText("Ignored Files")).toBeInTheDocument();
    expect(state.transition).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Acknowledge and Proceed" }));
    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledTimes(1));
  });
});

describe("unsaved description rows", () => {
  const SAVE_FIRST = "Save your description and instruction changes before proceeding.";

  it("hold Description and Instruction's Next until they are saved", async () => {
    renderTab(makeUpdate());
    expect(forwardButton()).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: "Leave rows unsaved" }));

    expect(forwardButton()).toBeDisabled();
    expect(screen.getByText(SAVE_FIRST)).toBeInTheDocument();
  });

  it("hold Validate's Proceed until they are saved", async () => {
    persistStep("validate", "Staging");
    renderTab(makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"] }));

    await userEvent.click(screen.getByRole("button", { name: "Leave rows unsaved" }));

    expect(forwardButton()).toBeDisabled();
    expect(screen.getByText(SAVE_FIRST)).toBeInTheDocument();
  });
});

describe("descriptions on the way out of a state", () => {
  it("are required by Description and Instruction's own Next", () => {
    renderTab(makeUpdate({ products: [COMPLETE, UNDESCRIBED] }));

    expect(forwardButton()).toBeDisabled();
  });

  // A product can be added, or lose its description, after the description
  // step was passed.
  it("are re-checked by Integration Tests' Proceed (ProductAnalyzed → StagingRequested)", () => {
    persistStep("integration-tests");
    renderTab(makeUpdate({ products: [COMPLETE, UNDESCRIBED] }));

    expect(forwardButton()).toBeDisabled();
    expect(screen.getByText(/Every product needs a description and instruction/)).toBeInTheDocument();
  });

  it("are re-checked by Validate's Proceed at Staging", () => {
    persistStep("validate", "Staging");
    renderTab(
      makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"], products: [COMPLETE, UNDESCRIBED] }),
    );

    expect(forwardButton()).toBeDisabled();
  });

  it("let Integration Tests promote once every product is described", async () => {
    persistStep("integration-tests");
    renderTab(makeUpdate());

    await userEvent.click(forwardButton());

    expect(state.transition).toHaveBeenCalledWith("StagingRequested");
  });

  it("aren't asked for again at WaitingFileApproval, where only the files are approved", async () => {
    state.additionalFileOperations = [{ file: "repository/components/dropins/a.jar", operation: "Added" }];
    state.isProductLead = true;
    renderTab(
      makeUpdate({ lifecycleState: "WaitingFileApproval", promoteStages: ["UATStaging"], products: [UNDESCRIBED] }),
    );

    await userEvent.click(forwardButton());

    expect(state.transition).toHaveBeenCalledWith("UATStaging");
  });
});

describe("demote buttons", () => {
  const demoteButton = (name: string) => screen.queryByRole("button", { name });

  it("offers a hotfix the same Demote to PRAnalyzed as any other update on Description and Instruction", () => {
    renderTab(makeUpdate({ isHotfix: true }));

    expect(demoteButton("Demote to PRAnalyzed")).toBeInTheDocument();
    expect(demoteButton("Demote to Development")).not.toBeInTheDocument();
  });

  it("leaves a UATStaging update's Demote to Testing to an admin", () => {
    renderTab(makeUpdate({ lifecycleState: "UATStaging", promoteStages: [] }));
    expect(demoteButton("Demote to Testing")).not.toBeInTheDocument();
  });

  it("shows an admin a UATStaging update's Demote to Testing", () => {
    state.isAdmin = true;
    renderTab(makeUpdate({ lifecycleState: "UATStaging", promoteStages: [] }));

    expect(demoteButton("Demote to Testing")).toBeInTheDocument();
  });
});

// The backend rejects a demote out of PRAnalyzed while the promotion after a
// PR analysis is pending, as the product analysis would undo it.
describe("Files Analysis in PRAnalyzed while the promotion is pending", () => {
  const filesAnalysis = (praPromotionPending: boolean) =>
    makeUpdate({ lifecycleState: "PRAnalyzed", promoteStages: ["ProductAnalyzed"], praStatus: "COMPLETED", praPromotionPending });
  const demoteButton = () => screen.getByRole("button", { name: "Demote to Development" });

  it("disables Demote to Development and Proceed, and says why", () => {
    renderTab(filesAnalysis(true));

    expect(demoteButton()).toBeDisabled();
    expect(forwardButton()).toBeDisabled();
    expect(screen.getByText("Product analysis is running. Wait for it to finish.")).toBeInTheDocument();
  });

  it("enables them as before once no promotion is pending", async () => {
    renderTab(filesAnalysis(false));

    expect(demoteButton()).toBeEnabled();
    expect(forwardButton()).toBeEnabled();
    expect(screen.queryByText("Product analysis is running. Wait for it to finish.")).not.toBeInTheDocument();

    await userEvent.click(demoteButton());

    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("Development"));
  });

  it("disables Proceed but keeps Demote to Development when the product analysis failed and the demote did too", () => {
    renderTab({ ...filesAnalysis(false), paError: "Product analysis failed: Files API unavailable" });

    expect(demoteButton()).toBeEnabled();
    expect(forwardButton()).toBeDisabled();
    expect(screen.getByText("The product analysis failed. Run Analyze again.")).toBeInTheDocument();
  });

  it("shows the backend's message when the demote is rejected anyway", async () => {
    state.transition.mockRejectedValueOnce(new Error("The update is being promoted to PRAnalyzed after its PR analysis"));
    renderTab(filesAnalysis(false));

    await userEvent.click(demoteButton());

    await vi.waitFor(() =>
      expect(state.showError).toHaveBeenCalledWith(
        expect.stringContaining("The update is being promoted to PRAnalyzed after its PR analysis"),
      ),
    );
  });
});

describe("a Cloud Support update", () => {
  const cloud = (lifecycleState: string) => makeUpdate({ lifecycle: "CloudSupportLifecycle", lifecycleState });
  const proceedButton = () => screen.queryByRole("button", { name: "Proceed" });

  it("proceeds from Development", () => {
    renderTab(cloud("Development"));

    expect(proceedButton()).toBeInTheDocument();
  });

  it("has nothing to proceed to once it is Completed", () => {
    renderTab(cloud("Completed"));

    expect(proceedButton()).not.toBeInTheDocument();
    expect(screen.getByText("All states completed.")).toBeInTheDocument();
  });

  it("has nothing to proceed to while it is on hold, and says it is on hold", () => {
    renderTab(cloud("OnHold"));

    expect(proceedButton()).not.toBeInTheDocument();
    expect(screen.getByText("This update is on hold.")).toBeInTheDocument();
    expect(screen.queryByText("All states completed.")).not.toBeInTheDocument();
  });
});

describe("a step with no usable next lifecycle state", () => {
  it("says why Proceed is disabled when the backend sends none", () => {
    persistStep("integration-tests");
    renderTab(makeUpdate({ promoteStages: [] }));

    expect(forwardButton()).toBeDisabled();
    expect(screen.getByText(/didn't provide a usable next lifecycle state/)).toBeInTheDocument();
  });

  it("says why Proceed is disabled when the backend sends a state it doesn't know", () => {
    persistStep("integration-tests");
    renderTab(makeUpdate({ promoteStages: ["SomeFutureState"] }));

    expect(forwardButton()).toBeDisabled();
    expect(screen.getByText(/didn't provide a usable next lifecycle state/)).toBeInTheDocument();
  });
});

describe("the Testing step's demote while it waits", () => {
  const demoteButton = () => screen.queryByRole("button", { name: "Demote to Development" });

  it("offers none while staging is being requested", () => {
    renderTab(makeUpdate({ lifecycleState: "StagingRequested", promoteStages: [] }));

    expect(screen.getByTestId("step-testing")).toBeInTheDocument();
    expect(demoteButton()).not.toBeInTheDocument();
  });

  it("offers none to a hotfix while its test environment is being requested", () => {
    renderTab(makeUpdate({ lifecycleState: "TestingEnvironmentRequested", isHotfix: true, promoteStages: [] }));

    expect(demoteButton()).not.toBeInTheDocument();
  });

  it("is there once the update is at Staging", () => {
    renderTab(makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"] }));

    expect(demoteButton()).toBeInTheDocument();
  });
});

describe("clicking an earlier step in the stepper", () => {
  const staging = (overrides: Partial<UmtUpdateSummary> = {}) =>
    makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"], ...overrides });
  // A shut step is a disabled button, so only an enabled one can be clicked.
  const stepButton = (name: string) =>
    screen.queryAllByRole("button", { name }).find((button) => button.getAttribute("aria-disabled") !== "true") ??
    null;

  it("opens Description and Instruction for editing in Staging, without a lifecycle change", async () => {
    renderTab(staging());

    await userEvent.click(stepButton("Description and Instruction")!);

    expect(screen.getByTestId("step-description-instruction")).toBeInTheDocument();
    expect(screen.queryByTestId("step-testing")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Next|Proceed)$/ })).not.toBeInTheDocument();
    expect(state.transition).not.toHaveBeenCalled();
  });

  it("returns to the update's step from Back", async () => {
    renderTab(staging());
    await userEvent.click(stepButton("Description and Instruction")!);

    await userEvent.click(screen.getByRole("button", { name: "Back to Testing" }));

    expect(screen.getByTestId("step-testing")).toBeInTheDocument();
    expect(forwardButton()).toBeInTheDocument();
  });

  it("opens Security Advisory for editing in Staging", async () => {
    renderTab(staging({ lifecycle: "SecurityUpdateLifecycle" }));

    await userEvent.click(stepButton("Security Advisory")!);

    expect(screen.getByTestId("step-security-advisory")).toBeInTheDocument();
  });

  it("shuts every earlier step while staging is being set up, and says why", async () => {
    renderTab(makeUpdate({ lifecycle: "SecurityUpdateLifecycle", lifecycleState: "StagingRequested", promoteStages: [] }));

    for (const name of ["Files Analysis", "Description and Instruction", "Security Advisory", "Integration Tests"]) {
      expect(stepButton(name)).not.toBeInTheDocument();
    }
    await userEvent.hover(screen.getByText("Integration Tests"));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Earlier steps can't be changed while staging is being set up.",
    );
  });

  it("asks before leaving an opened step with unsaved changes", async () => {
    renderTab(staging());
    await userEvent.click(stepButton("Integration Tests")!);
    await userEvent.click(screen.getByRole("button", { name: "Leave test PRs unsaved" }));

    await userEvent.click(screen.getByRole("button", { name: "Back to Testing" }));
    const dialog = await screen.findByRole("dialog", { name: "Unsaved Changes" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.getByTestId("step-integration-tests")).toBeInTheDocument();

    await userEvent.click(await screen.findByRole("button", { name: "Back to Testing" }));
    await userEvent.click(
      within(await screen.findByRole("dialog", { name: "Unsaved Changes" })).getByRole("button", {
        name: "Discard Changes",
      }),
    );
    expect(screen.getByTestId("step-testing")).toBeInTheDocument();
  });

  it("asks before leaving Testing with unsaved test results", async () => {
    renderTab(staging());
    await userEvent.click(screen.getByRole("button", { name: "Leave results unsaved" }));

    await userEvent.click(stepButton("Description and Instruction")!);

    expect(await screen.findByRole("dialog", { name: "Unsaved Changes" })).toBeInTheDocument();
    expect(screen.getByTestId("step-testing")).toBeInTheDocument();
  });

  it("asks about unsaved changes before offering the demotion", async () => {
    renderTab(staging());
    await userEvent.click(stepButton("Description and Instruction")!);
    await userEvent.click(screen.getByRole("button", { name: "Leave rows unsaved" }));

    await userEvent.click(stepButton("Files Analysis")!);
    const unsaved = await screen.findByRole("dialog", { name: "Unsaved Changes" });
    expect(screen.queryByRole("dialog", { name: "Demote to Development?" })).not.toBeInTheDocument();
    await userEvent.click(within(unsaved).getByRole("button", { name: "Discard Changes" }));

    expect(await screen.findByRole("dialog", { name: "Demote to Development?" })).toBeInTheDocument();
    expect(state.transition).not.toHaveBeenCalled();
  });

  it("drops an open demotion when the update moves elsewhere, so it doesn't come back", async () => {
    const { rerender } = renderTab(makeUpdate());
    await userEvent.click(stepButton("Files Analysis")!);
    await screen.findByRole("dialog", { name: "Demote to PRAnalyzed?" });

    rerender(<UmtUpdateEditTab id="42" update={makeUpdate({ lifecycleState: "StagingRequested", promoteStages: [] })} />);
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    rerender(<UmtUpdateEditTab id="42" update={staging()} />);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves back within the run of steps the state spans", async () => {
    persistStep("validate", "Staging");
    renderTab(staging());

    await userEvent.click(stepButton("Testing")!);

    expect(screen.getByTestId("step-testing")).toBeInTheDocument();
    expect(state.transition).not.toHaveBeenCalled();
  });

  it("asks before demoting a Staging update through DemoteStagingRequested to reach Files Analysis", async () => {
    renderTab(staging());

    await userEvent.click(stepButton("Files Analysis")!);
    const dialog = await screen.findByRole("dialog", { name: "Demote to Development?" });
    expect(state.transition).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Demote to Development" }));

    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("DemoteStagingRequested"));
  });

  it("asks before demoting a ProductAnalyzed update to PRAnalyzed to reach Files Analysis", async () => {
    renderTab(makeUpdate());

    await userEvent.click(stepButton("Files Analysis")!);
    const dialog = await screen.findByRole("dialog", { name: "Demote to PRAnalyzed?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Demote to PRAnalyzed" }));

    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("PRAnalyzed"));
  });

  it("never opens a later step, and says how to reach it", async () => {
    renderTab(staging());

    expect(stepButton("Validate")).not.toBeInTheDocument();
    expect(stepButton("Verifying")).not.toBeInTheDocument();
    await userEvent.hover(screen.getByText("Verifying"));

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Complete the steps before this one to reach it.");
  });

  it("opens nothing while the update is locked mid-demotion", () => {
    renderTab(makeUpdate({ lifecycleState: "DemoteStagingRequested", promoteStages: [] }));

    expect(stepButton("Files Analysis")).not.toBeInTheDocument();
    expect(stepButton("Description and Instruction")).not.toBeInTheDocument();
  });

  it("opens nothing in UAT", () => {
    state.isAdmin = true;
    renderTab(makeUpdate({ lifecycleState: "UAT", promoteStages: [] }));

    expect(stepButton("Description and Instruction")).not.toBeInTheDocument();
    expect(stepButton("Testing")).not.toBeInTheDocument();
  });
});

// Moving an update out of UATStaging is an admin's move, and the only way
// back is to Staging.
describe("clicking an earlier step in UATStaging", () => {
  const uatStaging = () => makeUpdate({ lifecycleState: "UATStaging", promoteStages: [] });
  // A shut step is a disabled button, so only an enabled one can be clicked.
  const stepButton = (name: string) =>
    screen.queryAllByRole("button", { name }).find((button) => button.getAttribute("aria-disabled") !== "true") ??
    null;

  it("tells anyone but an admin why the steps can't be opened", async () => {
    renderTab(uatStaging());

    expect(stepButton("Description and Instruction")).not.toBeInTheDocument();
    await userEvent.hover(screen.getByText("Description and Instruction"));

    expect(await screen.findByRole("tooltip")).toHaveTextContent("Only an admin can move this update back to Staging.");
  });

  it("asks an admin, demotes to Staging, then opens the clicked step for editing", async () => {
    state.isAdmin = true;
    const { rerender } = renderTab(uatStaging());

    await userEvent.click(stepButton("Integration Tests")!);
    const dialog = await screen.findByRole("dialog", { name: "Demote to Testing?" });
    expect(dialog).toHaveTextContent("Integration Tests then opens for editing.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Demote to Testing" }));
    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("Staging"));

    rerender(<UmtUpdateEditTab id="42" update={makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"] })} />);

    expect(await screen.findByTestId("step-integration-tests")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to Testing" })).toBeInTheDocument();
  });

  it("opens the clicked step as soon as Staging shows, before the demotion finishes", async () => {
    state.isAdmin = true;
    state.transition.mockImplementationOnce(() => new Promise(() => {}));
    const { rerender } = renderTab(uatStaging());
    await userEvent.click(stepButton("Integration Tests")!);
    await userEvent.click(
      within(await screen.findByRole("dialog", { name: "Demote to Testing?" })).getByRole("button", {
        name: "Demote to Testing",
      }),
    );

    rerender(<UmtUpdateEditTab id="42" update={makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"] })} />);

    expect(await screen.findByTestId("step-integration-tests")).toBeInTheDocument();
  });

  it("lands an admin on Testing after demoting to reach Validate", async () => {
    state.isAdmin = true;
    const { rerender } = renderTab(uatStaging());

    await userEvent.click(stepButton("Validate")!);
    const dialog = await screen.findByRole("dialog", { name: "Demote to Testing?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Demote to Testing" }));
    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("Staging"));

    rerender(<UmtUpdateEditTab id="42" update={makeUpdate({ lifecycleState: "Staging", promoteStages: ["UATStaging"] })} />);

    expect(await screen.findByTestId("step-testing")).toBeInTheDocument();
  });

  it("demotes nothing when the admin cancels", async () => {
    state.isAdmin = true;
    renderTab(uatStaging());

    await userEvent.click(stepButton("Description and Instruction")!);
    await userEvent.click(
      within(await screen.findByRole("dialog", { name: "Demote to Testing?" })).getByRole("button", { name: "Cancel" }),
    );

    expect(state.transition).not.toHaveBeenCalled();
  });
});

// Once a hotfix's testing environment exists, only its Test PRs can change and
// Files Analysis is reached by demoting. Nothing changes while the environment
// is being created.
describe("clicking an earlier step on a hotfix", () => {
  const hotfix = (lifecycleState: UmtUpdateSummary["lifecycleState"]) =>
    makeUpdate({ isHotfix: true, lifecycle: "HotFixLifecycle", lifecycleState, promoteStages: [] });
  // A shut step is a disabled button, so only an enabled one can be clicked.
  const stepButton = (name: string) =>
    screen.queryAllByRole("button", { name }).find((button) => button.getAttribute("aria-disabled") !== "true") ??
    null;

  it("opens Integration Tests for editing once the testing environment is up, without a lifecycle change", async () => {
    renderTab(hotfix("TestingEnvironmentCreated"));

    await userEvent.click(stepButton("Integration Tests")!);
    expect(screen.getByTestId("step-integration-tests")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Back to Testing" }));

    expect(screen.getByTestId("step-hotfix-release")).toBeInTheDocument();
    expect(state.transition).not.toHaveBeenCalled();
  });

  it("does the same when the testing environment failed", async () => {
    renderTab(hotfix("TestingEnvironmentFailed"));

    await userEvent.click(stepButton("Integration Tests")!);

    expect(screen.getByTestId("step-integration-tests")).toBeInTheDocument();
  });

  it("keeps Description and Instruction shut once the testing environment is requested, and says why", async () => {
    renderTab(hotfix("TestingEnvironmentCreated"));

    expect(stepButton("Description and Instruction")).not.toBeInTheDocument();
    await userEvent.hover(screen.getByText("Description and Instruction"));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Descriptions and instructions can't be changed once the testing environment is requested.",
    );
  });

  it("demotes to Development to reach Files Analysis", async () => {
    renderTab(hotfix("TestingEnvironmentCreated"));

    await userEvent.click(stepButton("Files Analysis")!);
    const dialog = await screen.findByRole("dialog", { name: "Demote to Development?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Demote to Development" }));

    await vi.waitFor(() => expect(state.transition).toHaveBeenCalledWith("Development"));
  });

  it("shuts every earlier step while the testing environment is being created, and says why", async () => {
    renderTab(hotfix("TestingEnvironmentRequested"));

    for (const name of ["Files Analysis", "Description and Instruction", "Integration Tests"]) {
      expect(stepButton(name)).not.toBeInTheDocument();
    }
    await userEvent.hover(screen.getByText("Description and Instruction"));

    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Earlier steps can't be changed while the testing environment is being created.",
    );
  });
});
