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

import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
} from "@wso2/oxygen-ui";
import { useId } from "react";

/**
 * Asks before a supplier mapping change that renames suppliers on new transactions. Stays open, with its buttons
 * disabled, while the change runs.
 */
export function CcSupplierConfirmDialog({
  title,
  warning,
  confirmLabel,
  pending,
  onConfirm,
  onClose,
}: {
  /** The question the dialog asks. */
  title: string;
  /** What the change does that cannot be undone. */
  warning: string;
  /** The confirm button's label. */
  confirmLabel: string;
  /** Whether the change is running. */
  pending: boolean;
  /** Called to make the change. */
  onConfirm: () => void;
  /** Called to close the dialog without the change. */
  onClose: () => void;
}) {
  const titleId = useId();
  return (
    <Dialog open onClose={pending ? undefined : onClose} aria-labelledby={titleId}>
      <DialogTitle id={titleId}>{title}</DialogTitle>
      <DialogContent>
        <Alert severity="warning">{warning}</Alert>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={pending} color="inherit">
          Cancel
        </Button>
        <Button
          variant="contained"
          autoFocus
          onClick={onConfirm}
          disabled={pending}
          startIcon={pending ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
