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

import { Box, Chip, Tooltip } from "@wso2/oxygen-ui";
import { visuallyHidden } from "@utils/visuallyHidden";
import { verdictLook } from "../util/nextStepsFormat";

/**
 * The sync advisor's verdict on a Salesforce Next Step field, as a small chip. The reason
 * shows on hover and keyboard focus, and is carried in the chip's text for screen readers.
 */
export default function VerdictChip({ verdict, reason, prefix }: { verdict: string; reason: string; prefix?: string }) {
  const look = verdictLook(verdict);
  const label = prefix ? `${prefix}: ${look.label}` : look.label;
  const chip = (
    <Chip
      label={
        <>
          {label}
          {reason && (
            <Box component="span" sx={visuallyHidden}>
              {`. ${reason}`}
            </Box>
          )}
        </>
      }
      size="small"
      color={look.color}
      variant={look.color === "default" ? "outlined" : "filled"}
      tabIndex={reason ? 0 : undefined}
      sx={{ height: 20, fontSize: "0.7rem", fontWeight: 600 }}
    />
  );
  return reason ? (
    <Tooltip title={reason} arrow>
      {chip}
    </Tooltip>
  ) : (
    chip
  );
}
