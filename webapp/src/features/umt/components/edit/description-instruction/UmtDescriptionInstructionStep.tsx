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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import type { RefObject } from "react";
import type { UmtUpdateSummary } from "../../../api/umtUpdates";
import UmtDescriptionInstructionForm, { type UmtDescriptionInstructionSave } from "../UmtDescriptionInstructionForm";

// The edit tab passes saveRef and onSaveBlockerChange, so this step's Next
// saves the form, and the form shows no Save button of its own.
export default function UmtDescriptionInstructionStep({
  id,
  update,
  saveRef,
  onSaveBlockerChange,
}: {
  id: string;
  update: UmtUpdateSummary;
  saveRef?: RefObject<UmtDescriptionInstructionSave | null>;
  onSaveBlockerChange?: (blocker: string | null | undefined) => void;
}) {
  return (
    <UmtDescriptionInstructionForm
      id={id}
      update={update}
      saveRef={saveRef}
      onSaveBlockerChange={onSaveBlockerChange}
    />
  );
}
