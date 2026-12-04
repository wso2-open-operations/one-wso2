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

import type { JSX } from "react";
import { alpha, Typography } from "@wso2/oxygen-ui";
import { coinsLabel } from "../util/catalogView";

interface CoinBadgeProps {
  /** Whole coins. */
  readonly coins: number;
}

/**
 * What an activity pays, as "10 coins" ("1 coin" for one). Outlined with a 10% tint and ordinary text, as status
 * labels are across One WSO2: a filled accent would fail contrast.
 */
export default function CoinBadge({ coins }: CoinBadgeProps): JSX.Element {
  return (
    <Typography
      component="span"
      variant="subtitle1"
      sx={(theme) => ({
        display: "inline-flex",
        alignItems: "center",
        px: 1.5,
        py: 0.5,
        borderRadius: 1.25,
        border: 1,
        borderColor: "primary.main",
        bgcolor: alpha(theme.palette.primary.main, 0.1),
        color: "text.primary",
        fontWeight: 700,
        lineHeight: 1.3,
        whiteSpace: "nowrap",
      })}
    >
      {coinsLabel(coins)}
    </Typography>
  );
}
