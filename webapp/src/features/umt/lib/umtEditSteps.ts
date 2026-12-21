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

import { isUmtPrAnalysisRunning, type UmtLifecycle, type UmtLifecycleState } from "../api/umtTypes";
import type { UmtPullRequestAnalysis, UmtUpdateSummary } from "../api/umtUpdates";

export type UmtEditStepId =
  | "files-analysis"
  | "description-instruction"
  | "security-advisory"
  | "integration-tests"
  | "testing"
  | "validate"
  | "file-approval"
  | "verifying"
  | "completed"
  | "cloud-development"
  | "cloud-released";

export interface UmtEditStepDefinition {
  id: UmtEditStepId;
  label: string;
  // True only for the steps whose Proceed action is real, wired-up
  // behavior in this pass (File Approval, Cloud Support's Development step,
  // Files Analysis, Description and Instruction, Security Advisory,
  // Integration Tests, and Testing). Every other step is a placeholder
  // pending its own future implementation.
  proceedWired: boolean;
  // True only for a step whose own Proceed action is a local-only advance to
  // the next step in the array (no backend call) rather than a real
  // lifecycle transition — needed because some adjacent steps share one
  // backend lifecycleState value (see LIFECYCLE_STATE_TO_STEP below).
  // Meaningful only when proceedWired is also true; inert otherwise.
  advancesLocallyToNextStep?: boolean;
}

const NORMAL_STEPS_BASE: UmtEditStepDefinition[] = [
  { id: "files-analysis", label: "Files Analysis", proceedWired: true },
  {
    id: "description-instruction",
    label: "Description and Instruction",
    proceedWired: true,
    advancesLocallyToNextStep: true,
  },
  { id: "integration-tests", label: "Integration Tests", proceedWired: true },
  { id: "testing", label: "Testing", proceedWired: true, advancesLocallyToNextStep: true },
  // advancesLocallyToNextStep is computed below, in computeUmtEditSteps: it
  // depends on whether File Approval ends up in the list, not on lifecycle
  // alone.
  { id: "validate", label: "Validate", proceedWired: true },
  // Never a local-advance step: Released opens the Complete Update dialog,
  // and every other verifying-family state (UATStaging/UAT/UATRequested/
  // OnHold) has no real forward action in this pass, so Proceed stays
  // disabled with an explanation for them instead.
  { id: "verifying", label: "Verifying", proceedWired: true },
  { id: "completed", label: "Completed", proceedWired: false },
];

const SECURITY_ADVISORY_STEP: UmtEditStepDefinition = {
  id: "security-advisory",
  label: "Security Advisory",
  proceedWired: true,
  advancesLocallyToNextStep: true,
};

const FILE_APPROVAL_STEP: UmtEditStepDefinition = {
  id: "file-approval",
  label: "File Approval",
  proceedWired: true,
};

const CLOUD_SUPPORT_STEPS: UmtEditStepDefinition[] = [
  { id: "cloud-development", label: "Development", proceedWired: true },
  { id: "cloud-released", label: "Released", proceedWired: false },
];

