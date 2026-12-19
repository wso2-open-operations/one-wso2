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

import { Link } from "react-router";
import { Alert, Box, Button, Card, CardActionArea, Skeleton, Typography } from "@wso2/oxygen-ui";
import { ArrowLeftIcon } from "@wso2/oxygen-ui-icons-react";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import { usePageTimeTracker } from "../api/usePageTimeTracker";
import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import { PageHero } from "../components/WingmanHero";
import { useBalancedRow } from "../util/useBalancedRow";
import { FlightScene, type Accent, type Scene } from "../flight/art";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import { journeyPath, SALES_FLIGHT_DECK_HOME_PATH, SALES_FLIGHT_DECK_JOURNEYS_PATH } from "../flightDeckPaths";
import { useJourneyProducts } from "../journeyGen/useJourney";
import { withFlightScope } from "../flight/FlightScope";
import PreviewBadge from "@components/preview-badge/PreviewBadge";

const LOOKS: { scene: Scene; accent: Accent }[] = [
  { scene: "launch", accent: "orange" },
  { scene: "hud", accent: "indigo" },
  { scene: "break", accent: "teal" },
  { scene: "deck", accent: "sky" },
  { scene: "radar", accent: "violet" },
];


/** The products that have a Sales Journey. Admins see every product, so they can start one; everyone else sees the ones with something published. */
function GeneratedJourneysPage() {
  const { configured, subState, retryIdentity } = useFlightDeckBasis();
  const gate = useFlightDeckAdminGate(true);
  const products = useJourneyProducts();
  usePageTimeTracker(SALES_FLIGHT_DECK_JOURNEYS_PATH);
  const shown = (products.data ?? []).filter((p) => gate.isAdmin || p.publishedSections > 0);
  const { attach: rowRef, sx: rowSx } = useBalancedRow(shown.length || 4, 220, 340, 20);

  let body: React.ReactNode;
  if (!configured) {
    body = <Alert severity="info">Flight Deck isn&apos;t connected yet. Set <code>ONE_WSO2_SMART_SEARCH_BACKEND_URL</code> in <code>public/config.js</code> and reload.</Alert>;
  } else if (subState.status === "error") {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={retryIdentity}>Retry</Button>}>Couldn&apos;t confirm who you are, so the journeys can&apos;t load yet.</Alert>;
  } else if (gate.isError) {
    // Without a successful check nobody is known to be a seller: an admin would lose the unpublished products from the list.
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={gate.retry}>Retry</Button>}>Couldn&apos;t check your access, so the journeys can&apos;t load yet.</Alert>;
  } else if (products.isError && !products.data) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void products.refetch()}>Retry</Button>}>Couldn&apos;t load the journeys.</Alert>;
  } else if (products.isPending || gate.isResolving) {
    body = (
      <Box ref={rowRef} aria-busy="true" aria-label="Loading the journeys" sx={rowSx}>
        {[0, 1, 2, 3].map((k) => <Skeleton key={k} variant="rectangular" height={290} sx={{ borderRadius: "18px" }} />)}
      </Box>
    );
  } else if (shown.length === 0) {
    body = (
      <Box sx={{ py: 6, textAlign: "center" }}>
        <Typography sx={{ fontWeight: 600, mb: 0.5 }}>No journeys yet</Typography>
        <Typography variant="body2" color="text.secondary">{gate.isAdmin ? "There are no product pages to start a journey on." : "A journey will show here once an admin publishes one for a product."}</Typography>
      </Box>
    );
  } else {
    body = (
      <Box ref={rowRef} role="list" aria-label="Products" sx={rowSx}>
        {shown.map((p, n) => {
          const look = LOOKS[n % LOOKS.length];
          return (
            <Box key={p.routeId} role="listitem">
              <Card variant="outlined" sx={{ height: "100%", overflow: "hidden", transition: "transform .22s cubic-bezier(.4,0,.2,1)", "&:hover": { transform: "translateY(-3px)" } }}>
                <CardActionArea component={Link} to={journeyPath(p.path)} aria-label={p.name} sx={{ height: "100%", display: "block", textAlign: "left" }}>
                  <Box sx={{ position: "relative", height: 180, overflow: "hidden" }}>
                    <FlightScene scene={look.scene} accent={look.accent} pick={String(p.routeId)} />
                  </Box>
                  <Box sx={{ p: "16px 18px" }}>
                    <Typography sx={{ fontWeight: 600, fontSize: 16, lineHeight: 1.3, overflowWrap: "anywhere" }}>{p.name}</Typography>
                    {p.publishedSections === 0 && <Typography sx={{ mt: 0.5, fontSize: 13, color: "var(--fd-muted)" }}>Nothing published yet</Typography>}
                  </Box>
                </CardActionArea>
              </Card>
            </Box>
          );
        })}
      </Box>
    );
  }

  return (
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, pb: 6, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
      <ScrollToTop />
      <BrandBar />
      <Box sx={{ maxWidth: 1200, mx: "auto" }}>
        <Button component={Link} to={SALES_FLIGHT_DECK_HOME_PATH} startIcon={<ArrowLeftIcon size={16} />} sx={{ mb: 2 }}>Home</Button>
        <PageHero title={<>Sales journeys<PreviewBadge feature="aiSalesJourney" /></>} label="Sales journeys" scene="formation">
          <Typography sx={{ maxWidth: 560, color: "rgba(226,232,240,.82)" }}>One path for each product, from what it is to getting certified.</Typography>
        </PageHero>
        {body}
      </Box>
    </Box>
  );
}

export default withFlightScope(GeneratedJourneysPage);
