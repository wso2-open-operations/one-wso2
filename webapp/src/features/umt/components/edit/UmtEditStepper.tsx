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

import { Box, Step, StepButton, StepLabel, Stepper, Tooltip, Typography } from "@wso2/oxygen-ui";
import type { UmtEditStepDefinition } from "../../lib/umtEditSteps";

export default function UmtEditStepper({
  steps,
  activeIndex,
  reopenedIndex = -1,
  isStepClickable = () => false,
  stepTooltip = () => undefined,
  onStepClick,
}: {
  steps: UmtEditStepDefinition[];
  activeIndex: number;
  // A step opened for editing while the update stays on `activeIndex`.
  reopenedIndex?: number;
  isStepClickable?: (index: number) => boolean;
  // Why a step that can't be clicked can't be opened.
  stepTooltip?: (index: number) => string | undefined;
  onStepClick?: (index: number) => void;
}) {
  return (
    <Stepper activeStep={activeIndex} alternativeLabel>
      {steps.map((step, index) => {
        const editing =
          index === reopenedIndex ? <Typography variant="caption" color="primary">Editing</Typography> : undefined;
        const tooltip = stepTooltip(index);
        const label = <StepLabel optional={editing}>{step.label}</StepLabel>;
        return (
          <Step key={step.id}>
            {onStepClick && isStepClickable(index) ? (
              <StepButton optional={editing} onClick={() => onStepClick(index)}>
                {step.label}
              </StepButton>
            ) : tooltip ? (
              // Focusable, and read as a disabled control, so keyboard and
              // screen reader users learn why the step is shut.
              <Tooltip title={tooltip} describeChild>
                <Box component="span" role="button" aria-disabled="true" tabIndex={0} sx={{ display: "block" }}>
                  {label}
                </Box>
              </Tooltip>
            ) : (
              label
            )}
          </Step>
        );
      })}
    </Stepper>
  );
}