// Cloud Support replaces the whole stepper with its own 2-step flow. A
// security update inserts Security Advisory right after Description and
// Instruction; an update with unreviewed additional files (from PR analysis,
// or already `WaitingFileApproval`) inserts File Approval right before
// Verifying. Both insertions can apply independently of each other.
export function computeUmtEditSteps(
  lifecycle: UmtLifecycle | null | undefined,
  hasAdditionalFileOperations: boolean,
): UmtEditStepDefinition[] {
  if (lifecycle === "CloudSupportLifecycle") {
    return CLOUD_SUPPORT_STEPS.map((step) => ({ ...step }));
  }

  const steps = NORMAL_STEPS_BASE.map((step) => ({ ...step }));

  if (lifecycle === "SecurityUpdateLifecycle") {
    const descriptionIndex = steps.findIndex((step) => step.id === "description-instruction");
    steps.splice(descriptionIndex + 1, 0, { ...SECURITY_ADVISORY_STEP });
  }

  if (hasAdditionalFileOperations) {
    const verifyingIndex = steps.findIndex((step) => step.id === "verifying");
    steps.splice(verifyingIndex, 0, { ...FILE_APPROVAL_STEP });
  }

  // Validate is the last step of the shared Staging-state run (see
  // LIFECYCLE_STATE_TO_STEP's comment) only when File Approval isn't ahead of
  // it, i.e. only when `!hasAdditionalFileOperations`. Unlike every other
  // advancesLocallyToNextStep step, this can't be a static per-lifecycle
  // flag: whether File Approval is present depends on this specific update's
  // PR-analysis result, not its lifecycle alone.
  const validateStep = steps.find((step) => step.id === "validate");
  if (validateStep) {
    validateStep.advancesLocallyToNextStep = steps.some((step) => step.id === "file-approval");
  }

  return steps;
}

// (additionalFileOperations?.length ?? 0) > 0 OR lifecycleState is already
// WaitingFileApproval — the latter forces the File Approval step into the
// list even before/without a fresh PR-analysis result.
export function umtHasAdditionalFileOperations(
  pullRequestAnalysis: UmtPullRequestAnalysis | null | undefined,
  lifecycleState: UmtLifecycleState | null | undefined,
): boolean {
  return (
    (pullRequestAnalysis?.additionalFileOperations?.length ?? 0) > 0 ||
    lifecycleState === "WaitingFileApproval"
  );
}

// Backend lifecycleState -> step id, for the normal/security workflows.
// ProductAnalyzed and the Staging-state family each cover a run of several
// steps that share one backend state (Description-and-Instruction, and for
// SecurityUpdateLifecycle updates also Security Advisory, both under
// ProductAnalyzed before Integration Tests; Testing/Validate under the
// Staging family); each ambiguous state defaults to the first step of its
// run, then the shell (UmtUpdateEditTab.tsx) tracks a local, non-persisted
// step-position override to move within it — every step but the last in the
// run only advances that local override (advancesLocallyToNextStep), and the
// real backend transition fires only once the LAST step in the run
// (Integration Tests for the ProductAnalyzed run; Validate, for the Staging
// run — unless File Approval is also present, in which case File Approval is
// the true last step and Validate is local-only too, see
// computeUmtEditSteps) has its own Proceed clicked. Validate has no entry in
// this map, same as Integration Tests and Security Advisory: it's only ever
// reached via the local override from Testing's Proceed, never restored
// directly from a backend lifecycleState on reload.
// TestingEnvironmentRequested/Created/Failed all map to "testing" so the step
// doesn't get stuck at its default. So does DemoteStagingRequested — the update
// is still on its way out of Staging, and the Edit tab shows it locked there.
// Development and PRAnalyzed both map to "files-analysis": the step shows the
// PR analysis in Development, and the PR analysis followed by the product
// analysis in PRAnalyzed.
const LIFECYCLE_STATE_TO_STEP: Partial<Record<UmtLifecycleState, UmtEditStepId>> = {
  Development: "files-analysis",
  PRAnalyzed: "files-analysis",
  ProductAnalyzed: "description-instruction",
  TestingEnvironmentRequested: "testing",
  TestingEnvironmentCreated: "testing",
  TestingEnvironmentFailed: "testing",
  StagingRequested: "testing",
  Staging: "testing",
  DemoteStagingRequested: "testing",
  WaitingFileApproval: "file-approval",
  Released: "verifying",
  UATStaging: "verifying",
  UAT: "verifying",
  UATRequested: "verifying",
  OnHold: "verifying",
  Completed: "completed",
};

