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

import { Chip, type TooltipProps } from "@wso2/oxygen-ui";
import type { JSX } from "react";
import type { ScreenBadge } from "./screenBadge";
import ScreenBadgeLabel from "./ScreenBadgeLabel";
import { screenBadgePillSx } from "./screenBadgeSx";

/**
 * A badge drawn as its own pill, beside a title, a tab label or a control. A span, so it may sit
 * inside a heading or a button.
 */
export default function ScreenBadgeChip({
  badge,
  placement = "top",
}: {
  badge: ScreenBadge;
  placement?: TooltipProps["placement"];
}): JSX.Element {
  return (
    <Chip
      component="span"
      size="small"
      color="primary"
      sx={screenBadgePillSx(badge)}
      label={<ScreenBadgeLabel badge={badge} placement={placement} />}
    />
  );
}
