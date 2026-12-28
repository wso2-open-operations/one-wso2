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

import type { JSX, ReactNode } from "react";
import { Box, Stack, Typography, type Theme } from "@wso2/oxygen-ui";
import { schemePalette, tint } from "@utils/schemeColors";

/** The tree's lines. */
const LINE = (t: Theme) => schemePalette(t).divider;
/** How far each step of the chain steps in, and where its line runs (px). */
const STEP_INDENT = 24;
const LINE_X = 12;
const GAP = 8;

/** A branch's nodes, under its heading card, lined up with its line. */
export function BranchList({ label, children }: { readonly label: string; readonly children: ReactNode }): JSX.Element {
  return (
    <Box role="list" aria-label={label} sx={{ pl: `${LINE_X}px` }}>
      {children}
    </Box>
  );
}

/**
 * One node under a branch, joined to the line above it: a line down from the
 * previous node, then across to this one. `step` steps the chain in (0 for none).
 */
export function TreeItem({ step, last, children }: { readonly step: number; readonly last: boolean; readonly children: ReactNode }): JSX.Element {
  return (
    <Box
      sx={{
        position: "relative",
        ml: `${step * STEP_INDENT}px`,
        pl: 4,
        pt: `${GAP}px`,
        // Down from above: to this card's middle if it's the last, else on past it.
        "&::before": {
          content: '""',
          position: "absolute",
          left: LINE_X,
          top: 0,
          height: last ? `calc(${GAP}px + 22px)` : "100%",
          borderLeft: 2,
          borderColor: LINE,
        },
        // Across to the card.
        "&::after": {
          content: '""',
          position: "absolute",
          left: LINE_X,
          top: `calc(${GAP}px + 22px)`,
          width: 32 - LINE_X,
          borderTop: 2,
          borderColor: LINE,
        },
      }}
    >
      {children}
    </Box>
  );
}

/** A branch's heading card. */
export function BranchCard({ icon, title, subtitle }: { readonly icon: ReactNode; readonly title: string; readonly subtitle: string }): JSX.Element {
  return (
    <Stack
      direction="row"
      spacing={1.5}
      alignItems="center"
      sx={(t) => ({
        bgcolor: "background.paper",
        border: 1,
        borderColor: tint(schemePalette(t).primary.main, 40),
        borderRadius: 1.5,
        px: 2,
        py: 1.25,
        alignSelf: "flex-start",
      })}
    >
      <Box
        sx={(t) => ({
          display: "flex",
          p: 0.75,
          borderRadius: 1,
          bgcolor: tint(schemePalette(t).primary.main, 10),
          color: "primary.main",
        })}
      >
        {icon}
      </Box>
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {subtitle}
        </Typography>
      </Box>
    </Stack>
  );
}