// The Files Analysis step is in its second phase, the product analysis shown
// below the PR analysis, only in PRAnalyzed. Everything that depends on that
// phase (the product analysis, the shared step actions, the locked PR block,
// the demote button) reads it from here so they always agree.
export function isFilesAnalysisPrAnalyzed(lifecycleState: string | null | undefined): boolean {
  return lifecycleState === "PRAnalyzed";
}

// The product analysis exists once the update is in PRAnalyzed and the run
// that promoted it there has finished. Until then the update reaches
// PRAnalyzed with the product analysis still running.
export function isFilesAnalysisProductAnalysisReady(
  update: Pick<UmtUpdateSummary, "lifecycleState" | "praStatus" | "praPromotionPending">,
): boolean {
  return isFilesAnalysisPrAnalyzed(update.lifecycleState) && !isUmtPrAnalysisRunning(update);
}

// Development is the only state whose step proceeds, to Released. Completed
// and OnHold sit past it with nothing to proceed to, so they land on the final
// step, which has no Proceed, rather than on Development's.
const CLOUD_SUPPORT_STATE_TO_STEP: Partial<Record<UmtLifecycleState, UmtEditStepId>> = {
  Development: "cloud-development",
  Released: "cloud-released",
  Completed: "cloud-released",
  OnHold: "cloud-released",
};

export function umtActiveStepId(
  lifecycleState: UmtLifecycleState | null | undefined,
  steps: UmtEditStepDefinition[],
): UmtEditStepId {
  const isCloudSupport = steps.some((step) => step.id === "cloud-development");
  const table = isCloudSupport ? CLOUD_SUPPORT_STATE_TO_STEP : LIFECYCLE_STATE_TO_STEP;
  const fallback: UmtEditStepId = isCloudSupport ? "cloud-development" : "files-analysis";

  const mapped = lifecycleState ? table[lifecycleState] : undefined;
  if (mapped && steps.some((step) => step.id === mapped)) return mapped;
  return fallback;
}

export function umtActiveStepIndex(
  lifecycleState: UmtLifecycleState | null | undefined,
  steps: UmtEditStepDefinition[],
): number {
  const activeId = umtActiveStepId(lifecycleState, steps);
  const index = steps.findIndex((step) => step.id === activeId);
  return index === -1 ? 0 : index;
}

// The run of steps each shared lifecycleState spans (see
// LIFECYCLE_STATE_TO_STEP): the only steps a local override can legitimately
// point at while the update is in that state. File Approval is in Staging's
// run only when the update has one (computeUmtEditSteps). A state with no
// entry spans just its own step. StagingRequested deliberately has none:
// Testing can't move on before Staging.
const LIFECYCLE_STATE_RUNS: Record<string, readonly UmtEditStepId[]> = {
  ProductAnalyzed: ["description-instruction", "security-advisory", "integration-tests"],
  Staging: ["testing", "validate", "file-approval"],
};

// Resolves the Edit tab's displayed step: a persisted `localStepOverride`
// (see UmtUpdateEditTab.tsx) only ever means "further along than the backend
// knows about" — an advancesLocallyToNextStep step moving the pointer ahead
// within the run of steps that share the current lifecycleState. Anything
// else is a pointer left from another state — the update was promoted,
// demoted or reopened elsewhere while this browser kept an older step — and
// the backend position must win: honouring it would put the user on a step
// whose Proceed skips every check between the two.
export function resolveUmtEditActiveIndex(
  steps: UmtEditStepDefinition[],
  backendActiveIndex: number,
  overrideId: UmtEditStepId | null,
  lifecycleState: string | null | undefined,
): number {
  if (!overrideId) return backendActiveIndex;
  const overrideIndex = steps.findIndex((step) => step.id === overrideId);
  if (overrideIndex === -1 || overrideIndex < backendActiveIndex) return backendActiveIndex;
  const run = (lifecycleState && LIFECYCLE_STATE_RUNS[lifecycleState]) || [];
  if (!run.includes(overrideId)) return backendActiveIndex;
  return overrideIndex;
}

