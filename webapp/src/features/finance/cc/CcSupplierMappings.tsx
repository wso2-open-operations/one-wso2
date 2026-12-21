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
import { useNotifications } from "@context/notifications/NotificationsContext";
import { useIsMutating } from "@tanstack/react-query";
import {
  Autocomplete,
  alpha,
  Box,
  Button,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Skeleton,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  type Theme,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { PlusIcon, SearchIcon, TrashIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import { Fragment, type ReactNode, useMemo, useRef, useState } from "react";
import { ClaimGroupHeading, useCollapsedGroups } from "../approvals/ClaimGroupHeading";
import { StatusChip } from "../components/FinanceChips";
import { describeError } from "../util/financeError";
import { CcSupplierConfirmDialog } from "./CcSupplierConfirmDialog";
import { CcSupplierMappingDeleteDialog } from "./CcSupplierMappingDeleteDialog";
import {
  type CcSupplierDraft,
  groupSupplierMappings,
  isMappingUnconfigured,
  planSupplierSave,
  runSupplierSave,
  sortSupplierMappings,
  supplierDraftErrorsByKey,
  supplierNameOptions,
} from "./ccSupplierMappingForm";
import type { CcSupplierMapping } from "./ccTypes";
import { CC_SUPPLIER_SNACK, CC_SUPPLIER_WARNING } from "./ccUiText";
import { useCcSupplierMappings } from "./useCc";
import {
  CC_SUPPLIER_MAPPING_MUTATION_KEY,
  useCcCreateSupplierMapping,
  useCcRefreshSupplierMappings,
  useCcUpdateSupplierMapping,
} from "./useCcMutations";

/** The two groups of mappings: those that need a supplier name, and those that have one. */
type Group = "unconfigured" | "configured";

/** The columns and their share of the table's width, set so folding a group doesn't move them. */
const COLUMNS: readonly { label: string; width: string }[] = [
  { label: "Match value", width: "36%" },
  { label: "Supplier name", width: "36%" },
  { label: "Status", width: "16%" },
  { label: "Actions", width: "12%" },
];

/** The narrowest the table gets before it scrolls sideways. */
const TABLE_MIN_WIDTH = 720;

const CELL = { fontSize: 12.5, overflowWrap: "anywhere" } as const;

/** A draft row's cell, top-aligned so a field's error grows the row downwards without moving the others. */
const DRAFT_CELL = { ...CELL, verticalAlign: "top" } as const;

/** A draft field's height, which the status and action beside it centre on. */
const FIELD_HEIGHT = 30;

/** A draft field's text, at the row's size. */
const DRAFT_INPUT_SX = { height: FIELD_HEIGHT, boxSizing: "border-box", py: 0.5, fontSize: 12.5 } as const;

/** A row's tint and 3px leading edge in the warning colour, as on the autofill rules list. */
const WARNING_ACCENT = {
  bgcolor: (theme: Theme) => alpha(theme.palette.warning.main, 0.08),
  "& > td:first-of-type": { boxShadow: (theme: Theme) => `inset 3px 0 0 ${theme.palette.warning.main}` },
} as const;

/** A draft's editable field. */
type SupplierField = "matchValue" | "supplierName";

/** The list before the mappings load. Shared, so the rows keep their identity between renders. */
const NO_MAPPINGS: CcSupplierMapping[] = [];

/** The draft key of an unconfigured mapping's row. */
const rowKey = (id: number) => `row-${id}`;

/**
 * Finance's supplier mappings: those that need a supplier name first, as editable rows, then the configured ones,
 * read-only with an Active switch. Edits and new rows are drafts until Save, which sends them one at a time.
 */
export function CcSupplierMappings() {
  const mappings = useCcSupplierMappings();
  // Save sends its writes without a refresh each, and refreshes once at the end.
  const create = useCcCreateSupplierMapping({ refresh: false });
  const configure = useCcUpdateSupplierMapping({ refresh: false });
  const refreshMappings = useCcRefreshSupplierMappings();
  // The stable function, not the result object, which is new each render.
  const { mutateAsync: toggleActive } = useCcUpdateSupplierMapping();
  const writing = useIsMutating({ mutationKey: CC_SUPPLIER_MAPPING_MUTATION_KEY }) > 0;
  const { showSuccess, showError, showWarning } = useNotifications();
  const { isCollapsed, toggleGroup } = useCollapsedGroups<Group>();
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [drafts, setDrafts] = useState<CcSupplierDraft[]>([]);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [confirmingSave, setConfirmingSave] = useState(false);
  const [enabling, setEnabling] = useState<CcSupplierMapping | null>(null);
  const [deleting, setDeleting] = useState<CcSupplierMapping | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<number>>(new Set());
  // Read before each request, so a second click in the same tick finds the first one running.
  const savingRef = useRef(false);
  const pendingRef = useRef(new Set<number>());
  const newDraftCounter = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);

  const rows = mappings.data ?? NO_MAPPINGS;
  // A row with a draft shows whatever the search, so everything Save or Discard would touch stays in sight.
  const draftedIds = new Set(drafts.flatMap((d) => (d.id === undefined ? [] : [d.id])));
  // Sorted once per list, so a keystroke only filters.
  const sortedRows = useMemo(() => sortSupplierMappings(rows), [rows]);
  const groups = groupSupplierMappings(sortedRows, { search, showInactive, keep: draftedIds });
  const newDrafts = drafts.filter((d) => d.id === undefined);
  // Drafts of rows that have left the group, deleted or configured elsewhere: kept on screen so a failed save
  // shows why, and so they can be removed.
  const unconfiguredIds = new Set(rows.filter(isMappingUnconfigured).map((r) => r.id));
  const orphanDrafts = drafts.filter((d) => d.id !== undefined && !unconfiguredIds.has(d.id));
  const savedSupplierNames = supplierNameOptions(rows);
  const draftsByKey = new Map(drafts.map((d) => [d.key, d]));
  /** An unconfigured row's draft, or its stored values while it has none. */
  const draftOfRow = (row: CcSupplierMapping): CcSupplierDraft =>
    draftsByKey.get(rowKey(row.id)) ?? {
      id: row.id,
      key: rowKey(row.id),
      matchValue: row.matchValue,
      supplierName: "",
    };
  // Listed rows without a draft are checked too, so a blank name shows its error once the field is left.
  const errorsByKey = supplierDraftErrorsByKey(rows, [
    ...drafts,
    ...groups.unconfigured.filter((r) => !draftsByKey.has(rowKey(r.id))).map(draftOfRow),
  ]);
  const errorsOf = (draft: CcSupplierDraft) => errorsByKey.get(draft.key) ?? { matchValue: null, supplierName: null };
  const hasErrors = drafts.some((d) => {
    const errors = errorsOf(d);
    return errors.matchValue !== null || errors.supplierName !== null;
  });
  const unconfiguredCount = newDrafts.length + orphanDrafts.length + groups.unconfigured.length;
  const nothingListed = unconfiguredCount === 0 && groups.configured.length === 0;
  // Whether the list is empty only because the mappings that match are turned off.
  const onlyInactiveMatch =
    nothingListed &&
    !showInactive &&
    groupSupplierMappings(sortedRows, { search, showInactive: true }).configured.length > 0;
  const isPending = (id: number) => saving || pendingIds.has(id);

  const forgetFailure = (key: string) =>
    setFailed((f) => {
      if (!(key in f)) return f;
      const rest = { ...f };
      delete rest[key];
      return rest;
    });

  /** Updates an unconfigured row's draft, and drops it once both fields are back as they were. */
  const editRow = (row: CcSupplierMapping, field: SupplierField, value: string) => {
    const key = rowKey(row.id);
    setDrafts((ds) => {
      const current = ds.find((d) => d.key === key) ?? {
        id: row.id,
        key,
        matchValue: row.matchValue,
        supplierName: "",
      };
      const next = { ...current, [field]: value };
      if (next.matchValue === row.matchValue && next.supplierName === "") return ds.filter((d) => d.key !== key);
      return ds.some((d) => d.key === key) ? ds.map((d) => (d.key === key ? next : d)) : [...ds, next];
    });
    forgetFailure(key);
  };

  const editDraft = (key: string, field: SupplierField, value: string) => {
    setDrafts((ds) => ds.map((d) => (d.key === key ? { ...d, [field]: value } : d)));
    forgetFailure(key);
  };

  const addNew = () => {
    newDraftCounter.current += 1;
    setDrafts((ds) => [{ key: `new-${newDraftCounter.current}`, matchValue: "", supplierName: "" }, ...ds]);
    if (isCollapsed("unconfigured")) toggleGroup("unconfigured");
  };

  const removeDraft = (key: string) => {
    setDrafts((ds) => ds.filter((d) => d.key !== key));
    forgetFailure(key);
  };

  const discard = () => {
    setDrafts([]);
    setFailed({});
    setTouched(new Set());
  };

  const touch = (key: string, field: SupplierField) => setTouched((t) => new Set(t).add(`${key}:${field}`));

  /** A field's problem once it's worth showing: a blank field only after it has been left. */
  const shownError = (draft: CcSupplierDraft, field: SupplierField) => {
    const error = errorsOf(draft)[field];
    return error && (draft[field].trim() !== "" || touched.has(`${draft.key}:${field}`)) ? error : null;
  };

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    // Promise chains, not try/finally: React Compiler skips a component with try/finally.
    const result = await runSupplierSave(planSupplierSave(rows, drafts), (op) =>
      op.kind === "add" ? create.mutateAsync(op.body) : configure.mutateAsync({ id: op.id, patch: op.patch }),
    )
      .finally(refreshMappings)
      .finally(() => {
        savingRef.current = false;
        setSaving(false);
        setConfirmingSave(false);
      });
    setDrafts((ds) => ds.filter((d) => !result.saved.includes(d.key)));
    setFailed(result.failed);
    const failedCount = Object.keys(result.failed).length;
    if (failedCount === 0) showSuccess(CC_SUPPLIER_SNACK.saved);
    else showWarning(CC_SUPPLIER_SNACK.partlySaved(result.saved.length, failedCount));
  };

  /** Runs one row's request, unless one is already running for it. */
  const runFor = async (id: number, work: () => Promise<void>) => {
    if (pendingRef.current.has(id)) return;
    pendingRef.current.add(id);
    setPendingIds(new Set(pendingRef.current));
    await work().finally(() => {
      pendingRef.current.delete(id);
      setPendingIds(new Set(pendingRef.current));
    });
  };

  /** Turns a mapping off at once, or asks before turning it on. */
  const changeActive = (row: CcSupplierMapping) => (row.active ? void setActive(row, false) : setEnabling(row));

  const setActive = (row: CcSupplierMapping, active: boolean) =>
    runFor(row.id, () =>
      toggleActive({ id: row.id, patch: { active } })
        .then(
          () => showSuccess(active ? CC_SUPPLIER_SNACK.enabled : CC_SUPPLIER_SNACK.disabled),
          (error) => showError(describeError(error)),
        )
        .finally(() => {
          if (active) setEnabling(null);
        }),
    );

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
        <TextField
          size="small"
          placeholder="Search mappings"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: 260 }}
          slotProps={{
            htmlInput: { "aria-label": "Search mappings", ref: searchRef },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon size={16} />
                </InputAdornment>
              ),
              endAdornment: search && (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    edge="end"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearch("");
                      searchRef.current?.focus();
                    }}
                  >
                    <XIcon size={14} />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
        <FormControlLabel
          control={
            <Switch size="small" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
          }
          label="Show inactive"
          slotProps={{ typography: { sx: { fontSize: 13 } } }}
        />
        <Box sx={{ flex: 1 }} />
        <Button
          variant="outlined"
          size="small"
          startIcon={<PlusIcon size={14} />}
          onClick={addNew}
          disabled={!mappings.data || saving}
        >
          Add mapping
        </Button>
        <Button
          variant="outlined"
          size="small"
          color="inherit"
          onClick={discard}
          disabled={drafts.length === 0 || saving}
        >
          Discard
        </Button>
        <Button
          variant="contained"
          size="small"
          onClick={() => setConfirmingSave(true)}
          disabled={drafts.length === 0 || hasErrors || saving || writing}
        >
          Save
        </Button>
      </Stack>

      {mappings.isLoading ? (
        <Skeleton variant="rectangular" height={220} sx={{ borderRadius: 1.5 }} />
      ) : mappings.isError ? (
        <ErrorNotice error={mappings.error} onRetry={() => void mappings.refetch()} retrying={mappings.isFetching}>
          Couldn&apos;t load the supplier mappings.
        </ErrorNotice>
      ) : rows.length === 0 && drafts.length === 0 ? (
        <Typography sx={{ fontSize: 13, color: "text.secondary", py: 3 }}>
          No supplier mappings yet. They appear here after a statement upload.
        </Typography>
      ) : onlyInactiveMatch ? (
        <Stack direction="row" spacing={1.5} alignItems="center" sx={{ py: 3 }}>
          <Typography sx={{ fontSize: 13, color: "text.secondary" }}>Only inactive mappings match.</Typography>
          <Button size="small" onClick={() => setShowInactive(true)}>
            Show inactive
          </Button>
        </Stack>
      ) : nothingListed ? (
        <Typography sx={{ fontSize: 13, color: "text.secondary", py: 3 }}>No mappings match.</Typography>
      ) : (
        <TableContainer sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
          <Table size="small" stickyHeader sx={{ tableLayout: "fixed", minWidth: TABLE_MIN_WIDTH }}>
            <colgroup>
              {COLUMNS.map((c) => (
                <col key={c.label} style={{ width: c.width }} />
              ))}
            </colgroup>
            <TableHead>
              <TableRow>
                {COLUMNS.map((c) => (
                  <TableCell
                    key={c.label}
                    align={c.label === "Actions" ? "right" : undefined}
                    sx={{ ...CELL, fontWeight: 700, whiteSpace: "nowrap" }}
                  >
                    {c.label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {unconfiguredCount > 0 && (
                <>
                  <ClaimGroupHeading
                    label="Unconfigured mappings"
                    count={unconfiguredCount}
                    note="needs a supplier name"
                    colSpan={COLUMNS.length}
                    collapsed={isCollapsed("unconfigured")}
                    onToggle={() => toggleGroup("unconfigured")}
                  />
                  {!isCollapsed("unconfigured") && (
                    <>
                      {newDrafts.map((d) => (
                        <Fragment key={d.key}>
                          <TableRow sx={WARNING_ACCENT}>
                            <TableCell sx={DRAFT_CELL}>
                              <DraftField
                                label="New match value"
                                value={d.matchValue}
                                error={shownError(d, "matchValue")}
                                disabled={saving}
                                onChange={(v) => editDraft(d.key, "matchValue", v)}
                                onBlur={() => touch(d.key, "matchValue")}
                              />
                            </TableCell>
                            <TableCell sx={DRAFT_CELL}>
                              <SupplierNameField
                                options={savedSupplierNames}
                                label="New supplier name"
                                value={d.supplierName}
                                error={shownError(d, "supplierName")}
                                disabled={saving}
                                onChange={(v) => editDraft(d.key, "supplierName", v)}
                                onBlur={() => touch(d.key, "supplierName")}
                              />
                            </TableCell>
                            <TableCell sx={DRAFT_CELL}>
                              <BesideField>
                                <StatusChip label="New" color="info" />
                              </BesideField>
                            </TableCell>
                            <TableCell sx={DRAFT_CELL} align="right">
                              <RowAction
                                title="Remove"
                                label="Remove new mapping"
                                disabled={saving}
                                onClick={() => removeDraft(d.key)}
                                icon={<XIcon size={16} />}
                              />
                            </TableCell>
                          </TableRow>
                          <FailureRow message={failed[d.key]} />
                        </Fragment>
                      ))}
                      {orphanDrafts.map((d) => (
                        <Fragment key={d.key}>
                          <TableRow sx={WARNING_ACCENT}>
                            <TableCell sx={DRAFT_CELL}>
                              <DraftField
                                label={`Match value for mapping ${d.id}`}
                                value={d.matchValue}
                                error={shownError(d, "matchValue")}
                                disabled={saving}
                                onChange={(v) => editDraft(d.key, "matchValue", v)}
                                onBlur={() => touch(d.key, "matchValue")}
                              />
                            </TableCell>
                            <TableCell sx={DRAFT_CELL}>
                              <SupplierNameField
                                options={savedSupplierNames}
                                label={`Supplier name for mapping ${d.id}`}
                                value={d.supplierName}
                                error={shownError(d, "supplierName")}
                                disabled={saving}
                                onChange={(v) => editDraft(d.key, "supplierName", v)}
                                onBlur={() => touch(d.key, "supplierName")}
                              />
                            </TableCell>
                            <TableCell sx={DRAFT_CELL}>
                              <BesideField>
                                <StatusChip label="Changed elsewhere" color="warning" />
                              </BesideField>
                            </TableCell>
                            <TableCell sx={DRAFT_CELL} align="right">
                              <RowAction
                                title="Remove"
                                label={`Remove draft for mapping ${d.id}`}
                                disabled={saving}
                                onClick={() => removeDraft(d.key)}
                                icon={<XIcon size={16} />}
                              />
                            </TableCell>
                          </TableRow>
                          <FailureRow message={failed[d.key]} />
                        </Fragment>
                      ))}
                      {groups.unconfigured.map((row) => {
                        const draft = draftOfRow(row);
                        return (
                          <UnconfiguredRow
                            key={row.id}
                            row={row}
                            matchValue={draft.matchValue}
                            supplierName={draft.supplierName}
                            matchValueError={shownError(draft, "matchValue")}
                            supplierNameError={shownError(draft, "supplierName")}
                            failure={failed[draft.key]}
                            fieldsDisabled={saving}
                            deleteDisabled={isPending(row.id)}
                            savedSupplierNames={savedSupplierNames}
                            onEdit={editRow}
                            onLeave={touch}
                            onDelete={setDeleting}
                          />
                        );
                      })}
                    </>
                  )}
                </>
              )}
              {groups.configured.length > 0 && (
                <>
                  <ClaimGroupHeading
                    label="Mappings"
                    count={groups.configured.length}
                    colSpan={COLUMNS.length}
                    collapsed={isCollapsed("configured")}
                    onToggle={() => toggleGroup("configured")}
                  />
                  {!isCollapsed("configured") &&
                    groups.configured.map((row) => (
                      <ConfiguredRow
                        key={row.id}
                        row={row}
                        pending={isPending(row.id)}
                        onActiveChange={changeActive}
                      />
                    ))}
                </>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {confirmingSave && (
        <CcSupplierConfirmDialog
          title="Save supplier names?"
          warning={CC_SUPPLIER_WARNING.save}
          confirmLabel="Save"
          pending={saving}
          onConfirm={() => void save()}
          onClose={() => setConfirmingSave(false)}
        />
      )}
      {enabling && (
        <CcSupplierConfirmDialog
          title="Enable mapping?"
          warning={CC_SUPPLIER_WARNING.enable}
          confirmLabel="Enable"
          pending={pendingIds.has(enabling.id)}
          onConfirm={() => void setActive(enabling, true)}
          onClose={() => setEnabling(null)}
        />
      )}
      {deleting && (
        <CcSupplierMappingDeleteDialog
          mapping={deleting}
          onDeleted={() => removeDraft(rowKey(deleting.id))}
          onClose={() => setDeleting(null)}
        />
      )}
    </Box>
  );
}

/**
 * An unconfigured mapping's editable row, with its failure under it. Its props are values and stable callbacks, so
 * typing in one row doesn't re-render the others.
 */
function UnconfiguredRow({
  row,
  matchValue,
  supplierName,
  matchValueError,
  supplierNameError,
  failure,
  fieldsDisabled,
  deleteDisabled,
  savedSupplierNames,
  onEdit,
  onLeave,
  onDelete,
}: {
  row: CcSupplierMapping;
  /** The draft's match value, or the stored one while there's no draft. */
  matchValue: string;
  /** The draft's supplier name, or blank while there's no draft. */
  supplierName: string;
  /** The match value's problem, once it's worth showing. */
  matchValueError: string | null;
  /** The supplier name's problem, once it's worth showing. */
  supplierNameError: string | null;
  /** Why the row's last save failed. */
  failure: string | undefined;
  fieldsDisabled: boolean;
  deleteDisabled: boolean;
  savedSupplierNames: string[];
  onEdit: (row: CcSupplierMapping, field: SupplierField, value: string) => void;
  onLeave: (key: string, field: SupplierField) => void;
  onDelete: (row: CcSupplierMapping) => void;
}) {
  const key = rowKey(row.id);
  return (
    <>
      <TableRow sx={WARNING_ACCENT}>
        <TableCell sx={DRAFT_CELL}>
          <DraftField
            label={`Match value for ${row.matchValue}`}
            value={matchValue}
            error={matchValueError}
            disabled={fieldsDisabled}
            onChange={(v) => onEdit(row, "matchValue", v)}
            onBlur={() => onLeave(key, "matchValue")}
          />
        </TableCell>
        <TableCell sx={DRAFT_CELL}>
          <SupplierNameField
            options={savedSupplierNames}
            label={`Supplier name for ${row.matchValue}`}
            value={supplierName}
            error={supplierNameError}
            disabled={fieldsDisabled}
            onChange={(v) => onEdit(row, "supplierName", v)}
            onBlur={() => onLeave(key, "supplierName")}
          />
        </TableCell>
        <TableCell sx={DRAFT_CELL}>
          <BesideField>
            <StatusChip label="No name" color="warning" />
          </BesideField>
        </TableCell>
        <TableCell sx={DRAFT_CELL} align="right">
          <RowAction
            title="Delete"
            label={`Delete mapping for ${row.matchValue}`}
            color="error"
            disabled={deleteDisabled}
            onClick={() => onDelete(row)}
            icon={<TrashIcon size={16} />}
          />
        </TableCell>
      </TableRow>
      <FailureRow message={failure} />
    </>
  );
}

/** A configured mapping's read-only row, with its Active switch. */
function ConfiguredRow({
  row,
  pending,
  onActiveChange,
}: {
  row: CcSupplierMapping;
  /** Whether a request for this row is running. */
  pending: boolean;
  onActiveChange: (row: CcSupplierMapping) => void;
}) {
  return (
    <TableRow hover>
      <TableCell sx={{ ...CELL, fontWeight: 600 }}>{row.matchValue}</TableCell>
      <TableCell sx={CELL}>{row.supplierName}</TableCell>
      <TableCell sx={CELL}>
        <FormControlLabel
          control={
            <Switch
              size="small"
              checked={row.active}
              disabled={pending}
              onChange={() => onActiveChange(row)}
              slotProps={{ input: { "aria-label": `Active: ${row.matchValue}` } }}
            />
          }
          label={row.active ? "Active" : "Inactive"}
          slotProps={{ typography: { sx: { fontSize: 12.5 } } }}
        />
      </TableCell>
      <TableCell sx={CELL} />
    </TableRow>
  );
}

/** What a draft row's field shows and reports. */
interface DraftFieldProps {
  label: string;
  value: string;
  error: string | null;
  disabled: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}

/** A text field in a draft row, with its problem under it. */
function DraftField({ label, value, error, disabled, onChange, onBlur }: DraftFieldProps) {
  return (
    <TextField
      size="small"
      fullWidth
      value={value}
      error={error !== null}
      helperText={error}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      slotProps={{ htmlInput: { "aria-label": label } }}
      sx={{ "& .MuiInputBase-input": DRAFT_INPUT_SX }}
    />
  );
}

/** A draft row's supplier name: any text, with the names already saved offered as it's typed. */
function SupplierNameField({
  options,
  label,
  value,
  error,
  disabled,
  onChange,
  onBlur,
}: DraftFieldProps & { options: string[] }) {
  return (
    <Autocomplete
      freeSolo
      fullWidth
      size="small"
      options={options}
      // The draft's text is all the field holds: no chosen option is kept, as one would outlive a Discard.
      value={null}
      inputValue={value}
      // Typing, clearing and choosing an option ("selectOption") all arrive here. A "reset" only echoes the text back.
      onInputChange={(_event, text, reason) => {
        if (reason !== "reset") onChange(text);
      }}
      disabled={disabled}
      // As specific as MUI's own small-size rules, so these win and the field matches the plain one.
      sx={{
        "& .MuiOutlinedInput-root.MuiInputBase-sizeSmall": { py: 0 },
        "& .MuiOutlinedInput-root.MuiInputBase-sizeSmall .MuiAutocomplete-input": DRAFT_INPUT_SX,
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          error={error !== null}
          helperText={error}
          onBlur={onBlur}
          slotProps={{ htmlInput: { ...params.inputProps, "aria-label": label } }}
        />
      )}
    />
  );
}

/** Centres a draft row's status or action on the field beside it, so a field's error doesn't move it. */
function BesideField({ end, children }: { end?: boolean; children: ReactNode }) {
  return (
    <Box
      sx={{ height: FIELD_HEIGHT, display: "flex", alignItems: "center", justifyContent: end ? "flex-end" : undefined }}
    >
      {children}
    </Box>
  );
}

/** A draft row's icon button, centred on the fields beside it, with its tooltip kept working while disabled. */
function RowAction({
  title,
  label,
  color,
  disabled,
  onClick,
  icon,
}: {
  title: string;
  label: string;
  color?: "error";
  disabled: boolean;
  onClick: () => void;
  icon: ReactNode;
}) {
  return (
    <BesideField end>
      <Tooltip title={title}>
        <span>
          <IconButton size="small" color={color} aria-label={label} disabled={disabled} onClick={onClick}>
            {icon}
          </IconButton>
        </span>
      </Tooltip>
    </BesideField>
  );
}

/** The reason a draft row failed to save, under that row. */
function FailureRow({ message }: { message: string | undefined }) {
  if (!message) return null;
  return (
    <TableRow sx={WARNING_ACCENT}>
      <TableCell colSpan={COLUMNS.length} sx={{ ...CELL, pt: 0, color: "error.main" }}>
        {message}
      </TableCell>
    </TableRow>
  );
}
