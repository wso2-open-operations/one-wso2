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

// How an earlier employment a relocation can carry service from reads: its
// name in the picker, and its details in the panel beside the option.

import { formatProfileDate } from "@features/my/api/derive";
import type { ServiceRecord } from "../api/useEditorLists";

/** The earlier employment's name, or "" when it has none. */
export function priorEmploymentName(record: ServiceRecord): string {
  return [record.firstName, record.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
}

/**
 * Its details as label and value, the People App's "Continuous Service
 * Record" fields, leaving out what it doesn't have — an empty additional
 * leads list comes back as "", which the People App showed as a blank row.
 */
export function priorEmploymentFields(record: ServiceRecord): [string, string][] {
  const additionalLeads = (record.additionalManagerEmails ?? "")
    .split(",")
    .map((email) => email.trim())
    .filter(Boolean)
    .join(", ");
  const fields: [string, string | null | undefined][] = [
    ["Employee ID", record.employeeId],
    ["Name", priorEmploymentName(record)],
    ["Designation", record.designation],
    ["Company", record.company],
    ["Work location", record.workLocation],
    ["Start date", formatProfileDate(record.startDate, "")],
    ["Lead", record.managerEmail],
    ["Additional leads", additionalLeads],
    ["Product group", record.businessUnit],
    ["Team", record.team],
    ["Sub team", record.subTeam],
    ["Unit", record.unit],
  ];
  return fields
    .map(([label, value]) => [label, value?.trim() ?? ""] as [string, string])
    .filter(([, value]) => value !== "");
}
