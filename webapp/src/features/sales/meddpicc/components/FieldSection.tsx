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

import type { ReactNode } from "react";
import { Box, Chip, Stack, Typography } from "@wso2/oxygen-ui";

/**
 * One of the two sections the AM works through: a heading with its count, a line on what
 * it holds, and the fields. A coloured edge marks the section. When it is empty it says
 * so in a line, or with `hideWhenEmpty` is left out: the review section, whose "nothing
 * to approve" the approval bar above already says.
 */
export default function FieldSection({
  title,
  tone,
  count,
  description,
  empty,
  hideWhenEmpty = false,
  children,
}: {
  title: string;
  tone: "warning" | "info";
  count: number;
  description: string;
  empty?: string;
  hideWhenEmpty?: boolean;
  children: ReactNode;
}) {
  if (count === 0 && hideWhenEmpty) return null;
  return (
    <Box
      component="section"
      aria-label={title}
      sx={{
        borderLeft: 3,
        borderColor: count > 0 ? `${tone}.main` : "divider",
        pl: 1.75,
        py: 0.5,
      }}
    >
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
          {title}
        </Typography>
        {count > 0 && <Chip label={count} size="small" color={tone} sx={{ height: 20, fontWeight: 700 }} />}
      </Stack>
      {count > 0 ? (
        <>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
            {description}
          </Typography>
          {children}
        </>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ py: 0.5 }}>
          {empty}
        </Typography>
      )}
    </Box>
  );
}
