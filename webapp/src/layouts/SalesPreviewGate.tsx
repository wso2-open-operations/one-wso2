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

import { useEffect, useLayoutEffect, type ReactNode } from "react";
import { Box, CircularProgress } from "@wso2/oxygen-ui";
import { salesPreviewGroups, setSalesPreviewMembership, usesSalesPreview } from "@config/salesPreview";
import { hasAnyGroup, useAsgardeoGroups } from "@hooks/useAsgardeoGroups";
import { useAsgardeoSub } from "@hooks/useAsgardeoSub";
import { useSalesPreviewMembership } from "@hooks/usePreviewEnabled";

/**
 * Holds the signed-in app back until the person's Sales preview membership is known, in a
 * deployment that sets a Sales feature to `"preview"`. Any other deployment renders `children`
 * straight away.
 *
 * Holding everything, rather than each preview screen, is what keeps the answer single: the
 * route table, the rail and the module-level registries all read the flags at render, so none
 * of them can show a preview row to someone outside the group, or drop a deep link to a
 * preview route as unknown, while the groups are still being read.
 */
export default function SalesPreviewGate({ children }: { children: ReactNode }) {
  if (!usesSalesPreview()) return children;
  return <SalesPreviewResolver>{children}</SalesPreviewResolver>;
}

function SalesPreviewResolver({ children }: { children: ReactNode }) {
  const { state: subState } = useAsgardeoSub();
  const groups = useAsgardeoGroups();
  const membership = useSalesPreviewMembership();
  // A failed identity read has no `sub`, and is recorded under "" as not a member.
  const sub = subState.status === "ready" ? subState.sub : subState.status === "error" ? "" : undefined;

  // Another person's answer is forgotten before anything reads it, so a sign-out and a
  // different sign-in in the same tab never inherits the previous person's previews.
  useLayoutEffect(() => {
    if (membership && membership.sub !== sub) setSalesPreviewMembership(null);
  }, [membership, sub]);

  useEffect(() => {
    if (sub === undefined || !groups.ready) return;
    // A failed decode leaves no groups, so the person is not a member: the previews stay hidden.
    setSalesPreviewMembership({ sub, member: hasAnyGroup(groups.groups, salesPreviewGroups()) });
  }, [sub, groups.ready, groups.groups]);

  // Forgotten on sign-out, which unmounts this.
  useEffect(() => () => setSalesPreviewMembership(null), []);

  if (sub === undefined || membership?.sub !== sub) {
    return (
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh" }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  return children;
}
