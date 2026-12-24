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

import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { authedGet } from "@api/http";
import { httpRetry } from "@api/errors";
import { cado2ServiceUrls } from "@config/apiConfig";
import { useCado2Basis } from "@features/sales/cado2/api/cado2Basis";
import { cado2Send } from "@features/sales/cado2/api/cado2Http";

/**
 * The approval reminders setting (D208): after how many days a step waiting
 * with its approvers is emailed to them again, then again every as many days.
 * Reminders go out only while approval emails are on (`emailsOn`) and the
 * environment can send email (`configured`).
 */
export interface ApprovalRemindersSetting {
  readonly enabled: boolean;
  readonly days: number;
  readonly emailsOn: boolean;
  readonly configured: boolean;
  readonly updatedByEmail: string | null;
  readonly updatedAt: string | null;
}

export interface ApprovalRemindersInput {
  readonly enabled: boolean;
  readonly days?: number;
}

const DOMAIN = "admin-approval-reminders";

export function useApprovalReminders(): UseQueryResult<ApprovalRemindersSetting, Error> {
  const { getToken, ready, key } = useCado2Basis();
  return useQuery<ApprovalRemindersSetting, Error>({
    queryKey: key(DOMAIN),
    queryFn: async () => authedGet<ApprovalRemindersSetting>(cado2ServiceUrls.adminApprovalReminders, await getToken()),
    enabled: ready,
    retry: httpRetry,
    // emailsOn comes from another Admin page (Email Notifications): read it
    // afresh each time this page opens, not from the cache.
    refetchOnMount: "always",
  });
}

/** Turns reminders on (after `days` days) or off; the next check uses it. */
export function useSaveApprovalReminders() {
  const { getToken, key } = useCado2Basis();
  const queryClient = useQueryClient();
  return useMutation<ApprovalRemindersSetting, Error, ApprovalRemindersInput>({
    mutationFn: async (input) =>
      cado2Send<ApprovalRemindersSetting>("PUT", cado2ServiceUrls.adminApprovalReminders, await getToken(), input),
    // A read that started before the save mustn't overwrite what was saved.
    onSuccess: async (saved) => {
      await queryClient.cancelQueries({ queryKey: key(DOMAIN) });
      queryClient.setQueryData(key(DOMAIN), saved);
    },
  });
}
