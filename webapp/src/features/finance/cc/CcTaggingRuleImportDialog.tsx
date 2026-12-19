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

import ErrorNotice from "@components/error-notice/ErrorNotice";
import { type CsvError, readCsvFile } from "@utils/csv";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@wso2/oxygen-ui";
import { type JSX, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import {
  type CcRuleImportPreviewRow,
  type CcRuleImportStep,
  planRuleImport,
  RULE_CSV_COLUMNS,
  RULE_CSV_MAX_BYTES,
  ruleImportCounts,
  ruleImportPreview,
} from "./ccTaggingRuleCsv";
import { ruleAmountRange } from "./ccTaggingRuleList";
import {
  CC_RULE_IMPORT,
  describeRuleImportPlan,
  describeRuleImportProblem,
  describeRuleImportResult,
} from "./ccUiText";
import { useCcOwnCards, useCcTaggingRules } from "./useCc";
import { type CcRuleImportResult, useCcImportTaggingRules } from "./useCcMutations";

/**
 * Where the import is: checking the file, unable to check it, showing what's wrong with it or what it would do,
 * sending, stopped by an unexpected failure, or done.
 */
type ImportPhase =
  | { kind: "checking" }
  | { kind: "loadFailed"; cause: "cards" | "rules"; error: unknown }
  | { kind: "errors"; errors: CsvError[] }
  | { kind: "preview"; steps: CcRuleImportStep[]; rows: CcRuleImportPreviewRow[] }
  | { kind: "importing"; sent: number; total: number }
  | { kind: "importFailed"; error: unknown }
  | { kind: "done"; result: CcRuleImportResult };

/**
 * A list of a file's problems, or of the rows that failed, one "Row <n>: <message>" per line. A line repeated
 * word for word, such as the same unknown column named twice, is shown once.
 */
function RowProblems({ problems }: { problems: { rowNumber: number | null; message: string }[] }) {
  const lines = [...new Set(problems.map(describeRuleImportProblem))];
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
      {lines.map((line) => (
        <Typography key={line} component="li" variant="body2">
          {line}
        </Typography>
      ))}
    </Box>
  );
}

/** How long Close ignores clicks after Stop, so a double-click on Stop doesn't dismiss the result unread. */
const CLOSE_HOLD_MS = 500;

/** What a blank account or an open amount range reads as. */
const BLANK = "—";

