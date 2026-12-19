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

import { useEffect, useState } from "react";
import { Stack } from "@wso2/oxygen-ui";
import ScopeSwitch from "../../components/ScopeSwitch";
import PerspectiveHeader from "@components/perspective-header/PerspectiveHeader";
import { useAsgardeoUser } from "@hooks/useAsgardeoUser";
import ApprovalFlowSection from "../components/ApprovalFlowSection";
import MyCallsSection from "../components/MyCallsSection";
import MyDealsSection from "../components/MyDealsSection";
import QuotesSection from "../components/QuotesSection";
import { GlobalDealsSection, RegionDealsSection } from "../components/TeamDealsSection";
import { salesDashboardDate, salesGreeting } from "../util/salesGreeting";
import PreviewBadge from "@components/preview-badge/PreviewBadge";

type OverviewView = "mine" | "region" | "global";
const VIEWS: readonly { value: OverviewView; label: string }[] = [
  { value: "mine", label: "My deals" },
  { value: "region", label: "My region" },
  { value: "global", label: "Global" },
];

/** How often the greeting and date are checked against the clock. */
const CLOCK_TICK_MS = 60_000;

/** The current time, refreshed every minute and when the tab becomes visible again. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = window.setInterval(refresh, CLOCK_TICK_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return now;
}

/**
 * Sales → Overview: where Sales opens while the `salesDashboard` flag is on.
 *
 * It is deliberately not inside SalesShell. The shell turns the Echo backend's refusal into a
 * no-access screen for the whole page, and the overview has sections that do not depend on Echo.
 * Each section asks its own backend and handles its own states.
 */
export default function SalesOverviewPage() {
  const { ready, givenName } = useAsgardeoUser();
  const now = useNow();
  // Everyone with Echo access can read all three, as on Opportunities; My deals comes first.
  const [view, setView] = useState<OverviewView>("mine");
  return (
    <>
      <PerspectiveHeader
        title={
          <>
            {salesGreeting(now, ready ? givenName : undefined)}
            <PreviewBadge feature="salesDashboard" />
          </>
        }
        subtitle={salesDashboardDate(now)}
      />
      <Stack spacing={2} sx={{ mt: 2, alignItems: "stretch" }}>
        <ScopeSwitch value={view} options={VIEWS} onChange={setView} label="Which deals to show" />
        {view === "mine" ? (
          <>
            <MyDealsSection now={now} />
            <MyCallsSection now={now} />
            <QuotesSection now={now} />
          </>
        ) : view === "region" ? (
          <RegionDealsSection now={now} />
        ) : (
          <>
            <GlobalDealsSection now={now} />
            <ApprovalFlowSection />
          </>
        )}
      </Stack>
    </>
  );
}
