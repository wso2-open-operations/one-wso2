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

import { useNotifications } from "@context/notifications/NotificationsContext";
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@wso2/oxygen-ui";
import { useId, useRef } from "react";
import { describeError } from "../util/financeError";
import type { CcSupplierMapping } from "./ccTypes";
import { CC_SUPPLIER_SNACK } from "./ccUiText";
import { useCcDeleteSupplierMapping } from "./useCcMutations";

/**
 * Asks before deleting an unconfigured supplier mapping. Stays open while the delete runs, and on a failure, which
 * it shows inside.
 */
export function CcSupplierMappingDeleteDialog({
  mapping,
  onDeleted,
  onClose,
}: {
  /** The mapping to delete. */
  mapping: CcSupplierMapping;
  /** Called once the mapping is deleted, before `onClose`. */
  onDeleted: () => void;
  /** Called when the dialog is done, deleted or not. */
  onClose: () => void;
}) {
  const remove = useCcDeleteSupplierMapping();
  const { showSuccess } = useNotifications();
  const titleId = useId();
  // Read before each request, so a second click in the same tick finds the first one running.
  const deletingRef = useRef(false);

  const handleDelete = () => {
    if (deletingRef.current) return;
    deletingRef.current = true;
    remove.mutate(mapping.id, {
      onSuccess: () => {
        showSuccess(CC_SUPPLIER_SNACK.deleted);
        onDeleted();
        onClose();
      },
      onSettled: () => {
        deletingRef.current = false;
      },
    });
  };

  return (
    <Dialog open onClose={remove.isPending ? undefined : onClose} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>Delete mapping?</DialogTitle>
      <DialogContent>
        {remove.isError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {describeError(remove.error)}
          </Alert>
        )}
        <DialogContentText>
          The mapping for <strong>{mapping.matchValue}</strong> will be removed. Transactions keep their supplier
          names.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={remove.isPending} color="inherit">
          Cancel
        </Button>
        <Button
          variant="contained"
          color="error"
          autoFocus
          onClick={handleDelete}
          disabled={remove.isPending}
          startIcon={remove.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          Delete
        </Button>
      </DialogActions>
    </Dialog>
  );
}
