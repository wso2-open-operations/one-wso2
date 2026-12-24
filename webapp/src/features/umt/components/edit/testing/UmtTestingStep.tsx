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
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControl,
  FormControlLabel,
  FormLabel,
  Link,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { UmtStagingTestResultRecord, UmtStagingTestResultRequest, UmtUpdateSummary } from "../../../api/umtUpdates";
import type { UmtLifecycleState } from "../../../api/umtTypes";
import {
  UmtPartialTestingSaveError,
  useUmtRetriggerStagingTest,
  useUmtSaveTestingResults,
  useUmtStagingTestResults,
} from "../../../api/useUmtTesting";
import {
  UMT_MAJOR_PRODUCT_CARD_SX,
  umtCompatibleInitialFirst,
  umtIsMajorProduct,
  umtProductTypeLabel,
} from "../../../lib/umtIntegrationTests";
import { umtLifecycleState } from "../../../lib/umtLifecycleState";
import {
  UMT_RETRIGGER_POLL_WINDOW_MS,
  UMT_TESTING_RESULT_OPTIONS,
  umtAutomatedTestResultColor,
  umtAutomatedTestResultLabel,
  umtCanRetriggerStagingRow,
  umtTestingResultRequiresComment,
} from "../../../lib/umtTesting";
import { toWebAddress } from "../../../lib/umtWebAddress";

interface Draft {
  result: string;
  comment: string;
}

function emptyStateMessage(lifecycleState: UmtLifecycleState | undefined): { severity: "info" | "error"; text: string } {
  switch (lifecycleState) {
    case "TestingEnvironmentRequested":
      return { severity: "info", text: "Provisioning the testing environment…" };
    case "TestingEnvironmentCreated":
      return { severity: "info", text: "Testing environment created. Waiting for test results…" };
    case "TestingEnvironmentFailed":
      return { severity: "error", text: "The testing environment failed to provision." };
    case "StagingRequested":
      return { severity: "info", text: "Processing test request…" };
    default:
      return { severity: "info", text: "No products to review yet." };
  }
}

