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

import { useEffect, useState } from "react";
import { Alert, Box, Button, Stack, Typography } from "@wso2/oxygen-ui";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { UmtLifecycleState } from "../../api/umtTypes";
import type { UmtUpdateSummary } from "../../api/umtUpdates";
import { useUmtGate } from "../../api/useUmtGate";
import { useUmtHotfixTestStatus, useUmtReleaseHotfix } from "../../api/useUmtHotfixRelease";
import { useUmtLifecycleTransition } from "../../api/useUmtLifecycleTransition";
import { useUmtProductAnalysis, useUmtPullRequestAnalysis } from "../../api/useUmtUpdateViewData";
import {
  computeUmtEditSteps,
  isFilesAnalysisPrAnalyzed,
  isFilesAnalysisProductAnalysisReady,
  resolveUmtEditActiveIndex,
  umtActiveStepIndex,
  umtHasAdditionalFileOperations,
  umtShutStepReason,
  umtStepEditableInState,
  umtStepNavigation,
  umtStepRequiresDescriptions,
  type UmtEditStepId,
  type UmtStepNavigation,
} from "../../lib/umtEditSteps";
import { computeUmtDemoteActions } from "../../lib/umtDemoteActions";
import { umtLifecycle, umtLifecycleState } from "../../lib/umtLifecycleState";
import { readPersistedEditStep, writePersistedEditStep } from "../../lib/umtLocalState";
import { isDescriptionInstructionComplete } from "../../lib/umtDescriptionInstruction";
import { isIntegrationTestsComplete } from "../../lib/umtIntegrationTests";
import { umtHasSecurityAdvisory } from "../../lib/umtSecurityAdvisory";
import { umtCanReleaseHotfix, umtHotfixTestsPassed } from "../../lib/umtHotfixRelease";
import { UMT_UPDATE_LOCKED_MESSAGE, umtIsUpdateLocked } from "../../lib/umtUpdateLock";
import { isTestingComplete, umtTestingBlocker } from "../../lib/umtTesting";
import { useUmtStagingTestResults } from "../../api/useUmtTesting";
import { useUmtLifecycleHistory } from "../../api/useUmtLifecycleHistory";
import UmtEditStepActions from "./UmtEditStepActions";
import UmtEditStepPlaceholder from "./UmtEditStepPlaceholder";
import UmtEditStepper from "./UmtEditStepper";
import UmtIgnoredFilesDialog from "./UmtIgnoredFilesDialog";
import UmtStepConfirmDialog from "./UmtStepConfirmDialog";
import UmtUnanalyzedChangesDialog from "./UmtUnanalyzedChangesDialog";
import UmtDescriptionInstructionStep from "./description-instruction/UmtDescriptionInstructionStep";
import UmtFileApprovalStep from "./file-approval/UmtFileApprovalStep";
import UmtFilesAnalysisStep from "./files-analysis/UmtFilesAnalysisStep";
import UmtHotfixReleaseReasonDialog from "./hotfix-release/UmtHotfixReleaseReasonDialog";
import UmtHotfixReleaseStep from "./hotfix-release/UmtHotfixReleaseStep";
import UmtIntegrationTestsStep from "./integration-tests/UmtIntegrationTestsStep";
import UmtSecurityAdvisoryStep from "./security-advisory/UmtSecurityAdvisoryStep";
import UmtTestingStep from "./testing/UmtTestingStep";
import UmtValidateStep from "./validate/UmtValidateStep";
import UmtCompleteUpdateDialog from "./verifying/UmtCompleteUpdateDialog";
import UmtVerifyingStep from "./verifying/UmtVerifyingStep";

