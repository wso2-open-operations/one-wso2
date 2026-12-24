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

import { useMemo } from "react";
import {
  Box,
  Card,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Skeleton,
  Stack,
  Typography,
} from "@wso2/oxygen-ui";
import {
  ArrowRightIcon,
  CalendarIcon,
  CircleCheckIcon,
  HistoryIcon,
  Share2Icon,
  XIcon,
} from "@wso2/oxygen-ui-icons-react";
import { useLeaveEmployees } from "@features/leave/api/useLeaveData";
import { employeeDisplayName } from "@features/leave/util/employeeName";
import { useEmployeeThumbnails } from "../api/useEmployeeThumbnails";
import { useParEmployeeSummary } from "../api/useParAdmin";
import {
  completedOn,
  formatClockTime,
  formatSummaryDate,
  newestCycleFirst,
  SHARED_BY_SYSTEM,
  sharedByEmail,
} from "../util/parEmployeeSummary";
import ParEmptyState from "./ParEmptyState";
import ParPersonAvatar from "./ParPersonAvatar";
import type { ParEmployeeSummary } from "../api/types";

const CAPTION_SX = { color: "text.secondary", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 };

// The Employee PAR Summary, for PAR admins: every PAR cycle the employee took part in, newest first, with whether
// their PAR is completed, when it last changed, and who shared it.
export default function ParEmployeeSummaryDialog({
  open,
  onClose,
  employeeEmail,
  employeeName,
}: {
  open: boolean;
  onClose: () => void;
  employeeEmail: string;
  employeeName: string;
}) {
  const summary = useParEmployeeSummary(employeeEmail, open);
  const employees = useLeaveEmployees(open);
  const thumbnailOf = useEmployeeThumbnails(open);
  const nameByEmail = useMemo(
    () => new Map(employees.data?.map((e) => [e.workEmail.toLowerCase(), employeeDisplayName(e)]) ?? []),
    [employees.data],
  );
  const nameOf = (email: string) => nameByEmail.get(email.toLowerCase()) ?? email;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="h6" component="span">
          Employee PAR Summary
        </Typography>
        <IconButton onClick={onClose} aria-label="close">
          <XIcon size={18} />
        </IconButton>
      </DialogTitle>
      <Divider />
      <DialogContent>
        <Stack spacing={2}>
          <Card variant="outlined" sx={{ p: 2 }}>
            <Stack direction="row" spacing={2} alignItems="center">
              <ParPersonAvatar src={thumbnailOf(employeeEmail)} sx={{ width: 56, height: 56 }}>
                {employeeName.charAt(0).toUpperCase()}
              </ParPersonAvatar>
              <Box>
                <Typography sx={{ fontWeight: 600 }}>{employeeName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {employeeEmail}
                </Typography>
              </Box>
            </Stack>
          </Card>

          {summary.isLoading && <Skeleton variant="rectangular" height={160} sx={{ borderRadius: 1.5 }} />}
          {summary.isError && <ParEmptyState text="Error occurred while retrieving employee PAR summary" />}
          {summary.isSuccess && summary.data.length === 0 && (
            <Stack alignItems="center" spacing={1} sx={{ py: 4, textAlign: "center", color: "text.secondary" }}>
              <HistoryIcon size={48} />
              <Typography variant="h6" color="text.secondary">
                No PAR History Available
              </Typography>
              <Typography variant="body2" color="text.secondary">
                No performance review cycles found for this employee.
              </Typography>
            </Stack>
          )}
          {summary.isSuccess &&
            newestCycleFirst(summary.data).map((cycle) => (
              <ParEmployeeSummaryCycle key={cycle.parCycleId} cycle={cycle} nameOf={nameOf} thumbnailOf={thumbnailOf} />
            ))}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}

function ParEmployeeSummaryCycle({
  cycle,
  nameOf,
  thumbnailOf,
}: {
  cycle: ParEmployeeSummary;
  nameOf: (email: string) => string;
  thumbnailOf: (email: string) => string | undefined;
}) {
  const completed = completedOn(cycle);
  const sharer = sharedByEmail(cycle);
  // A rating the system gave after a missed deadline names no person, so no photo either.
  const bySystem = sharer === SHARED_BY_SYSTEM;
  const sharerName = bySystem ? "Auto-assigned (deadline missed)" : sharer ? nameOf(sharer) : "Not Available";

  return (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
        <Typography sx={{ fontWeight: 600 }}>{cycle.parCycleName}</Typography>
        {cycle.parCycleStatus === "OPEN" && <Chip label="Active" size="small" color="primary" />}
      </Stack>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ color: "text.secondary" }}>
        <CalendarIcon size={16} />
        <Typography variant="body2">{formatSummaryDate(cycle.parCycleStartDate)}</Typography>
        <ArrowRightIcon size={14} />
        <Typography variant="body2">{formatSummaryDate(cycle.parCycleEndDate)}</Typography>
      </Stack>

      {completed ? (
        <>
          <Chip
            icon={<CircleCheckIcon size={16} />}
            label={`Completed on: ${formatClockTime(completed)}`}
            size="small"
            variant="outlined"
            color="success"
            sx={{ mt: 1.5, fontWeight: 600 }}
          />
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mt: 1.5 }}>
            <Box sx={{ color: "primary.main", display: "flex" }}>
              <Share2Icon size={18} />
            </Box>
            {sharer && !bySystem && (
              <ParPersonAvatar src={thumbnailOf(sharer)} sx={{ width: 32, height: 32 }}>
                {sharerName.charAt(0).toUpperCase()}
              </ParPersonAvatar>
            )}
            <Box>
              <Typography variant="caption" sx={{ ...CAPTION_SX, display: "block" }}>
                PAR Shared By
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {sharerName}
              </Typography>
            </Box>
          </Stack>
        </>
      ) : (
        <Typography variant="caption" sx={{ ...CAPTION_SX, display: "block", mt: 1.5 }}>
          PAR Awaiting Completion
        </Typography>
      )}
    </Card>
  );
}