export default function UmtTestingStep({
  id,
  update,
  onDirtyChange,
}: {
  id: string;
  update: UmtUpdateSummary;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { showSuccess, showError } = useNotifications();
  const lifecycleState = umtLifecycleState(update.lifecycleState);
  const stagingTestResults = useUmtStagingTestResults(id, lifecycleState);
  const saveMutation = useUmtSaveTestingResults(id);
  const retriggerMutation = useUmtRetriggerStagingTest(id);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  // When each row's retrigger was accepted, so the row withholds Retrigger
  // until its window ends; `now` moves on at the earliest end so the button
  // comes back without any other update.
  const [retriggeredAt, setRetriggeredAt] = useState<Record<string, number>>({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const ends = Object.values(retriggeredAt)
      .map((acceptedAt) => acceptedAt + UMT_RETRIGGER_POLL_WINDOW_MS)
      .filter((end) => end > Date.now());
    if (ends.length === 0) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(...ends) - Date.now());
    return () => clearTimeout(timer);
  }, [retriggeredAt, now]);

  const isDirty = Object.keys(drafts).length > 0;
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  if (lifecycleState === "StagingRequested" || lifecycleState === "TestingEnvironmentRequested") {
    const { severity, text } = emptyStateMessage(lifecycleState);
    return <Alert severity={severity}>{text}</Alert>;
  }

  if (stagingTestResults.isPending) {
    return (
      <Typography variant="body2" color="text.secondary">
        Loading testing results…
      </Typography>
    );
  }

  if (stagingTestResults.isError) {
    return (
      <Alert
        severity="error"
        action={
          <Button color="inherit" size="small" onClick={() => void stagingTestResults.refetch()}>
            Retry
          </Button>
        }
      >
        Failed to load testing results.
      </Alert>
    );
  }

  const rows = stagingTestResults.data ?? [];

  if (rows.length === 0) {
    const { severity, text } = emptyStateMessage(lifecycleState);
    return <Alert severity={severity}>{text}</Alert>;
  }

  function updateDraft(row: UmtStagingTestResultRecord, patch: Partial<Draft>) {
    const productId = String(row.productId);
    setDrafts((prev) => {
      const next = {
        result: prev[productId]?.result ?? row.manualTestResult ?? "",
        comment: prev[productId]?.comment ?? row.manualTestComment ?? "",
        ...patch,
      };
      // A result that doesn't require a comment hides the field, so the user
      // can no longer see or clear whatever is in it. Drop it rather than
      // submitting text that belongs to the previous result — including one
      // seeded from the backend, which the user never typed.
      if (patch.result !== undefined && !umtTestingResultRequiresComment(next.result)) {
        next.comment = "";
      }
      return { ...prev, [productId]: next };
    });
  }

  const touchedProductIds = Object.keys(drafts);
  const isSaveDisabled =
    touchedProductIds.length === 0 ||
    touchedProductIds.some((productId) => {
      const draft = drafts[productId];
      return !draft.result || (umtTestingResultRequiresComment(draft.result) && !draft.comment.trim());
    });

  async function handleRetrigger(row: UmtStagingTestResultRecord) {
    const { productName, baseVersion } = row;
    if (!productName || !baseVersion) return;
    try {
      const acceptedAt = await retriggerMutation.mutateAsync({ productName, baseVersion });
      setNow(acceptedAt);
      setRetriggeredAt((prev) => ({ ...prev, [String(row.productId)]: acceptedAt }));
      showSuccess("Retrigger request submitted.");
    } catch (error) {
      showError(`Failed to retrigger the automated tests. ${describeError(error)}`);
    }
  }

  async function handleSave() {
    // A background refetch can drop a row (e.g. the staging results poll)
    // while its draft is still held locally; skip it instead of crashing.
    const payload: UmtStagingTestResultRequest[] = touchedProductIds.flatMap((productId) => {
      const row = rows.find((r) => String(r.productId) === productId);
      if (!row) return [];
      const draft = drafts[productId];
      return [
        {
          productId: row.productId,
          productName: row.productName ?? "",
          baseVersion: row.baseVersion ?? "",
          manualTestResult: draft.result,
          manualTestComment: draft.comment,
          channel: row.channel ?? "full",
        },
      ];
    });
    const sentProductIds = new Set(payload.map((row) => String(row.productId)));
    try {
      await saveMutation.mutateAsync(payload);
      showSuccess("Test results saved.");
      // Only clear drafts that were actually sent — a product dropped by a
      // background poll between the edit and this click (L109-111) never
      // made it into `payload`, so its draft must survive in case the poll
      // brings the row back.
      setDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([productId]) => !sentProductIds.has(productId))));
    } catch (error) {
      if (error instanceof UmtPartialTestingSaveError) {
        const failedIds = new Set(error.failedRows.map((row) => String(row.productId)));
        setDrafts((prev) => Object.fromEntries(Object.entries(prev).filter(([productId]) => failedIds.has(productId))));
        showError(
          `Saved ${payload.length - error.failedRows.length} of ${payload.length} row(s). ${error.failedRows.length} failed — retry below.`,
        );
      } else {
        showError(`Failed to save test results. ${describeError(error)}`);
      }
    }
  }

  return (
    <Stack spacing={3}>
      <Stack spacing={2}>
        {umtCompatibleInitialFirst(rows).map((row) => {
          const key = String(row.productId);
          const isMajor = umtIsMajorProduct(row);
          const typeLabel = umtProductTypeLabel(row.type);
          const draft = drafts[key];
          const currentResult = draft?.result ?? row.manualTestResult ?? "";
          const currentComment = draft?.comment ?? row.manualTestComment ?? "";
          const groupLabelId = `manual-test-result-${key}`;
          const productLabel = `${row.productName ?? "N/A"} - ${row.baseVersion ?? "N/A"}`;
          const buildUrl = toWebAddress(row.buildUrlWithBuildId);
          return (
            <Paper key={key} variant="outlined" sx={{ p: 2, ...(isMajor && UMT_MAJOR_PRODUCT_CARD_SX) }}>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Typography variant="h6">
                    {buildUrl ? (
                      <Link
                        href={buildUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        underline="hover"
                        aria-label={`${productLabel} (staging build, opens in a new tab)`}
                      >
                        {productLabel}
                      </Link>
                    ) : (
                      productLabel
                    )}
                  </Typography>
                  {typeLabel && <Chip label={typeLabel} size="small" color={isMajor ? "warning" : "default"} />}
                </Stack>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Typography variant="body2" color="text.secondary">
                    Automated Test Result:
                  </Typography>
                  <Box
                    sx={{
                      width: 10,
                      height: 10,
                      borderRadius: "50%",
                      bgcolor: umtAutomatedTestResultColor(row.automatedTestResult),
                    }}
                  />
                  <Typography variant="body2">{umtAutomatedTestResultLabel(row.automatedTestResult)}</Typography>
                  {lifecycleState === "Staging" && umtCanRetriggerStagingRow(row, retriggeredAt[key], now) && (
                    <Button
                      size="small"
                      variant="outlined"
                      aria-label={`Retrigger automated tests for ${row.productName ?? "this product"} ${row.baseVersion ?? ""}`.trim()}
                      loading={
                        retriggerMutation.isPending &&
                        retriggerMutation.variables?.productName === row.productName &&
                        retriggerMutation.variables?.baseVersion === row.baseVersion
                      }
                      disabled={retriggerMutation.isPending}
                      onClick={() => void handleRetrigger(row)}
                    >
                      Retrigger
                    </Button>
                  )}
                </Stack>
                <FormControl>
                  <FormLabel id={groupLabelId}>Manual Test Result</FormLabel>
                  <RadioGroup
                    row
                    // A multi-product update renders one of these per product,
                    // so a static name would leave several identically-named
                    // groups; the product heading disambiguates them.
                    aria-labelledby={groupLabelId}
                    aria-label={`Manual test result for ${row.productName ?? "this product"}`}
                    value={currentResult}
                    onChange={(event) => updateDraft(row, { result: event.target.value })}
                  >
                    {UMT_TESTING_RESULT_OPTIONS.map((option) => (
                      <FormControlLabel
                        key={option.value}
                        value={option.value}
                        control={<Radio size="small" />}
                        label={option.label}
                      />
                    ))}
                  </RadioGroup>
                </FormControl>
                {umtTestingResultRequiresComment(currentResult) && (
                  <TextField
                    label="Comment"
                    value={currentComment}
                    onChange={(event) => updateDraft(row, { comment: event.target.value })}
                    fullWidth
                    multiline
                    rows={1}
                  />
                )}
              </Stack>
            </Paper>
          );
        })}
      </Stack>

      <Divider />

      <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
        <Button variant="contained" disabled={isSaveDisabled} loading={saveMutation.isPending} onClick={() => void handleSave()}>
          Save
        </Button>
      </Stack>
    </Stack>
  );
}