export default function UmtUpdateEditTab({
  id,
  update,
}: {
  id: string;
  update: UmtUpdateSummary;
}) {
  const lifecycleState = umtLifecycleState(update.lifecycleState);
  const pullRequestAnalysis = useUmtPullRequestAnalysis(id, lifecycleState);
  const productAnalysis = useUmtProductAnalysis(id, lifecycleState, { alwaysEnabled: true });
  const stagingTestResults = useUmtStagingTestResults(id, lifecycleState);
  const hotfixTestStatus = useUmtHotfixTestStatus(id, update.isHotfix ? update.lifecycleState : null);
  const gate = useUmtGate();
  const transition = useUmtLifecycleTransition(id);
  const releaseHotfix = useUmtReleaseHotfix(id);
  const { showSuccess, showError } = useNotifications();

  const hasFileOps = umtHasAdditionalFileOperations(pullRequestAnalysis.data, lifecycleState);
  const steps = computeUmtEditSteps(umtLifecycle(update.lifecycle), hasFileOps);
  const backendActiveIndex = umtActiveStepIndex(lifecycleState, steps);
  const backendActiveId = steps[backendActiveIndex]?.id;

  // Identifies this particular stay in the current lifecycle state: the
  // lifecycle log gains an entry on every transition, so a demotion followed
  // by a promotion back to the same state still reads as a different stay.
  // Undefined until the log has loaded.
  const lifecycleHistory = useUmtLifecycleHistory(id);
  const lifecycleStay = lifecycleHistory.isSuccess
    ? `${update.lifecycleState ?? ""}#${lifecycleHistory.data.length}`
    : undefined;

  // A small step-position override: some adjacent steps share one backend
  // lifecycleState value (see umtEditSteps.ts), so a step whose Proceed only
  // advances locally (advancesLocallyToNextStep) moves this pointer instead
  // of calling the real transition. Persisted per update id, so a refresh
  // doesn't kick the user back to the backend-derived default (the first of
  // the ambiguous steps). It is stored with the stay it was reached in and
  // restored only within that same stay, so an update that has moved since
  // (even out and back again) opens on its real step. Any change of stay
  // while the page is open clears it too.
  const [localStepOverride, setLocalStepOverride] = useState<UmtEditStepId | null>(null);
  const [overrideStay, setOverrideStay] = useState<string | undefined>(undefined);
  if (lifecycleStay !== undefined && lifecycleStay !== overrideStay) {
    const persisted = overrideStay === undefined ? readPersistedEditStep(id) : null;
    setOverrideStay(lifecycleStay);
    setLocalStepOverride(
      persisted && persisted.stayKey === lifecycleStay ? (persisted.stepId as UmtEditStepId) : null,
    );
  }
  // Persist from an effect, not from the setter: the call sites above and
  // below run during render, and a localStorage write is a side effect render
  // isn't allowed to perform — it re-runs under StrictMode's double-invoke and
  // on any render React replays. Nothing is written before the stored value
  // has been read back, so a slow log load can't clear it first.
  useEffect(() => {
    if (overrideStay === undefined) return;
    writePersistedEditStep(id, localStepOverride ? { stayKey: overrideStay, stepId: localStepOverride } : null);
  }, [id, localStepOverride, overrideStay]);

  const [lastBackendActiveId, setLastBackendActiveId] = useState(backendActiveId);
  if (backendActiveId !== lastBackendActiveId) {
    setLastBackendActiveId(backendActiveId);
    setLocalStepOverride(null);
  }
  // See resolveUmtEditActiveIndex: a persisted override behind the
  // backend-derived step, or outside the run of steps the current
  // lifecycleState spans, is stale (the update moved without this browser's
  // knowledge) and must be discarded rather than honoured. An override for a
  // step not in the list yet (File Approval before the PR analysis loads) is
  // kept until the list settles.
  const activeIndex = resolveUmtEditActiveIndex(steps, backendActiveIndex, localStepOverride, update.lifecycleState);
  const overrideIndex = localStepOverride ? steps.findIndex((step) => step.id === localStepOverride) : -1;
  const isOverrideStale = overrideIndex !== -1 && overrideIndex !== activeIndex;
  if (isOverrideStale) setLocalStepOverride(null);
  const currentStep = steps[activeIndex];

  const [completeDialogOpen, setCompleteDialogOpen] = useState(false);
  const [securityAdvisoryDirty, setSecurityAdvisoryDirty] = useState(false);
  const [isFilesAnalysisDirty, setIsFilesAnalysisDirty] = useState(false);
  const [isUnanalyzedConfirmOpen, setIsUnanalyzedConfirmOpen] = useState(false);
  const [isIgnoredFilesConfirmOpen, setIsIgnoredFilesConfirmOpen] = useState(false);
  const [descriptionDirty, setDescriptionDirty] = useState(false);
  const [integrationTestsDirty, setIntegrationTestsDirty] = useState(false);
  const [testingDirty, setTestingDirty] = useState(false);
  const [isHotfixReasonOpen, setIsHotfixReasonOpen] = useState(false);

  // An earlier step that needs an earlier state is reached by the demotion
  // offered on the step the backend has the update on. Where that demotion is
  // admin-only, other users can't open the step.
  const stepDemote = computeUmtDemoteActions(steps[backendActiveIndex].id, lifecycleState, gate.isAdmin)[0];
  const isAdminOnlyDemote = lifecycleState === "UATStaging" && !stepDemote;
  const navigationFor = (index: number): UmtStepNavigation => {
    if (umtIsUpdateLocked(update.lifecycleState)) return "none";
    const navigation = umtStepNavigation(steps, index, activeIndex, update.lifecycleState);
    return navigation === "demote" && !stepDemote ? "none" : navigation;
  };
  const stepTooltip = (index: number) => {
    if (index > activeIndex) return "Complete the steps before this one to reach it.";
    if (isAdminOnlyDemote && umtStepNavigation(steps, index, activeIndex, update.lifecycleState) === "demote") {
      return "Only an admin can move this update back to Staging.";
    }
    return navigationFor(index) === "none" ? umtShutStepReason(steps[index].id, update.lifecycleState) : undefined;
  };

  // A step opened from the stepper for editing while the update stays on
  // currentStep. Closed once the update leaves the states that allow it.
  const [reopenedStepId, setReopenedStepId] = useState<UmtEditStepId | null>(null);
  // The step to open once a demotion from UATStaging reaches Staging.
  const [openAfterDemote, setOpenAfterDemote] = useState<UmtEditStepId | null>(null);
  if (openAfterDemote && lifecycleState === "Staging") {
    setOpenAfterDemote(null);
    setReopenedStepId(openAfterDemote);
  }
  const reopenedIndex = reopenedStepId ? steps.findIndex((step) => step.id === reopenedStepId) : -1;
  const isReopened = reopenedIndex !== -1 && navigationFor(reopenedIndex) === "edit";
  if (reopenedStepId && !isReopened) setReopenedStepId(null);
  const shownStep = isReopened ? steps[reopenedIndex] : currentStep;

  const isShownStepDirty =
    ((shownStep.id === "description-instruction" || shownStep.id === "validate") && descriptionDirty) ||
    (shownStep.id === "security-advisory" && securityAdvisoryDirty) ||
    (shownStep.id === "integration-tests" && integrationTestsDirty) ||
    (shownStep.id === "testing" && testingDirty);
  // Where the user goes once they agree to drop unsaved changes: a step they
  // clicked, or a demotion from the action bar.
  const [pendingStepIndex, setPendingStepIndex] = useState<number | null>(null);
  const [pendingDemote, setPendingDemote] = useState<{
    target: UmtLifecycleState;
    lifecycleState: typeof lifecycleState;
  } | null>(null);
  const [stepDemoteRequest, setStepDemoteRequest] = useState<{
    index: number;
    lifecycleState: typeof lifecycleState;
  } | null>(null);
  const stepDemoteIndex = stepDemoteRequest?.index ?? null;
  // Closed if the update moves to another state while it is open, so it never
  // confirms a demotion the user wasn't asked about.
  if (
    stepDemoteRequest &&
    (stepDemoteRequest.lifecycleState !== lifecycleState || navigationFor(stepDemoteRequest.index) !== "demote")
  ) {
    setStepDemoteRequest(null);
  }

  // While a step is open for editing, the step the update is on takes the
  // user back to it.
  const isStepClickable = (index: number) =>
    (isReopened && index === activeIndex) || (index !== reopenedIndex && navigationFor(index) !== "none");

  const goToStep = (index: number) => {
    setPendingStepIndex(null);
    const navigation = navigationFor(index);
    if (index === activeIndex) {
      setReopenedStepId(null);
    } else if (navigation === "demote") {
      setStepDemoteRequest({ index, lifecycleState });
    } else if (navigation === "move") {
      setReopenedStepId(null);
      setLocalStepOverride(steps[index].id);
    } else if (navigation === "edit") {
      setReopenedStepId(steps[index].id);
    }
  };

  const handleStepClick = (index: number) => {
    if (isShownStepDirty) {
      setPendingStepIndex(index);
    } else {
      goToStep(index);
    }
  };

  const isFileApproval = currentStep.id === "file-approval";
  const isCloudDevelopment = currentStep.id === "cloud-development";
  const isFilesAnalysis = currentStep.id === "files-analysis";
  // Files Analysis spans Development and PRAnalyzed; the product analysis
  // (and the shared step actions under it) only exists once PRAnalyzed, and
  // only once the run that promoted the update has finished its analysis.
  // Until then the update can't leave PRAnalyzed: the backend rejects a
  // demote while the promotion is pending, as the product analysis would undo it.
  const isFilesAnalysisPrAnalyzedStep = isFilesAnalysis && isFilesAnalysisPrAnalyzed(update.lifecycleState);
  const isProductAnalysis = isFilesAnalysis && isFilesAnalysisProductAnalysisReady(update);
  const isPromotionRunning = isFilesAnalysisPrAnalyzedStep && !isProductAnalysis;
  // A failed demote after a failed product analysis leaves the update in
  // PRAnalyzed with paError and no product analysis to proceed on. Demote or
  // Analyze stay open to recover.
  const isPromotionFailed = isFilesAnalysisPrAnalyzedStep && Boolean(update.paError);
  const isIntegrationTests = currentStep.id === "integration-tests";
  const isSecurityAdvisory = currentStep.id === "security-advisory";
  const isTesting = currentStep.id === "testing";
  const isValidate = currentStep.id === "validate";
  const isVerifying = currentStep.id === "verifying";
  const isReleasedVerifying = isVerifying && lifecycleState === "Released";
  const isTerminal = currentStep.id === "completed" || currentStep.id === "cloud-released";
  // Mid-demotion from Staging nothing here may change: no step body, no
  // Proceed, Back or demote.
  const isLocked = umtIsUpdateLocked(update.lifecycleState);
  // A hotfix's Testing step is its release step: it leaves by its own
  // transitions (released from TestingEnvironmentCreated, or marked created
  // from TestingEnvironmentFailed), never by the regular local advance to
  // Validate.
  const isHotfixTesting = isTesting && Boolean(update.isHotfix);
  const isHotfixRelease = isHotfixTesting && update.lifecycleState === "TestingEnvironmentCreated";
  const advancesLocally = Boolean(currentStep.advancesLocallyToNextStep) && !isHotfixTesting;
  // The step whose Proceed takes the update out of Staging towards UATStaging,
  // where the backend checks Test PRs and security advisories. File Approval
  // with manual files passes through WaitingFileApproval first.
  const leavesStagingForUat = lifecycleState === "Staging" && !advancesLocally && (isValidate || isFileApproval);
  const hotfixTestsPassed = hotfixTestStatus.isSuccess && umtHotfixTestsPassed(hotfixTestStatus.data ?? null);
  // Only WaitingFileApproval is the approval itself. At Staging, File
  // Approval's Proceed is the developer's hand-off: with manual files it sends
  // the update to WaitingFileApproval, where a lead or admin approves, so
  // anyone may take this step.
  const isAwaitingFileApproval = isFileApproval && update.lifecycleState === "WaitingFileApproval";
  const roleAllowed = !isAwaitingFileApproval || gate.isAdmin || gate.isProductLead;
  // Proceed here promotes lifecycle state, so it shouldn't be available
  // until the product-analysis results this step promises have actually
  // loaded.
  const productAnalysisReady = !isProductAnalysis || productAnalysis.isSuccess;
  // The files the product analysis left out when it searched for partially
  // applicable products. They are listed again before Files Analysis is left.
  const ignoredFilePaths = productAnalysis.data?.ignoredFilePathsDuringPartialProductAnalysis ?? [];
  // Proceed is disabled until every product already has a non-blank
  // description and instruction — here and on each later step that moves the
  // update out of its state (see umtStepRequiresDescriptions).
  const descriptionInstructionReady =
    !umtStepRequiresDescriptions(currentStep.id, update.lifecycleState) ||
    isDescriptionInstructionComplete(update.products);
  // The step that edits descriptions (Description and Instruction, and
  // Validate, which hosts the same form) holds Proceed until its unsaved
  // changes are saved: leaving would discard them, and the check above only
  // reads what was saved.
  const descriptionsSaved =
    !(currentStep.id === "description-instruction" || currentStep.id === "validate") || !descriptionDirty;
  // Proceed out of Integration Tests, and into UATStaging, is disabled until
  // every product already has a Test PR or an ignore reason (or, for a
  // containerized update, a non-blank Helm Chart Tag). Checks only persisted
  // state, not a sibling component's in-progress local edits — the same
  // simplification productAnalysisReady above already makes.
  const integrationTestsReady =
    !(isIntegrationTests || leavesStagingForUat) ||
    isIntegrationTestsComplete(update.products, update.isContainerizedUpdate ?? false);
  // A security update needs a saved advisory before Staging → UATStaging.
  // Security Advisory's Next waits for unsaved changes, which leaving the
  // step would discard.
  const securityAdvisoryReady =
    (update.lifecycle !== "SecurityUpdateLifecycle" ||
      !leavesStagingForUat ||
      umtHasSecurityAdvisory(update.securityAdvisories)) &&
    !(isSecurityAdvisory && securityAdvisoryDirty);
  // Proceed here requires a two-part gate: the environment must have reached
  // Staging, AND the results must be in order — at least one record, every
  // automated run successful (an admin may go past that), and every product's
  // manual test result submitted.
  const testingBlocker = stagingTestResults.isSuccess
    ? umtTestingBlocker(stagingTestResults.data, gate.isAdmin)
    : null;
  const testingReady =
    !isTesting ||
    (isHotfixTesting
      ? lifecycleState === "TestingEnvironmentFailed" ||
        (isHotfixRelease &&
          umtCanReleaseHotfix({ testsPassed: hotfixTestsPassed, isAdmin: gate.isAdmin, isProductLead: gate.isProductLead }))
      : stagingTestResults.isSuccess &&
        isTestingComplete(lifecycleState, stagingTestResults.data, { isAdmin: gate.isAdmin }));
  // Only Released has a real forward action (the Complete Update dialog);
  // every other verifying-family state (UATStaging/UAT/UATRequested/OnHold)
  // has no working transition in this pass, so Proceed stays disabled for
  // all of them uniformly.
  const verifyingReady = !isVerifying || lifecycleState === "Released";
  const stepReady =
    productAnalysisReady &&
    descriptionsSaved &&
    descriptionInstructionReady &&
    securityAdvisoryReady &&
    integrationTestsReady &&
    testingReady &&
    verifyingReady;
  // File Approval, Cloud Support's Development step, Files Analysis,
  // Description and Instruction, and Integration Tests are wired
  // (currentStep.proceedWired); every other step's Proceed is a stub. Cloud
  // Support's single transition is hardcoded to "Released"; every other
  // wired step sends the backend's own promoteStages[0] rather than a
  // value this shell invents.
  const nextLifecycleState = isCloudDevelopment ? "Released" : umtLifecycleState(update.promoteStages?.[0]);

  // Back is a plain, backend-call-free control shown only on Integration
  // Tests, Security Advisory, Validate, and File Approval — not a general
  // go-back-a-step control. Reuses the same localStepOverride pointer every
  // advancesLocallyToNextStep step already moves forward with, just one
  // step earlier instead — still a local-only move, no backend call.
  const canGoBack = isIntegrationTests || isSecurityAdvisory || isValidate || isFileApproval;
  const handleBack = () => {
    const prevStep = steps[activeIndex - 1];
    if (prevStep) setLocalStepOverride(prevStep.id);
  };

  const demoteActions = computeUmtDemoteActions(currentStep.id, lifecycleState, gate.isAdmin);
  // Dropped if the update moves to another state while Unsaved Changes is
  // open, so Discard Changes never sends a demotion picked in the old state.
  if (
    pendingDemote &&
    (pendingDemote.lifecycleState !== lifecycleState ||
      !demoteActions.some((action) => action.targetLifecycleState === pendingDemote.target))
  ) {
    setPendingDemote(null);
  }
  const handleDemote = async (target: UmtLifecycleState): Promise<boolean> => {
    if (isLocked) return false;
    try {
      await transition.mutateAsync(target);
      showSuccess(`Update ${id} demoted to ${target}`);
      return true;
    } catch (error) {
      showError(`Demote failed. ${describeError(error)}`);
      return false;
    }
  };

  // Demotes to reach the clicked step. From UATStaging the update lands in
  // Staging, where a step editable there then opens.
  const handleStepDemote = async (index: number) => {
    if (!stepDemote) return;
    const stepId = steps[index].id;
    // Queued before the demotion, so the step opens on the first render that
    // shows Staging and the Testing step is never shown in between.
    const opensAfter = stepDemote.targetLifecycleState === "Staging" && umtStepEditableInState(stepId, "Staging");
    if (opensAfter) setOpenAfterDemote(stepId);
    const demoted = await handleDemote(stepDemote.targetLifecycleState);
    setStepDemoteRequest(null);
    if (!demoted && opensAfter) setOpenAfterDemote(null);
  };
  const stepDemoteMessage = (index: number) => {
    const stepId = steps[index]?.id;
    if (lifecycleState === "UATStaging") {
      const then =
        stepId === "files-analysis"
          ? "Reaching Files Analysis from Staging then needs a further demotion, which tears staging down."
          : umtStepEditableInState(stepId, "Staging")
            ? `${steps[index].label} then opens for editing.`
            : "The update then starts again at the Testing step.";
      return `Earlier steps can only be changed in Staging. This demotes the update from UAT Staging back to Staging. ${then}`;
    }
    if (lifecycleState === "Staging") {
      return "Files Analysis can't be changed while the update is in Staging. This tears staging down and demotes the update to Development, so it has to be analysed, promoted to Staging and tested again.";
    }
    if (lifecycleState === "TestingEnvironmentCreated" || lifecycleState === "TestingEnvironmentFailed") {
      return "Files Analysis can't be changed once the testing environment is requested. This demotes the update to Development, so it has to be analysed and tested again.";
    }
    return "Files Analysis can't be changed once the product analysis is accepted. This demotes the update to PRAnalyzed, so it has to go through the later steps again.";
  };

  // Leaving Files Analysis is confirmed twice at most: for changes the last
  // analysis doesn't cover, then for the files the product analysis ignored.
  // Each question is asked only once the earlier one has been answered, and
  // `confirmed` carries the answers already given.
  const handleProceed = async (confirmed: { unanalyzed?: boolean; ignoredFiles?: boolean } = {}) => {
    if (isLocked || !currentStep.proceedWired || !roleAllowed || !stepReady) return;
    if (isProductAnalysis && isFilesAnalysisDirty && !confirmed.unanalyzed) {
      setIsUnanalyzedConfirmOpen(true);
      return;
    }
    if (isProductAnalysis && ignoredFilePaths.length > 0 && !confirmed.ignoredFiles) {
      setIsUnanalyzedConfirmOpen(false);
      setIsIgnoredFilesConfirmOpen(true);
      return;
    }
    setIsUnanalyzedConfirmOpen(false);
    setIsIgnoredFilesConfirmOpen(false);
    if (isHotfixRelease) {
      // A release without passing tests needs a reason; the dialog asks.
      if (hotfixTestsPassed) void handleReleaseHotfix(null);
      else setIsHotfixReasonOpen(true);
      return;
    }
    if (advancesLocally) {
      const nextStep = steps[activeIndex + 1];
      if (nextStep) setLocalStepOverride(nextStep.id);
      return;
    }
    if (isReleasedVerifying) {
      setCompleteDialogOpen(true);
      return;
    }
    if (!nextLifecycleState) return;
    try {
      await transition.mutateAsync(nextLifecycleState);
      showSuccess(`Update ${id} advanced to ${nextLifecycleState}`);
    } catch (error) {
      showError(`Proceed failed. ${describeError(error)}`);
    }
  };

  const handleReleaseHotfix = async (reason: string | null) => {
    try {
      await releaseHotfix.mutateAsync(reason);
      setIsHotfixReasonOpen(false);
      showSuccess(`Hotfix ${id} released.`);
    } catch (error) {
      showError(`Release failed. ${describeError(error)}`);
    }
  };

  // Duplicate is a dead end: no lifecycle state leads out of it, so there is
  // no workflow left to step through.
  if (lifecycleState === "Duplicate") {
    return <Alert severity="info">This update is a duplicate, so it has no update flow to edit.</Alert>;
  }

  return (
    <Stack spacing={3}>
      <UmtEditStepper
        steps={steps}
        activeIndex={activeIndex}
        reopenedIndex={isReopened ? reopenedIndex : -1}
        isStepClickable={isStepClickable}
        stepTooltip={stepTooltip}
        onStepClick={handleStepClick}
      />
      <Box sx={{ pt: 2 }}>
        {isLocked ? (
          <Alert severity="info">{UMT_UPDATE_LOCKED_MESSAGE}</Alert>
        ) : isTerminal ? (
          lifecycleState === "OnHold" ? (
            <Alert severity="info">This update is on hold.</Alert>
          ) : (
            <Typography variant="h6" sx={{ color: "info.main", fontWeight: 700, textAlign: "center", py: 4 }}>
              All states completed.
            </Typography>
          )
        ) : isFilesAnalysis ? (
          <UmtFilesAnalysisStep id={id} update={update} onDirtyChange={setIsFilesAnalysisDirty} />
        ) : shownStep.id === "description-instruction" ? (
          <UmtDescriptionInstructionStep id={id} update={update} onDirtyChange={setDescriptionDirty} />
        ) : shownStep.id === "security-advisory" ? (
          <UmtSecurityAdvisoryStep id={id} update={update} onDirtyChange={setSecurityAdvisoryDirty} />
        ) : shownStep.id === "integration-tests" ? (
          <UmtIntegrationTestsStep id={id} update={update} onDirtyChange={setIntegrationTestsDirty} />
        ) : shownStep.id === "testing" ? (
          update.isHotfix ? (
            <UmtHotfixReleaseStep id={id} update={update} />
          ) : (
            <UmtTestingStep id={id} update={update} onDirtyChange={setTestingDirty} />
          )
        ) : shownStep.id === "validate" ? (
          <UmtValidateStep id={id} update={update} onDirtyChange={setDescriptionDirty} />
        ) : shownStep.id === "file-approval" ? (
          <UmtFileApprovalStep id={id} update={update} />
        ) : shownStep.id === "verifying" ? (
          <UmtVerifyingStep id={id} update={update} />
        ) : shownStep.id === "cloud-development" ? (
          // Cloud Support Development step has no body beyond the
          // stepper and Proceed button (update-edit-view/index.tsx:1446-1466) —
          // there's nothing here to be "not implemented yet", so this renders
          // nothing rather than reusing the placeholder built for genuinely
          // unbuilt steps.
          null
        ) : (
          <UmtEditStepPlaceholder stepLabel={shownStep.label} />
        )}
      </Box>
      {isReopened && (
        <Stack direction="row">
          <Button variant="outlined" color="inherit" onClick={() => handleStepClick(activeIndex)}>
            Back to {currentStep.label}
          </Button>
        </Stack>
      )}
      {!isTerminal && !isLocked && !isReopened && (!isFilesAnalysis || isFilesAnalysisPrAnalyzedStep) && (
        <UmtEditStepActions
          proceedLabel={
            isAwaitingFileApproval
              ? "Approve and Proceed"
              : isReleasedVerifying
                ? "Complete Update"
                : isHotfixRelease
                  ? "Release Hotfix"
                  : advancesLocally
                    ? "Next"
                    : "Proceed"
          }
          proceedDisabled={
            isPromotionRunning ||
            isPromotionFailed ||
            !currentStep.proceedWired ||
            !roleAllowed ||
            !stepReady ||
            (!advancesLocally && !isReleasedVerifying && !isHotfixRelease && !nextLifecycleState)
          }
          proceedLoading={transition.isPending || releaseHotfix.isPending}
          explanation={
            isPromotionRunning
              ? "Product analysis is running. Wait for it to finish."
              : isPromotionFailed
              ? "The product analysis failed. Run Analyze again."
              : !currentStep.proceedWired
              ? "This step isn't wired up yet."
              : !roleAllowed
                ? "Only UMT Admins or Product Leads can approve this step."
                : !productAnalysisReady
                  ? "Waiting for product analysis results."
                  : !descriptionsSaved
                    ? "Save your description and instruction changes before proceeding."
                  : !descriptionInstructionReady
                    ? "Every product needs a description and instruction before proceeding."
                    : !securityAdvisoryReady
                      ? isSecurityAdvisory && securityAdvisoryDirty
                        ? "Save your security advisory changes before proceeding."
                        : "A security update needs at least one security advisory before UAT Staging. Add it in the Security Advisory step."
                      : !integrationTestsReady
                        ? leavesStagingForUat
                          ? "Every product needs a Test PR or an ignore reason before UAT Staging (or a Helm Chart Tag for a containerized update). Add them in the Integration Tests step."
                          : "Every product needs a Test PR or an ignore reason before proceeding (or a Helm Chart Tag for a containerized update)."
                        : !testingReady
                          ? isHotfixRelease
                            ? "The integration tests must pass before release. A lead or admin can release without a pass, with a reason."
                            : isHotfixTesting
                              ? "Waiting for the hotfix testing environment to be created."
                              : lifecycleState !== "Staging"
                                ? "Waiting for the testing environment to reach Staging before proceeding."
                                : stagingTestResults.isError
                                  ? "The test results couldn't be loaded. Refresh the page to try again."
                                  : !stagingTestResults.isSuccess
                                    ? "Loading the test results."
                                    : testingBlocker === "no-results"
                                      ? "There are no test results to review yet."
                                      : testingBlocker === "automated-run"
                                        ? "The automated tests must pass before proceeding. Only an admin can proceed without a pass."
                                        : "Every product needs a submitted test result before proceeding."
                          : !verifyingReady
                            ? "This state has no further action available yet."
                            : !advancesLocally && !isReleasedVerifying && !isHotfixRelease && !nextLifecycleState
                              ? "The backend didn't provide a usable next lifecycle state for this update."
                              : undefined
          }
          onProceed={() => void handleProceed()}
          onBack={canGoBack ? handleBack : undefined}
          demoteActions={demoteActions.map((action) => ({
            label: action.label,
            color: action.color,
            disabled: isPromotionRunning,
            onClick: () =>
              isShownStepDirty
                ? setPendingDemote({ target: action.targetLifecycleState, lifecycleState })
                : void handleDemote(action.targetLifecycleState),
          }))}
          demoteLoading={transition.isPending}
        />
      )}
      {isHotfixReasonOpen && (
        <UmtHotfixReleaseReasonDialog
          open
          loading={releaseHotfix.isPending}
          onCancel={() => setIsHotfixReasonOpen(false)}
          onRelease={(reason) => void handleReleaseHotfix(reason)}
        />
      )}
      <UmtUnanalyzedChangesDialog
        open={isUnanalyzedConfirmOpen}
        message="Pull requests, manual files, products or files were changed here but haven't been analysed yet."
        onCancel={() => setIsUnanalyzedConfirmOpen(false)}
        onConfirm={() => void handleProceed({ unanalyzed: true })}
      />
      <UmtStepConfirmDialog
        open={pendingStepIndex !== null || pendingDemote !== null}
        title="Unsaved Changes"
        message="This step has changes that haven't been saved. Leaving it discards them."
        confirmLabel="Discard Changes"
        onCancel={() => {
          setPendingStepIndex(null);
          setPendingDemote(null);
        }}
        onConfirm={() => {
          if (pendingDemote) {
            setPendingDemote(null);
            void handleDemote(pendingDemote.target);
          } else if (pendingStepIndex !== null) {
            goToStep(pendingStepIndex);
          }
        }}
      />
      {stepDemote && stepDemoteIndex !== null && (
        <UmtStepConfirmDialog
          open
          title={`${stepDemote.label}?`}
          message={stepDemoteMessage(stepDemoteIndex)}
          confirmLabel={stepDemote.label}
          loading={transition.isPending}
          onCancel={() => setStepDemoteRequest(null)}
          onConfirm={() => void handleStepDemote(stepDemoteIndex)}
        />
      )}
      <UmtIgnoredFilesDialog
        open={isIgnoredFilesConfirmOpen}
        files={ignoredFilePaths}
        onCancel={() => setIsIgnoredFilesConfirmOpen(false)}
        onConfirm={() => void handleProceed({ unanalyzed: true, ignoredFiles: true })}
      />
      {isVerifying && (
        <UmtCompleteUpdateDialog
          id={id}
          update={update}
          open={completeDialogOpen}
          onClose={() => setCompleteDialogOpen(false)}
        />
      )}
    </Stack>
  );
}