/** A table of rules an import will add or update, under a heading naming it. An update also shows what it changes. */
function PreviewList({
  title,
  rows,
  showChanges,
}: {
  title: string;
  rows: CcRuleImportPreviewRow[];
  showChanges?: boolean;
}) {
  const columns = CC_RULE_IMPORT.previewColumns;
  const headings: string[] = [columns.card, columns.supplier, columns.account, columns.range];
  if (showChanges) headings.push(columns.changes);
  return (
    <Box>
      <Typography variant="subtitle2" component="h3" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      <Table size="small" aria-label={title}>
        <TableHead>
          <TableRow>
            {headings.map((heading) => (
              <TableCell key={heading} sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                {heading}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.rowNumber}>
              <TableCell>{row.ccNumber}</TableCell>
              <TableCell>{row.supplier}</TableCell>
              <TableCell>{row.account || BLANK}</TableCell>
              <TableCell>{ruleAmountRange(row) ?? BLANK}</TableCell>
              {showChanges && <TableCell>{row.changed.join(", ")}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
}

/**
 * Imports a rules CSV file: checks it against the card holder's cards and freshly loaded rules, lists every
 * problem or previews what it would change, then sends it on Import and shows the result. While sending it
 * can be stopped but not closed, and leaving it stops the import too.
 */
export function CcTaggingRuleImportDialog({
  file,
  onClose,
}: {
  /** The CSV file picked to import. */
  file: File;
  /** Called when the dialog is done, imported or not. */
  onClose: () => void;
}): JSX.Element {
  const ownCards = useCcOwnCards();
  const rules = useCcTaggingRules();
  const importRules = useCcImportTaggingRules();
  const [savedPhase, setPhase] = useState<ImportPhase>({ kind: "checking" });
  const titleId = useId();
  const stopper = useRef<AbortController | null>(null);

  const [closeHeld, setCloseHeld] = useState(false);

  useEffect(() => () => stopper.current?.abort(), []);

  useEffect(() => {
    if (!closeHeld) return;
    const timer = setTimeout(() => setCloseHeld(false), CLOSE_HOLD_MS);
    return () => clearTimeout(timer);
  }, [closeHeld]);

  const stopImport = () => {
    setCloseHeld(true);
    stopper.current?.abort();
  };

  const ownCardsSettled = !ownCards.isLoading && !ownCards.isFetching;
  // A cards failure holds only while the cards are settled and still failing. A retry can report its fetch a
  // render after the click, so a check run in between sees the old failure; once the cards are fetched again,
  // the dialog is back to checking.
  const cardsFailureIsStale =
    savedPhase.kind === "loadFailed" && savedPhase.cause === "cards" && !(ownCardsSettled && ownCards.isError);
  const phase: ImportPhase = cardsFailureIsStale ? { kind: "checking" } : savedPhase;
  const isChecking = phase.kind === "checking";

  /** Reads the file and plans it against the rules as they are now, after the own cards have loaded. */
  const checkFile = useEffectEvent(async (): Promise<ImportPhase> => {
    if (ownCards.isError) return { kind: "loadFailed", cause: "cards", error: ownCards.error };
    const ownCardNumbers = ownCards.cards.map((card) => card.ccNumber);
    const read = await readCsvFile(file, { columns: RULE_CSV_COLUMNS, maxBytes: RULE_CSV_MAX_BYTES });
    if (!read.ok) return { kind: "errors", errors: read.errors };
    // Refetched, not the list as loaded: a rule the bill processor added since then must be matched, not added again.
    const refetched = await rules.refetch();
    if (refetched.isError || !refetched.data) return { kind: "loadFailed", cause: "rules", error: refetched.error };
    const plan = planRuleImport(read.rows, ownCardNumbers, refetched.data);
    if (!plan.ok) return { kind: "errors", errors: plan.errors };
    return { kind: "preview", steps: plan.steps, rows: ruleImportPreview(plan.steps, refetched.data) };
  });

  useEffect(() => {
    if (!isChecking || !ownCardsSettled) return;
    // Cleared when the check starts again or the dialog closes, so only the newest check sets the phase.
    let isLatest = true;
    void checkFile().then((next) => {
      if (isLatest) setPhase(next);
    });
    return () => {
      isLatest = false;
    };
  }, [isChecking, ownCardsSettled]);

  const retry = () => {
    if (ownCards.isError) ownCards.retry();
    setPhase({ kind: "checking" });
  };

  const startImport = (steps: CcRuleImportStep[]) => {
    const { create, update } = ruleImportCounts(steps);
    setPhase({ kind: "importing", sent: 0, total: create + update });
    const controller = new AbortController();
    stopper.current = controller;
    importRules.mutate(
      {
        steps,
        onProgress: (sent, total) => setPhase({ kind: "importing", sent, total }),
        signal: controller.signal,
      },
      {
        onSuccess: (result) => setPhase({ kind: "done", result }),
        // Not expected, since each failed request is recorded, but it must never leave the dialog unclosable.
        onError: (error) => setPhase({ kind: "importFailed", error }),
      },
    );
  };

  const isImporting = phase.kind === "importing";
  const previewCounts = phase.kind === "preview" ? ruleImportCounts(phase.steps) : null;
  const hasChanges = previewCounts !== null && previewCounts.create + previewCounts.update > 0;
  const previewRows = phase.kind === "preview" ? phase.rows : [];
  const toAdd = previewRows.filter((row) => row.kind === "create");
  const toUpdate = previewRows.filter((row) => row.kind === "update");

  return (
    <Dialog open onClose={isImporting ? undefined : onClose} aria-labelledby={titleId} maxWidth="md" fullWidth>
      <DialogTitle id={titleId}>{CC_RULE_IMPORT.title}</DialogTitle>
      <DialogContent>
        {phase.kind === "checking" && (
          <Stack direction="row" spacing={1.5} alignItems="center">
            <CircularProgress size={20} />
            <DialogContentText>{CC_RULE_IMPORT.checking}</DialogContentText>
          </Stack>
        )}

        {phase.kind === "loadFailed" && (
          <ErrorNotice error={phase.error} onRetry={retry}>
            {CC_RULE_IMPORT.loadFailed}
          </ErrorNotice>
        )}

        {phase.kind === "errors" && (
          <Stack spacing={2}>
            <Alert severity="error">{CC_RULE_IMPORT.errorsIntro}</Alert>
            <RowProblems problems={phase.errors} />
          </Stack>
        )}

        {phase.kind === "preview" && previewCounts && (
          <Stack spacing={2}>
            <DialogContentText>
              {hasChanges ? describeRuleImportPlan(previewCounts) : CC_RULE_IMPORT.nothingToChange}
            </DialogContentText>
            {hasChanges && (
              // Scrolls here, not the dialog, so the counts and the buttons stay in view.
              <Stack spacing={2} sx={{ maxHeight: 360, overflowY: "auto" }}>
                {toAdd.length > 0 && <PreviewList title={CC_RULE_IMPORT.toAdd(toAdd.length)} rows={toAdd} />}
                {toUpdate.length > 0 && (
                  <PreviewList title={CC_RULE_IMPORT.toUpdate(toUpdate.length)} rows={toUpdate} showChanges />
                )}
              </Stack>
            )}
          </Stack>
        )}

        {phase.kind === "importing" && (
          <Stack spacing={1.5}>
            <DialogContentText>{CC_RULE_IMPORT.importing(phase.sent, phase.total)}</DialogContentText>
            <LinearProgress
              variant="determinate"
              value={phase.total > 0 ? (phase.sent / phase.total) * 100 : 0}
              aria-label={CC_RULE_IMPORT.importing(phase.sent, phase.total)}
            />
          </Stack>
        )}

        {phase.kind === "importFailed" && (
          <ErrorNotice error={phase.error}>{CC_RULE_IMPORT.importFailed}</ErrorNotice>
        )}

        {phase.kind === "done" && (
          <Stack spacing={2}>
            <Alert severity={phase.result.failed.length > 0 || phase.result.stopped ? "warning" : "success"}>
              {describeRuleImportResult(phase.result)}
              {phase.result.stopped && (
                <Box sx={{ mt: 0.5 }}>
                  {phase.result.stopped.pendingRow !== undefined &&
                    `${CC_RULE_IMPORT.pendingRow(phase.result.stopped.pendingRow)} `}
                  {CC_RULE_IMPORT.stoppedHint}
                </Box>
              )}
            </Alert>
            {phase.result.failed.length > 0 && (
              <>
                <DialogContentText>{CC_RULE_IMPORT.failedIntro}</DialogContentText>
                <RowProblems problems={phase.result.failed} />
              </>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        {isImporting ? (
          <Button onClick={stopImport} color="inherit">
            Stop
          </Button>
        ) : (
          <Button onClick={closeHeld ? undefined : onClose} color="inherit">
            Close
          </Button>
        )}
        {phase.kind === "preview" && hasChanges && (
          <Button variant="contained" onClick={() => startImport(phase.steps)}>
            Import
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
