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

import type { NextStepLane, NextStepPerson, NextStepVerdict } from "../types";

/** How a verdict is shown: its word and the chip colour. */
export interface VerdictLook {
  label: string;
  color: "success" | "warning" | "error" | "default";
}

const VERDICT_LOOKS: Record<NextStepVerdict, VerdictLook> = {
  OK: { label: "Up to date", color: "success" },
  EMPTY: { label: "Empty", color: "error" },
  OUT_OF_STEP: { label: "Out of step", color: "warning" },
  VAGUE: { label: "Vague", color: "warning" },
  STALE: { label: "Stale", color: "warning" },
  NOT_APPLICABLE: { label: "Not needed", color: "default" },
};

/** The word and colour for a verdict; an unknown one reads as itself, uncoloured. */
export function verdictLook(verdict: string): VerdictLook {
  return VERDICT_LOOKS[verdict as NextStepVerdict] ?? { label: verdict, color: "default" };
}

/** The short name of a lane, for badges where its owner's role label does not fit. */
export const LANE_SHORT: Record<NextStepLane, string> = { AM: "AM", SE: "SE", PARTNER: "Partner" };

/** A person's name, else the part of their email before the @. */
export function personName(person: NextStepPerson | null | undefined): string {
  if (!person) return "Unassigned";
  if (person.name?.trim()) return person.name.trim();
  const at = person.email.indexOf("@");
  return at > 0 ? person.email.slice(0, at) : person.email;
}
