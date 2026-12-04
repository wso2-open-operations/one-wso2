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

import { useId, type JSX, type ReactNode } from "react";
import { Box, Typography } from "@wso2/oxygen-ui";

interface ClaimSectionProps {
  /** The numbered heading, such as "3. Evidence". */
  readonly title: string;
  /** One line under the title. */
  readonly hint?: string;
  readonly children: ReactNode;
}

/** One numbered section of the New claim form: a heading, and the fields under it in a bordered panel. */
export default function ClaimSection({ title, hint, children }: ClaimSectionProps): JSX.Element {
  const headingId = useId();
  return (
    <Box
      component="section"
      aria-labelledby={headingId}
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 2,
        p: { xs: 2, sm: 3 },
        border: 1,
        borderColor: "divider",
        borderRadius: 1.5,
        bgcolor: "background.paper",
      }}
    >
      <Box>
        <Typography id={headingId} component="h2" variant="h6" sx={{ m: 0, fontWeight: 600 }}>
          {title}
        </Typography>
        {hint ? (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 0 }}>
            {hint}
          </Typography>
        ) : null}
      </Box>
      {children}
    </Box>
  );
}
