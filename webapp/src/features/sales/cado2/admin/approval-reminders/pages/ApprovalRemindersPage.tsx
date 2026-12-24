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

import type { JSX } from "react";
import { Alert, FormControlLabel, MenuItem, Skeleton, Stack, Switch, TextField, Typography } from "@wso2/oxygen-ui";
import { BellRingIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useCado2Toast } from "@features/sales/cado2/components/toast/toastContext";
import PageHeader from "@features/sales/cado2/components/page-header/PageHeader";
import SectionCard from "@features/sales/cado2/components/section-card/SectionCard";
import { changedText } from "@features/sales/cado2/quotes/form/draftForm";
import {
  useApprovalReminders,
  useSaveApprovalReminders,
} from "@features/sales/cado2/admin/approval-reminders/api/useApprovalReminders";

/** The days an Admin may choose (D208). */
const DAY_CHOICES = Array.from({ length: 14 }, (_, i) => i + 1);

const daysText = (n: number): string => (n === 1 ? "1 day" : `${n} days`);

/** The default the backend uses too. */
const DEFAULT_DAYS = 2;

/** The saved days, or the default when they're missing or out of range. */
const shownDays = (days: number | null | undefined): number =>
  typeof days === "number" && DAY_CHOICES.includes(days) ? days : DEFAULT_DAYS;

/**
 * CadO2 Admin → Approval Reminders (D208): when a quote waits with its
 * approvers longer than the chosen days, they are emailed again, then again
 * every as many days until they decide, 3 times at most. On by default,
 * after 2 days. It
 * rides on approval emails, so it says when those are off.
 */
export default function ApprovalRemindersPage(): JSX.Element {
  const setting = useApprovalReminders();
  const save = useSaveApprovalReminders();
  const notify = useCado2Toast();
  const days = shownDays(setting.data?.days);

  const change = (enabled: boolean, after: number) => {
    save.reset();
    save.mutate(
      { enabled, days: enabled ? after : undefined },
      {
        onSuccess: (saved) =>
          notify(saved.enabled ? `Reminders on: after ${daysText(saved.days)}` : "Approval reminders turned off"),
      },
    );
  };

  return (
    <Stack spacing={3} sx={{ maxWidth: 900 }}>
      <PageHeader title="Approval Reminders" />
      <SectionCard title="Remind Waiting Approvers" icon={<BellRingIcon size={16} />}>
        {setting.error ? (
          <ErrorNotice error={setting.error} onRetry={() => void setting.refetch()} retrying={setting.isFetching}>
            Couldn&apos;t load the approval reminders setting.
          </ErrorNotice>
        ) : setting.isPending ? (
          <Skeleton variant="rounded" height={140} aria-label="Loading the approval reminders setting" />
        ) : (
          <Stack spacing={1.5}>
            {!setting.data.configured ? (
              <Alert severity="warning">
                The email service isn&apos;t set up in this environment, so no reminder can be sent, whatever the
                switch says.
              </Alert>
            ) : !setting.data.emailsOn ? (
              <Alert severity="info">
                Approval emails are off (Admin → Email Notifications), so no reminder is sent until they are on.
              </Alert>
            ) : null}
            <FormControlLabel
              control={
                <Switch
                  checked={setting.data.enabled}
                  disabled={save.isPending}
                  onChange={(_, on) => change(on, days)}
                />
              }
              label={
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Send reminders to approvers
                </Typography>
              }
            />
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Typography variant="body2">Remind when a quote has waited with its approvers for</Typography>
              <TextField
                select
                size="small"
                value={days}
                disabled={save.isPending || !setting.data.enabled}
                onChange={(e) => change(true, Number(e.target.value))}
                sx={{ minWidth: 110 }}
                slotProps={{ htmlInput: { "aria-label": "Remind after" } }}
              >
                {DAY_CHOICES.map((n) => (
                  <MenuItem key={n} value={n}>
                    {daysText(n)}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              If a quote is still waiting for approval after {daysText(days)}, its approvers get a
              reminder email. They get another one{" "}
              {days === 1 ? "every day" : `every ${daysText(days)}`} until they approve or
              return the quote, up to 3 reminders in total. Weekends count as days.
            </Typography>
            {save.error ? (
              <ErrorNotice error={save.error}>Couldn&apos;t change the approval reminders.</ErrorNotice>
            ) : null}
            {setting.data.updatedByEmail && setting.data.updatedAt ? (
              <Typography variant="caption" color="text.secondary">
                Last changed {changedText(setting.data.updatedAt, setting.data.updatedByEmail)}
              </Typography>
            ) : null}
          </Stack>
        )}
      </SectionCard>
    </Stack>
  );
}
