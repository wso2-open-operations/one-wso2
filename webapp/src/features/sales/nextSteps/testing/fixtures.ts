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

// TESTS ONLY: Next Steps answers shaped as echo-backend sends them.

import type { DealNextSteps, NextStepField, NextStepLaneView, NextStepTask } from "../types";

export const OPPORTUNITY_ID = "006E200000AAAAAIAA";

export function field(overrides: Partial<NextStepField> = {}): NextStepField {
  return {
    field: "NextStep",
    label: "Next Step",
    value: "Follow up",
    maxLength: 255,
    missing: false,
    unchangedSince: "2026-12-01T09:00:00Z",
    verdict: "VAGUE",
    reason: '"Follow up" says too little: name the action, who is doing it, and by when.',
    suggested: "Deep-dive with the platform team — Amal — by 18 Dec 2026",
    ...overrides,
  };
}

export function task(overrides: Partial<NextStepTask> = {}): NextStepTask {
  return {
    id: 1,
    opportunityId: OPPORTUNITY_ID,
    lane: "AM",
    action: "Deep-dive with the platform team",
    responsible: { name: "Amal", email: "amal@example.com", source: "SALESFORCE" },
    stakeholders: [{ name: "Priya", title: "Head of Platform" }],
    dueDate: "2026-12-18",
    askPoints: [{ text: "Who signs off?" }],
    status: "OPEN",
    origin: "MANUAL",
    overdue: false,
    createdBy: "amal@example.com",
    createdAt: "2026-12-17T09:00:00Z",
    updatedBy: "amal@example.com",
    updatedAt: "2026-12-17T09:00:00Z",
    completedBy: null,
    completedAt: null,
    canEdit: true,
    ...overrides,
  };
}

export function lane(overrides: Partial<NextStepLaneView> = {}): NextStepLaneView {
  return {
    lane: "AM",
    label: "Account Manager",
    applies: true,
    owner: { name: "Amal", email: "amal@example.com", source: "SALESFORCE" },
    fields: [
      field(),
      field({
        field: "Next_Steps_N__c",
        label: "Next Steps (Long)",
        value: null,
        maxLength: 131072,
        verdict: "EMPTY",
        reason: "Empty in Salesforce.",
        suggested: "17 Dec 2026 (from Echo)\n• Deep-dive with the platform team — Amal — by 18 Dec 2026",
      }),
    ],
    verdict: "VAGUE",
    reason: '"Follow up" says too little.',
    tasks: [task()],
    canEdit: true,
    canSync: true,
    ...overrides,
  };
}

export function deal(overrides: Partial<DealNextSteps> = {}): DealNextSteps {
  return {
    opportunityId: OPPORTUNITY_ID,
    name: "Acme IAM",
    accountName: "Acme",
    stageName: "Qualify",
    isClosed: false,
    partnerName: null,
    syncEnabled: true,
    canAssignPartner: true,
    lanes: [
      lane(),
      lane({
        lane: "SE",
        label: "Sales Engineer",
        owner: { email: "sena@example.com", source: "SALESFORCE" },
        fields: [
          field({
            field: "SE_Next_Step__c",
            label: "SE Next Step",
            value: null,
            maxLength: 131072,
            verdict: "EMPTY",
            reason: "Empty in Salesforce. Add a next step here first.",
            suggested: null,
          }),
        ],
        verdict: "EMPTY",
        tasks: [],
        canSync: false,
      }),
      lane({
        lane: "PARTNER",
        label: "Partner (CDM)",
        applies: false,
        owner: null,
        fields: [
          field({
            field: "Partner_Next_Step__c",
            label: "Partner Next Step",
            value: null,
            maxLength: 131072,
            verdict: "NOT_APPLICABLE",
            reason: "No partner is involved in this deal.",
            suggested: null,
          }),
        ],
        verdict: "NOT_APPLICABLE",
        reason: "No partner is involved in this deal.",
        tasks: [],
      }),
    ],
    ...overrides,
  };
}
