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

import { describe, expect, it } from "vitest";
import type { ControlStatus } from "@features/security/grc/modules/audit/types/audit";
import {
  CONTROL_STATUS_LABELS,
  STATUS_RESPONSIBLE_TEAM,
  type ResponsibleTeam,
} from "./controlStatus";

const EXPECTED: Record<ControlStatus, ResponsibleTeam | null> = {
  POPULATION_PENDING: "Internal",
  POPULATION_NEED_CLARIFICATION: "Internal",
  POPULATION_INTERNAL_REVIEW: "Compliance",
  POPULATION_UNDER_VALIDATION: "External Auditor",
  POPULATION_COMPLETE: "External Auditor",
  AWAITING_SAMPLE: "External Auditor",
  SUBMITTED_SAMPLE: "Internal",
  EVIDENCE_PENDING: "Internal",
  EVIDENCE_NEED_CLARIFICATION: "Internal",
  EVIDENCE_INTERNAL_REVIEW: "Compliance",
  EVIDENCE_UNDER_VALIDATION: "External Auditor",
  COMPLETE: null,
};

describe("STATUS_RESPONSIBLE_TEAM", () => {
  it.each(Object.entries(EXPECTED))("%s -> %s", (status, team) => {
    expect(STATUS_RESPONSIBLE_TEAM[status as ControlStatus]).toBe(team);
  });

  it("covers every status", () => {
    expect(Object.keys(STATUS_RESPONSIBLE_TEAM).sort()).toEqual(Object.keys(CONTROL_STATUS_LABELS).sort());
  });
});
