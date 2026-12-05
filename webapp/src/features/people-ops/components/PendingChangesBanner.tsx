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

// The changes queued against an employee's record, shown above it — the
// People App's PendingChangesBanner.
//
// Without it the record reads as settled when it isn't: a change scheduled
// months ahead would be invisible until the day it lands, and whoever reads the
// record in between would be working from a value about to change.

import { useState } from "react";
import { Alert, Box, Button, Typography } from "@wso2/oxygen-ui";
import { ClockIcon } from "@wso2/oxygen-ui-icons-react";
import ConfirmationDialog, { type ConfirmationContent } from "@components/confirmation-dialog/ConfirmationDialog";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import { formatProfileDate } from "@features/my/api/derive";
import type { ScheduledChange } from "../api/peopleOpsTypes";
import { useCancelScheduledChange, useScheduledChanges } from "../api/useScheduledChanges";

/** Database column → the name a reader knows it by (the People App's COLUMN_LABELS). */
const COLUMN_LABELS: Record<string, string> = {
  epf: "EPF",
  company_id: "Company",
  work_location: "Work location",
  work_email: "Work email",
  start_date: "Start date",
  secondary_job_title: "Secondary job title",
  job_role: "Job role",
  external_designation: "External designation",
  manager_email: "Lead",
  probation_end_date: "Probation end date",
  agreement_end_date: "Agreement end date",
  employment_type_id: "Employment type",
  designation_id: "Designation",
  office_id: "Office",
  team_id: "Team",
  sub_team_id: "Sub team",
  business_unit_id: "Product group",
  unit_id: "Unit",
  house_id: "House",
  additional_manager_emails: "Additional leads",
};

const fieldsOf = (change: ScheduledChange) =>
  Object.keys(change.changes ?? {})
    .map((column) => COLUMN_LABELS[column] ?? column)
    .join(", ");

export default function PendingChangesBanner({
  employeeId,
  canCancel,
  enabled = true,
}: {
  employeeId: string;
  /** Cancelling is the same permission as editing the record: admin. */
  canCancel: boolean;
  /** Off for anyone the backend won't serve the list to. */
  enabled?: boolean;
}) {
  const scheduled = useScheduledChanges(employeeId, enabled);
  const cancel = useCancelScheduledChange(employeeId);
  const { showSuccess, showError } = useNotifications();
  const [confirming, setConfirming] = useState<ConfirmationContent | null>(null);

  // A failed lookup is said, not left looking like nothing is scheduled: a
  // change already queued would otherwise surprise whoever reads the record.
  // The People App said so too ("Error while fetching scheduled changes").
  if (scheduled.isError && !scheduled.data) {
    return (
      <Alert
        severity="warning"
        sx={{ mb: 2 }}
        action={
          <Button size="small" color="inherit" onClick={() => void scheduled.refetch()} disabled={scheduled.isFetching}>
            Try again
          </Button>
        }
      >
        Couldn&apos;t check for scheduled changes to this record.
      </Alert>
    );
  }
  const changes = scheduled.data ?? [];
  if (changes.length === 0) return null;

  const askCancel = (change: ScheduledChange) =>
    setConfirming({
      title: "Cancel scheduled change?",
      text: `${fieldsOf(change)} will no longer change on ${formatProfileDate(change.effectiveDate)}. The record stays as it is.`,
      confirmLabel: "Cancel change",
      cancelLabel: "Keep it",
      confirmColor: "error",
      confirmAction: () => {
        cancel
          .mutateAsync(change.id)
          .then(() => showSuccess("Scheduled change cancelled."))
          .catch((err: unknown) => showError(`Couldn't cancel the scheduled change. ${describeError(err)}`));
      },
    });

  return (
    <Box sx={{ mb: 2 }}>
      {changes.map((change) => (
        <Box
          key={change.id}
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 1.5,
            px: 2,
            py: 1.25,
            mb: 1,
            borderRadius: 1.5,
            border: 1,
            borderColor: "info.main",
            bgcolor: "action.hover",
          }}
        >
          <ClockIcon size={18} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 600 }}>
              {`${fieldsOf(change)} changes on ${formatProfileDate(change.effectiveDate)}`}
            </Typography>
            <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
              {`Scheduled by ${change.createdBy}`}
            </Typography>
          </Box>
          {canCancel && (
            <Button size="small" variant="text" color="inherit" onClick={() => askCancel(change)} disabled={cancel.isPending}>
              Cancel
            </Button>
          )}
        </Box>
      ))}
      <ConfirmationDialog content={confirming} onClose={() => setConfirming(null)} />
    </Box>
  );
}
