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

import { useState } from "react";
import type { Handover } from "../api/leaveTypes";
import {
  EMPTY_HANDOVER,
  emergencyContactProblem,
  handoverProblem,
  toEmergencyContactPayload,
  toHandoverPayload,
  type HandoverDraft,
} from "../util/handover";

/** The handover rows, the emergency number and whether to show what's missing. */
export interface HandoverForm {
  /** Spread onto <HandoverSection>. */
  sectionProps: {
    /** The handover rows as entered; a row's person is null until chosen. */
    handovers: HandoverDraft[];
    /** Replaces the rows, e.g. when a row is added, edited or removed. */
    onHandoversChange: (next: HandoverDraft[]) => void;
    /** The emergency contact number as typed; empty when none is given. */
    emergencyContact: string;
    /** Replaces the emergency contact number. */
    onEmergencyContactChange: (next: string) => void;
    /**
     * The applicant's work email, left out of the picker so they can't choose
     * themselves. Null or undefined while their profile is loading, when nobody
     * is left out.
     */
    applicantEmail: string | null | undefined;
    /** Whether to show what's missing: true once Submit found a problem. */
    showErrors: boolean;
  };
  /** What stops the handover being sent, or "" when it can be. A problem also shows on the form. */
  validate: () => string;
  /** The handover and emergency number as the leave request takes them. Only call once `validate` returns "". */
  payload: () => { handovers: Handover[]; emergencyContact: string | null };
  /** Empty the form again after a successful submit. */
  reset: () => void;
}

// The handover state shared by the General and Sabbatical apply forms, so both
// check, send and clear it the same way.
export function useHandoverForm(applicantEmail: string | null | undefined): HandoverForm {
  // Required, so the form starts with one empty row.
  const [handovers, setHandovers] = useState<HandoverDraft[]>([{ ...EMPTY_HANDOVER }]);
  const [emergencyContact, setEmergencyContact] = useState("");
  // What's missing only shows once Submit has been pressed, so an untouched
  // form doesn't open with an error.
  const [showErrors, setShowErrors] = useState(false);

  const validate = () => {
    const problem = handoverProblem(handovers, applicantEmail) || emergencyContactProblem(emergencyContact);
    if (problem) setShowErrors(true);
    return problem;
  };

  const payload = () => ({
    handovers: toHandoverPayload(handovers),
    emergencyContact: toEmergencyContactPayload(emergencyContact),
  });

  const reset = () => {
    setHandovers([{ ...EMPTY_HANDOVER }]);
    setEmergencyContact("");
    setShowErrors(false);
  };

  return {
    sectionProps: {
      handovers,
      onHandoversChange: setHandovers,
      emergencyContact,
      onEmergencyContactChange: setEmergencyContact,
      applicantEmail,
      showErrors,
    },
    validate,
    payload,
    reset,
  };
}
