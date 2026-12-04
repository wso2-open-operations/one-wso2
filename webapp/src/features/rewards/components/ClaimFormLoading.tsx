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
import { Box, Skeleton } from "@wso2/oxygen-ui";

/** Placeholders shaped like the first two sections of the New claim form, announced as loading. */
export default function ClaimFormLoading(): JSX.Element {
  return (
    <Box
      role="status"
      aria-busy="true"
      aria-label="Loading the claim form"
      sx={{ display: "flex", flexDirection: "column", gap: 2 }}
    >
      <Skeleton variant="rounded" height={260} />
      <Skeleton variant="rounded" height={120} />
    </Box>
  );
}
