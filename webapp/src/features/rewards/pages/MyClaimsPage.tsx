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
import { useSearchParams } from "react-router";
import { Alert, Box } from "@wso2/oxygen-ui";
import { PageTitle } from "@components/perspective-landing/PerspectiveLanding";
import { useDocumentTitle } from "@hooks/useDocumentTitle";

/** "RW-" and at least four digits, and nothing else: the whole of a claim number. */
const CLAIM_NUMBER = /^RW-\d{4,}$/;

/** The caller's claims and where each stands; a claim number in the URL opens its details. */
export default function MyClaimsPage(): JSX.Element {
  useDocumentTitle("My claims · Rewards");
  const [params] = useSearchParams();
  // `?sent=` is whatever the address says, so only a claim number is shown, and as text.
  const sent = params.get("sent");
  return (
    <Box>
      <PageTitle label="My claims" />
      {sent && CLAIM_NUMBER.test(sent) ? (
        <Alert severity="info" role="status" sx={{ mt: 1.5 }}>
          Claim {sent} sent.
        </Alert>
      ) : null}
      <Alert severity="info" sx={{ mt: 1.5 }}>
        This page is coming in the next update.
      </Alert>
    </Box>
  );
}
