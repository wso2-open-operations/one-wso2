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

import { useState } from "react";
import { useNavigate } from "react-router";
import { Alert, Box, Button, Skeleton, Snackbar } from "@wso2/oxygen-ui";
import { LIBRARY_MAX_QUERY_LENGTH } from "../../smartSearch/smartSearchPaths";
import { useHomeLayout } from "../api/useHomeLayout";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import { usePageTimeTracker } from "../api/usePageTimeTracker";
import { SALES_FLIGHT_DECK_HOME_PATH } from "../flightDeckPaths";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import ContentFeed from "../components/ContentFeed";
import CustomerSpotlight from "../components/CustomerSpotlight";
import ItemPanel from "../components/ItemPanel";
import QuickLinks from "../components/QuickLinks";
import TodayBriefing from "../components/TodayBriefing";
import WingmanHero from "../components/WingmanHero";
import HeroBanner from "../components/HeroBanner";
import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import { HudBoot, NIGHT_CANVAS_SX } from "../flight/bold";
import { DEFAULT_HOME_LAYOUT, type HomeSectionId } from "../layout/homeLayout";
import { askPath } from "../util/homeLayout";
import { withFlightScope } from "../flight/FlightScope";

function FlightDeckHomePage() {
  const navigate = useNavigate();
  const { configured, subState, retryIdentity } = useFlightDeckBasis();
  usePageTimeTracker(SALES_FLIGHT_DECK_HOME_PATH);
  const published = useHomeLayout();
  // What an admin published; the default while it loads is not shown (it would flash), and if it can't be read, the default is.
  const layout = published.data?.layout ?? DEFAULT_HOME_LAYOUT;
  const [selected, setSelected] = useState<FlightDeckContent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const sections: Record<HomeSectionId, React.ReactNode> = {
    quick: <Box component="section" aria-label="Quick links" sx={{ mb: 5 }}><QuickLinks extra={layout.quick.extra} /></Box>,
    today: <TodayBriefing cards={layout.today} onOpen={setSelected} />,
    feed: <Box component="section" aria-label="Content feed" sx={{ mb: 5 }}><ContentFeed onOpen={setSelected} onProblem={setProblem} /></Box>,
    spotlight: <CustomerSpotlight />,
  };

  let body: React.ReactNode;
  if (!configured) {
    body = (
      <Alert severity="info">
        Flight Deck isn&apos;t connected yet. Set <code>ONE_WSO2_SMART_SEARCH_BACKEND_URL</code> in <code>public/config.js</code> and reload.
      </Alert>
    );
  } else if (subState.status === "error") {
    body = (
      <Alert severity="warning" action={<Button color="inherit" size="small" onClick={retryIdentity}>Retry</Button>}>
        Couldn&apos;t confirm who you are, so Flight Deck can&apos;t load yet.
      </Alert>
    );
  } else {
    body = published.isPending ? (
      <Box aria-busy="true" aria-label="Loading the page">
        <Skeleton variant="rectangular" height={120} sx={{ borderRadius: "18px", mb: 5 }} />
        <Skeleton variant="rectangular" height={260} sx={{ borderRadius: "24px" }} />
      </Box>
    ) : (
      layout.sections.filter((s) => s.visible).map((s) => <Box key={s.id}>{sections[s.id]}</Box>)
    );
  }

  return (
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
      <ScrollToTop />
      <BrandBar />
      <WingmanHero banner={layout.banner ? <HeroBanner banner={layout.banner} /> : undefined} maxLength={LIBRARY_MAX_QUERY_LENGTH} onAsk={(question) => navigate(askPath(question))} />
      {body}
      <ItemPanel surface="home" item={selected} onClose={() => setSelected(null)} onSelect={setSelected} onProblem={setProblem} />
      <Snackbar open={problem !== null} autoHideDuration={5000} onClose={() => setProblem(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="error" variant="filled" onClose={() => setProblem(null)}>{problem}</Alert>
      </Snackbar>
      <HudBoot />
    </Box>
  );
}

export default withFlightScope(FlightDeckHomePage);
