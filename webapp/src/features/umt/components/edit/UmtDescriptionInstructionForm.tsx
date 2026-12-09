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

import { type RefObject, useEffect, useMemo, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  DataGrid,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  Link,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { PlusIcon, TrashIcon } from "@wso2/oxygen-ui-icons-react";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type {
  UmtBehaviorChangeRequest,
  UmtProductDescriptionRequest,
  UmtUpdateProduct,
  UmtUpdateSummary,
} from "../../api/umtUpdates";
import { useUmtSaveDescriptionInstruction } from "../../api/useUmtDescriptionInstruction";
import { umtProductHasDescriptionInstruction } from "../../lib/umtDescriptionInstruction";
import { GridCellContent } from "../umtViewSectionPrimitives";
import { UMT_ALL_ROWS_GRID_PROPS } from "../../lib/umtGrid";

const { DataGrid: DataGridComponent } = DataGrid;

// Verification/approval documentation links.
// TODO: move these links out of the code, into runtime config (public/config.js).
const DESCRIPTION_DOC_LINK = "https://sites.google.com/wso2.com/updatemanagertool/home#h.6kt0o1wzf1y1";
const BEHAVIOR_CHANGE_APPROVAL_LINK = "https://sites.google.com/wso2.com/updatemanagertool/home#h.g836jj6cxa2r";

type ProductWithId = UmtUpdateProduct & { productId: string | number };

interface DescriptionInstructionRow {
  productId: string | number;
  productName: string | null;
  version: string | null;
  description: string;
  instruction: string;
}

function toRow(product: ProductWithId): DescriptionInstructionRow {
  return {
    productId: product.productId,
    productName: product.product?.name ?? null,
    version: product.product?.version ?? null,
    description: product.description ?? "",
    instruction: product.instruction ?? "",
  };
}

// Saves the form, and resolves true once the save went through.
export type UmtDescriptionInstructionSave = () => Promise<boolean>;

// Shared by the Description and Instruction step and the Validate step: both
// steps operate on the exact same products/description/instruction/
// behavior-change data and the exact same two backend calls
// (PUT /products/details, PUT /update/{id}), so both step wrappers mount
// this one component instead of duplicating it.
//
// The Description and Instruction step saves the form with the step's own
// Next instead of a Save button here. It passes saveRef, which hides the Save
// button and receives the form's save, and onSaveBlockerChange, which receives
// what stops a save (null when nothing does, undefined once the form is gone).
export default function UmtDescriptionInstructionForm({
  id,
  update,
  onDirtyChange,
  saveRef,
  onSaveBlockerChange,
}: {
  id: string;
  update: UmtUpdateSummary;
  // Reports unsaved changes, so Validate can hold Proceed until they're saved.
  onDirtyChange?: (dirty: boolean) => void;
  saveRef?: RefObject<UmtDescriptionInstructionSave | null>;
  onSaveBlockerChange?: (blocker: string | null | undefined) => void;
}) {
  const { showSuccess, showError } = useNotifications();
  const saveMutation = useUmtSaveDescriptionInstruction(id);
  const products = useMemo(
    () => (update.products ?? []).filter((p): p is ProductWithId => p.productId != null),
    [update.products],
  );

  // ---- Hotfix branch state, seeded/kept in sync from the first product ----
  const firstProduct = products[0];
  const [hotfixDescription, setHotfixDescription] = useState(firstProduct?.description ?? "");
  const [hotfixInstruction, setHotfixInstruction] = useState(firstProduct?.instruction ?? "");
  const [lastHotfixSignal, setLastHotfixSignal] = useState(
    `${firstProduct?.description ?? ""} ${firstProduct?.instruction ?? ""}`,
  );
  const hotfixSignal = `${firstProduct?.description ?? ""} ${firstProduct?.instruction ?? ""}`;
  if (hotfixSignal !== lastHotfixSignal) {
    setLastHotfixSignal(hotfixSignal);
    setHotfixDescription(firstProduct?.description ?? "");
    setHotfixInstruction(firstProduct?.instruction ?? "");
  }

  // ---- Non-hotfix rows table, reseeded on a confirmed save or a different
  // update — never just because the backend product list's array reference
  // changed. `["umt-update"]` is invalidated by many unrelated mutations
  // elsewhere on this page (mark as duplicate, testing saves, lifecycle
  // transitions, ...), each handing back a structurally-new (even if
  // content-identical) product list; reseeding on that alone would silently
  // discard rows the user added/removed locally but hadn't saved yet. ----
  const initialRows = useMemo(
    () => products.filter(umtProductHasDescriptionInstruction).map(toRow),
    [products],
  );
  const [rows, setRows] = useState<DescriptionInstructionRow[]>(initialRows);
  const [isRowsDirty, setIsRowsDirty] = useState(false);
  const [lastInitialRows, setLastInitialRows] = useState(initialRows);
  const [lastId, setLastId] = useState(id);
  if (id !== lastId) {
    setLastId(id);
    setLastInitialRows(initialRows);
    setRows(initialRows);
    setIsRowsDirty(false);
  } else if (!isRowsDirty && initialRows !== lastInitialRows) {
    setLastInitialRows(initialRows);
    setRows(initialRows);
  }

  const shownProductIds = useMemo(() => new Set(rows.map((row) => row.productId)), [rows]);
  const missingProducts = useMemo(
    () => products.filter((product) => !shownProductIds.has(product.productId)),
    [products, shownProductIds],
  );

  // ---- Add modal state ----
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isProductSpecific, setIsProductSpecific] = useState(false);
  const [commonDescription, setCommonDescription] = useState("");
  const [commonInstruction, setCommonInstruction] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [productDescription, setProductDescription] = useState("");
  const [productInstruction, setProductInstruction] = useState("");
  const isSingleProductUpdate = products.length === 1;

  function closeAddModal() {
    setIsAddModalOpen(false);
    setIsProductSpecific(false);
    setCommonDescription("");
    setCommonInstruction("");
    setSelectedProductId(null);
    setProductDescription("");
    setProductInstruction("");
  }

  function handleAddModalSave() {
    if (isProductSpecific) {
      const product = missingProducts.find((p) => String(p.productId) === selectedProductId);
      if (!product) return;
      setRows((prev) => [
        ...prev,
        {
          productId: product.productId,
          productName: product.product?.name ?? null,
          version: product.product?.version ?? null,
          description: productDescription.trim(),
          instruction: productInstruction.trim(),
        },
      ]);
    } else {
      setRows((prev) => [
        ...prev,
        ...missingProducts.map((product) => ({
          productId: product.productId,
          productName: product.product?.name ?? null,
          version: product.product?.version ?? null,
          description: commonDescription.trim(),
          instruction: commonInstruction.trim(),
        })),
      ]);
    }
    setIsRowsDirty(true);
    closeAddModal();
  }

  const isAddSaveDisabled = isProductSpecific
    ? !selectedProductId || !productDescription.trim() || !productInstruction.trim()
    : !commonDescription.trim() || !commonInstruction.trim();

  // ---- Verification checkbox (not backend-persisted; reset after save) ----
  const [isDescriptionVerified, setIsDescriptionVerified] = useState(false);

  // ---- Behavior-change block, seeded/kept in sync from the backend ----
  // (unlike the verification checkbox above, these ARE backend-persisted,
  // so they must not be force-reset after a successful save.)
  const backendBehaviorChanged = update.productBehaviourChanges ?? false;
  // Not stored separately: a saved behaviour change was approved, since Save
  // requires the approval box for one.
  const backendBehaviorChangeApproved = backendBehaviorChanged;
  const [isBehaviorChanged, setIsBehaviorChanged] = useState<"Yes" | "No">(backendBehaviorChanged ? "Yes" : "No");
  const [isBehaviorChangeApproved, setIsBehaviorChangeApproved] = useState(backendBehaviorChangeApproved);
  const [lastBackendBehaviorChanged, setLastBackendBehaviorChanged] = useState(backendBehaviorChanged);
  const [lastBackendBehaviorChangeApproved, setLastBackendBehaviorChangeApproved] = useState(backendBehaviorChangeApproved);
  if (
    backendBehaviorChanged !== lastBackendBehaviorChanged ||
    backendBehaviorChangeApproved !== lastBackendBehaviorChangeApproved
  ) {
    setLastBackendBehaviorChanged(backendBehaviorChanged);
    setLastBackendBehaviorChangeApproved(backendBehaviorChangeApproved);
    setIsBehaviorChanged(backendBehaviorChanged ? "Yes" : "No");
    setIsBehaviorChangeApproved(backendBehaviorChangeApproved);
  }

  // A save sends the form as it is when the save starts. The inputs stay
  // disabled until it ends, so no edit is made that the save would leave out.
  const isSaving = saveMutation.isPending;

  // Every product has to be covered by a row: a save carries exactly the rows
  // shown, so a product left out would have nothing saved for it.
  const isSaveDisabled =
    rows.length === 0 ||
    missingProducts.length > 0 ||
    !isDescriptionVerified ||
    (isBehaviorChanged === "Yes" && !isBehaviorChangeApproved);

  // What would be lost by leaving the step: rows added or removed, a hotfix's
  // description or instruction that differs from the saved one, or a
  // behaviour-change answer that differs from the saved one.
  const isHotfixDirty =
    Boolean(update.isHotfix) &&
    (hotfixDescription !== (firstProduct?.description ?? "") || hotfixInstruction !== (firstProduct?.instruction ?? ""));
  const isBehaviorDirty = !update.isHotfix && (isBehaviorChanged === "Yes") !== backendBehaviorChanged;
  const isDirty = isRowsDirty || isHotfixDirty || isBehaviorDirty;
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  async function handleSave(): Promise<boolean> {
    const productsPayload: UmtProductDescriptionRequest[] = rows.map((row) => ({
      productId: row.productId,
      description: row.description,
      instruction: row.instruction,
    }));
    const behaviorChange: UmtBehaviorChangeRequest = {
      productBehaviourChanges: isBehaviorChanged === "Yes",
    };
    try {
      await saveMutation.mutateAsync({ products: productsPayload, behaviorChange });
      showSuccess("Description and instructions saved.");
      setIsDescriptionVerified(false);
      setIsRowsDirty(false);
      return true;
    } catch (error) {
      showError(`Failed to save description and instructions. ${describeError(error)}`);
      return false;
    }
  }

  // A hotfix must have a description, and saving a blank one would overwrite
  // the real one. It needs an instruction too: like every update, it can't
  // leave its state while a product lacks one (isDescriptionInstructionComplete).
  const isHotfixDescriptionBlank = !hotfixDescription.trim();
  const isHotfixInstructionBlank = !hotfixInstruction.trim();

  async function handleSaveHotfix(): Promise<boolean> {
    if (isHotfixDescriptionBlank || isHotfixInstructionBlank) return false;
    const productsPayload: UmtProductDescriptionRequest[] = products.map((product) => ({
      productId: product.productId,
      description: hotfixDescription,
      instruction: hotfixInstruction,
    }));
    try {
      await saveMutation.mutateAsync({ products: productsPayload, behaviorChange: null });
      showSuccess("Hotfix description and instruction saved.");
      return true;
    } catch (error) {
      showError(`Failed to save hotfix description and instruction. ${describeError(error)}`);
      return false;
    }
  }

  // What stops a save, worded for the step's Next, which saves the form.
  const saveBlocker = update.isHotfix
    ? isHotfixDescriptionBlank
      ? "Add a hotfix description before proceeding."
      : isHotfixInstructionBlank
        ? "Add a hotfix instruction before proceeding."
        : null
    : rows.length === 0 || missingProducts.length > 0
      ? "Every product needs a description and instruction before proceeding."
      : !isDescriptionVerified
        ? "Tick the box to verify the descriptions before proceeding."
        : isBehaviorChanged === "Yes" && !isBehaviorChangeApproved
          ? "Tick the behavioral change approval before proceeding."
          : null;
  useEffect(() => {
    onSaveBlockerChange?.(saveBlocker);
  }, [saveBlocker, onSaveBlockerChange]);
  // Gone, so nothing is left to save.
  useEffect(() => () => onSaveBlockerChange?.(undefined), [onSaveBlockerChange]);

  // Handed over after every render, so the step's Next saves the current text.
  useEffect(() => {
    if (saveRef) saveRef.current = update.isHotfix ? handleSaveHotfix : handleSave;
  });
  useEffect(
    () => () => {
      if (saveRef) saveRef.current = null;
    },
    [saveRef],
  );

  if (update.isHotfix) {
    return (
      <Stack spacing={3}>
        <TextField
          label="Hotfix Description"
          value={hotfixDescription}
          onChange={(event) => setHotfixDescription(event.target.value)}
          disabled={isSaving}
          required
          helperText={isHotfixDescriptionBlank ? "Add a hotfix description." : undefined}
          fullWidth
          multiline
          minRows={4}
          maxRows={12}
        />
        <TextField
          label="Hotfix Instruction"
          value={hotfixInstruction}
          onChange={(event) => setHotfixInstruction(event.target.value)}
          disabled={isSaving}
          required
          helperText={isHotfixInstructionBlank ? "Add a hotfix instruction." : undefined}
          fullWidth
          multiline
          minRows={4}
          maxRows={12}
        />
        {!saveRef && (
          <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
            <Button
              variant="contained"
              disabled={isHotfixDescriptionBlank || isHotfixInstructionBlank}
              loading={saveMutation.isPending}
              onClick={() => void handleSaveHotfix()}
            >
              Save
            </Button>
          </Stack>
        )}
      </Stack>
    );
  }

  const columns: DataGrid.GridColDef[] = [
    {
      field: "productName",
      headerName: "Product Name",
      flex: 2,
      sortable: false,
      renderCell: (params) => (
        <GridCellContent alignTop>{params.row.productName ?? "N/A"}</GridCellContent>
      ),
    },
    {
      field: "version",
      headerName: "Version",
      flex: 1,
      sortable: false,
      renderCell: (params) => (
        <GridCellContent alignTop>{params.row.version ?? "N/A"}</GridCellContent>
      ),
    },
    {
      field: "description",
      headerName: "Description",
      flex: 3,
      sortable: false,
      renderCell: (params) => (
        <GridCellContent alignTop>
          <Box sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{params.row.description}</Box>
        </GridCellContent>
      ),
    },
    {
      field: "instruction",
      headerName: "Instruction",
      flex: 3,
      sortable: false,
      renderCell: (params) => (
        <GridCellContent alignTop>
          <Box sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{params.row.instruction}</Box>
        </GridCellContent>
      ),
    },
    {
      field: "delete",
      headerName: "",
      width: 52,
      sortable: false,
      renderCell: (params) => (
        <GridCellContent alignTop>
          <IconButton
            aria-label="Delete row"
            size="small"
            disabled={isSaving}
            onClick={() => {
              setRows((prev) => prev.filter((row) => row.productId !== params.row.productId));
              setIsRowsDirty(true);
            }}
          >
            <TrashIcon size={16} />
          </IconButton>
        </GridCellContent>
      ),
    },
  ];

  return (
    <Stack spacing={3}>
      <Box>
        <DataGridComponent
          autoHeight
          {...UMT_ALL_ROWS_GRID_PROPS}
          columnHeaderHeight={40}
          columns={columns}
          disableColumnMenu
          disableRowSelectionOnClick
          getRowHeight={() => "auto"}
          getRowId={(row: DescriptionInstructionRow) => row.productId}
          hideFooter
          rows={rows}
        />
      </Box>

      <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
        <Button
          variant="outlined"
          startIcon={<PlusIcon size={16} />}
          disabled={missingProducts.length === 0 || isSaving}
          onClick={() => setIsAddModalOpen(true)}
        >
          Description and Instructions
        </Button>
        <Button
          variant="outlined"
          disabled={rows.length === 0 || isSaving}
          onClick={() => {
            setRows([]);
            setIsRowsDirty(true);
          }}
        >
          Clear All
        </Button>
        {missingProducts.length === 0 && products.length > 0 && (
          <Typography variant="body2" color="text.secondary">
            All products already have a description and instruction.
          </Typography>
        )}
        {missingProducts.length > 0 && (
          <Typography variant="body2" color="text.secondary">
            Every product needs a description and instruction before {saveRef ? "proceeding" : "saving"}.
          </Typography>
        )}
      </Stack>

      <Divider />

      {/* Wrapped so the outer Stack's spacing doesn't reset the label's negative
          margin, which lines the checkbox up with the text around it. */}
      <Stack>
        <FormControlLabel
          required
          disabled={isSaving}
          control={
            <Checkbox checked={isDescriptionVerified} onChange={(event) => setIsDescriptionVerified(event.target.checked)} />
          }
          label={
            <>
              I verify that the descriptions cover the General Description, Implementation details and Impact, as the{" "}
              <Link href={DESCRIPTION_DOC_LINK} target="_blank" rel="noopener noreferrer" underline="none">
                Update Manager Tool documentation
              </Link>{" "}
              explains.
            </>
          }
        />
      </Stack>

      {/* One block, so the question sits next to its answers. Wrapped for the
          same reason as the checkbox above. */}
      <Stack>
        <Typography variant="body1">
          Does this update change the behavior of the product? If so, have you got this approved from the leads?{" "}
          <Link href={BEHAVIOR_CHANGE_APPROVAL_LINK} target="_blank" rel="noopener noreferrer" underline="none">
            Read more
          </Link>
          .
        </Typography>
        <RadioGroup
          row
          value={isBehaviorChanged}
          onChange={(event) => {
            const value = event.target.value as "Yes" | "No";
            setIsBehaviorChanged(value);
            if (value === "No") setIsBehaviorChangeApproved(false);
          }}
        >
          <FormControlLabel value="Yes" control={<Radio />} label="Yes" disabled={isSaving} />
          <FormControlLabel value="No" control={<Radio />} label="No" disabled={isSaving} />
        </RadioGroup>
        {isBehaviorChanged === "Yes" && (
          // Indented, as it follows up on the Yes answer above it
          <Box sx={{ ml: 3 }}>
            <FormControlLabel
              required
              disabled={isSaving}
              control={
                <Checkbox
                  checked={isBehaviorChangeApproved}
                  onChange={(event) => setIsBehaviorChangeApproved(event.target.checked)}
                />
              }
              label="Behavioral change approved by BU CS lead and EM/Architecture Owner/Product Manager."
            />
          </Box>
        )}
      </Stack>

      {!saveRef && (
        <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
          <Button variant="contained" disabled={isSaveDisabled} loading={saveMutation.isPending} onClick={() => void handleSave()}>
            Save
          </Button>
        </Stack>
      )}

      <Dialog open={isAddModalOpen} onClose={closeAddModal} fullWidth maxWidth="sm">
        <DialogTitle>Add Description and Instructions</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {!isSingleProductUpdate && (
              <FormControlLabel
                control={
                  <Checkbox checked={isProductSpecific} onChange={(event) => setIsProductSpecific(event.target.checked)} />
                }
                label="Product Specific"
              />
            )}
            {isProductSpecific ? (
              <>
                <Autocomplete<string, false, false, false>
                  options={missingProducts.map((product) => String(product.productId))}
                  getOptionLabel={(value) => {
                    const product = missingProducts.find((p) => String(p.productId) === value);
                    return product ? `${product.product?.name ?? "N/A"} - ${product.product?.version ?? "N/A"}` : value;
                  }}
                  value={selectedProductId}
                  onChange={(_event, value) => setSelectedProductId(value)}
                  renderInput={(params) => <TextField {...params} label="Select Product" required />}
                />
                <TextField
                  label="Product Description"
                  value={productDescription}
                  onChange={(event) => setProductDescription(event.target.value)}
                  fullWidth
                  multiline
                  minRows={4}
                  maxRows={12}
                  required
                />
                <TextField
                  label="Product Instructions"
                  value={productInstruction}
                  onChange={(event) => setProductInstruction(event.target.value)}
                  fullWidth
                  multiline
                  minRows={4}
                  maxRows={12}
                  required
                />
              </>
            ) : (
              <>
                <TextField
                  label="Common Description"
                  value={commonDescription}
                  onChange={(event) => setCommonDescription(event.target.value)}
                  fullWidth
                  multiline
                  minRows={4}
                  maxRows={12}
                  required
                />
                <TextField
                  label="Common Instructions"
                  value={commonInstruction}
                  onChange={(event) => setCommonInstruction(event.target.value)}
                  fullWidth
                  multiline
                  minRows={4}
                  maxRows={12}
                  required
                />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeAddModal}>Cancel</Button>
          <Button variant="contained" disabled={isAddSaveDisabled} onClick={handleAddModalSave}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