// What clicking an earlier step in the stepper does:
// - "move": the step is in the current state's run, so the step pointer moves back to it.
// - "edit": the step opens for editing and the update stays in its state.
// - "demote": the step needs an earlier state, so the user is asked to demote.
//   From UATStaging every earlier step needs Staging first.
// - "none": the step can't be opened.
export type UmtStepNavigation = "move" | "edit" | "demote" | "none";

// The earlier steps that can be opened for editing in each state past
// ProductAnalyzed. In Staging the descriptions, instructions, advisories and
// Test PRs can all change; once a hotfix's testing environment exists, only
// its Test PRs can. Nothing changes while staging or a testing environment is
// being set up.
const STEPS_EDITABLE_IN_STATE: Partial<Record<UmtLifecycleState, readonly UmtEditStepId[]>> = {
  Staging: ["description-instruction", "security-advisory", "integration-tests"],
  TestingEnvironmentCreated: ["integration-tests"],
  TestingEnvironmentFailed: ["integration-tests"],
};

// The states from which Files Analysis is reached by demoting.
const FILES_ANALYSIS_DEMOTE_STATES: readonly UmtLifecycleState[] = [
  "ProductAnalyzed",
  "Staging",
  "TestingEnvironmentCreated",
  "TestingEnvironmentFailed",
];

export function umtStepEditableInState(stepId: UmtEditStepId, lifecycleState: string | null | undefined): boolean {
  return Boolean(lifecycleState && STEPS_EDITABLE_IN_STATE[lifecycleState as UmtLifecycleState]?.includes(stepId));
}

// Why an earlier step that can't be opened in this state stays shut.
export function umtShutStepReason(
  stepId: UmtEditStepId,
  lifecycleState: string | null | undefined,
): string | undefined {
  if (lifecycleState === "StagingRequested") return "Earlier steps can't be changed while staging is being set up.";
  if (lifecycleState === "TestingEnvironmentRequested") {
    return "Earlier steps can't be changed while the testing environment is being created.";
  }
  if (
    stepId === "description-instruction" &&
    (lifecycleState === "TestingEnvironmentCreated" || lifecycleState === "TestingEnvironmentFailed")
  ) {
    return "Descriptions and instructions can't be changed once the testing environment is requested.";
  }
  return undefined;
}

export function umtStepNavigation(
  steps: UmtEditStepDefinition[],
  stepIndex: number,
  activeIndex: number,
  lifecycleState: string | null | undefined,
): UmtStepNavigation {
  const step = steps[stepIndex];
  if (!step || !lifecycleState || stepIndex >= activeIndex) return "none";
  if (steps.some((s) => s.id === "cloud-development")) return "none";
  if (LIFECYCLE_STATE_RUNS[lifecycleState]?.includes(step.id)) return "move";
  if (lifecycleState === "UATStaging") return "demote";
  if (umtStepEditableInState(step.id, lifecycleState)) return "edit";
  if (step.id === "files-analysis" && FILES_ANALYSIS_DEMOTE_STATES.includes(lifecycleState as UmtLifecycleState)) return "demote";
  return "none";
}

// Whether a step's Proceed needs every product to have a description and
// instruction. Not only the Description and Instruction step itself: a
// product can be added, or lose its description, after that step was passed,
// and the backend checks descriptions on no transition. So every later step
// that fires — or leads straight into — the move out of its lifecycleState
// checks again: Integration Tests (ProductAnalyzed → StagingRequested),
// Validate, which hosts the same description form, and File Approval at
// Staging (Staging → UATStaging). At WaitingFileApproval only the files are
// being approved.
export function umtStepRequiresDescriptions(
  stepId: UmtEditStepId,
  lifecycleState: string | null | undefined,
): boolean {
  switch (stepId) {
    case "description-instruction":
    case "integration-tests":
    case "validate":
      return true;
    case "file-approval":
      return lifecycleState !== "WaitingFileApproval";
    default:
      return false;
  }
}
