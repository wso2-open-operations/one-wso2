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
import { Alert, CircularProgress, Stack, Typography } from "@wso2/oxygen-ui";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { isIsacBackendConfigured } from "@config/apiConfig";
import { MARKETING_OPS_EYEBROW } from "@constants/marketingOpsApps";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import MarketingOpsShell from "../../components/MarketingOpsShell";
import { useIsacMe } from "../api/useIsac";
import { isacErrorMessage } from "../lib/isacError";

// The frame of every ISAC screen. ISAC is open to every employee, so it uses the
// Marketing Ops frame without its access check, and only ISAC's own ladder
// against ISAC's backend applies:
//        backend URL not set → say which key is missing, make no requests
//        /users/me in flight → spinner, never a premature answer
//        /users/me failed    → an error with Retry, never "no access"
//        answered            → the page
//
// There is no "denied" rung: ISAC admits every signed-in caller as `user` or
// `admin`, and the admin-only actions are refused by ISAC itself.
export default function IsacShell({
  title,
  subtitle,
  hideHeader,
  wideSubtitle,
  eyebrow = MARKETING_OPS_EYEBROW.isac,
  children,
}: {
  title: string;
  subtitle?: string;
  hideHeader?: boolean;
  wideSubtitle?: boolean;
  /** ISAC's admin screens sit under Marketing Admin, and carry its chip. */
  eyebrow?: (typeof MARKETING_OPS_EYEBROW)[keyof typeof MARKETING_OPS_EYEBROW];
  children: ReactNode;
}) {
  useDocumentTitle(`${title} · ISAC`);
  return (
    <MarketingOpsShell
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      hideHeader={hideHeader}
      wideSubtitle={wideSubtitle}
      gated={false}
    >
      <IsacGate>{children}</IsacGate>
    </MarketingOpsShell>
  );
}

function IsacGate({ children }: { children: ReactNode }) {
  const configured = isIsacBackendConfigured();
  // Only ask ISAC who we are once there is an ISAC to ask.
  const me = useIsacMe(configured);

  if (!configured) {
    return (
      <Alert severity="info" sx={{ mt: 1.5 }}>
        ISAC isn't connected yet. Set <code>ONE_WSO2_ISAC_BACKEND_URL</code> in{" "}
        <code>public/config.js</code> (ISAC's backend URL, including <code>/api/v1</code>) and
        reload.
      </Alert>
    );
  }

  if (me.isPending) {
    return (
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mt: 2 }}>
        <CircularProgress size={16} />
        <Typography variant="body2" color="text.secondary">
          Checking your ISAC access…
        </Typography>
      </Stack>
    );
  }

  if (me.isError) {
    return (
      <ErrorNotice onRetry={() => void me.refetch()} retrying={me.isFetching} sx={{ mt: 1.5 }}>
        Couldn't reach ISAC. {isacErrorMessage(me.error)}
      </ErrorNotice>
    );
  }

  return <>{children}</>;
}
