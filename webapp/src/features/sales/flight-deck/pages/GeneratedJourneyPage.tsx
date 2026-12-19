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

import { Fragment, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { Alert, Box, Button, Divider, Skeleton, Snackbar, Typography } from "@wso2/oxygen-ui";
import { ArrowLeftIcon, PlusIcon } from "@wso2/oxygen-ui-icons-react";
import { serverReason } from "../admin/serverReason";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import { useFlightDeckBasis } from "../api/useFlightDeckHome";
import { usePageTimeTracker } from "../api/usePageTimeTracker";
import ScrollToTop from "../components/ScrollToTop";
import BrandBar from "../components/BrandBar";
import { PageHero } from "../components/WingmanHero";
import ProductViewToggle from "../components/ProductViewToggle";
import { useRoutes } from "../api/useFlightDeckPages";
import { findProductBySlug, flattenRoutes } from "../util/routeTree";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import { Eyebrow } from "../flight/kit";
import { flightDeckPagePath, journeyPath, routeIdFrom, SALES_FLIGHT_DECK_JOURNEYS_PATH } from "../flightDeckPaths";
import JourneyBlocks from "../journeyGen/JourneyBlocks";
import JourneyStageRail, { STAGE_PANEL_ID } from "../journeyGen/JourneyStageRail";
import JourneyAdminSection from "../journeyGen/admin/JourneyAdminSection";
import JourneySectionDialog, { type SectionSettings } from "../journeyGen/admin/JourneySectionDialog";
import { SECTIONS_PER_STAGE_MAX, STAGES, sectionsOfStage, type AdminSection, type SellerSection, type StageKey } from "../journeyGen/journeyTypes";
import { useAddJourneySection, useAdminJourney, useJourney, useReorderJourneySections } from "../journeyGen/useJourney";
import { withFlightScope } from "../flight/FlightScope";
import PreviewBadge from "@components/preview-badge/PreviewBadge";

function Unavailable({ text }: { text: string }) {
  return (
    <Box sx={{ maxWidth: 560, mx: "auto", mt: 8, textAlign: "center" }}>
      <Typography component="h1" sx={{ fontSize: { xs: 30, md: 44 } }}>Journey not available</Typography>
      <Typography color="text.secondary" sx={{ mt: 2 }}>{text}</Typography>
      <Button component={Link} to={SALES_FLIGHT_DECK_JOURNEYS_PATH} startIcon={<ArrowLeftIcon size={16} />} sx={{ mt: 3 }}>All journeys</Button>
    </Box>
  );
}

/** One product, one screen: an open dialog is forgotten when the product changes, but not when the stage does. */
function GeneratedJourneyPage() {
  const { product, stage } = useParams();
  return <JourneyScreen key={product ?? ""} product={product ?? ""} stageParam={stage} />;
}

function JourneyScreen({ product, stageParam }: { product: string; stageParam: string | undefined }) {
  const { configured, subState, retryIdentity } = useFlightDeckBasis();
  const gate = useFlightDeckAdminGate(true);
  const routes = useRoutes();
  const navigate = useNavigate();
  // The address names the product after its page ("api-manager"). An older address has the page's number: it is sent on to the new one.
  const bySlug = findProductBySlug(routes.data, product);
  const olderId = bySlug ? null : routeIdFrom(product);
  const olderRoute = olderId === null ? undefined : flattenRoutes(routes.data).find((r) => r.routeId === olderId);
  const routeId = bySlug?.routeId ?? null;
  const productPath = bySlug?.path;
  // Admins read the whole journey; everyone else reads only what is published. The other query stays off.
  const adminJourney = useAdminJourney(routeId, gate.isAdmin);
  // The seller's view is only asked for once it is known the person is not an admin: not while that is being checked, and not when the check failed.
  const sellerJourney = useJourney(!gate.isAdmin && !gate.isResolving && !gate.isError ? routeId : null);
  const add = useAddJourneySection();
  const reorder = useReorderJourneySections();
  // The stage is in the address, so a refresh, a shared link and the back button all keep it.
  const chosen: StageKey | null = STAGES.find((s) => s.key === stageParam)?.key ?? null;
  const chooseStage = (key: StageKey) => {
    if (productPath) void navigate(journeyPath(productPath, key));
  };
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const onNotice = (message: string, severity: "success" | "error") => (severity === "success" ? setNotice(message) : setProblem(message));

  const query = gate.isAdmin ? adminJourney : sellerJourney;
  const adminSections: AdminSection[] = gate.isAdmin ? adminJourney.data?.sections ?? [] : [];
  const sellerStages = !gate.isAdmin ? sellerJourney.data?.stages ?? [] : [];
  const counts = Object.fromEntries(STAGES.map((s) => [s.key, gate.isAdmin ? sectionsOfStage(adminSections, s.key).length : sellerStages.find((x) => x.stage === s.key)?.sections.length ?? 0])) as Record<StageKey, number>;
  const active: StageKey = chosen ?? STAGES.find((s) => counts[s.key] > 0)?.key ?? STAGES[0].key;
  const stage = STAGES.find((s) => s.key === active) ?? STAGES[0];
  const name = (gate.isAdmin ? adminJourney.data?.productName : sellerJourney.data?.name) ?? "";

  const stageAdmin = sectionsOfStage(adminSections, active);
  const stageSeller: SellerSection[] = sellerStages.find((s) => s.stage === active)?.sections ?? [];

  const move = async (index: number, direction: -1 | 1) => {
    if (routeId === null || reorder.isPending) return;
    const ids = stageAdmin.map((s) => s.sectionId);
    const to = index + direction;
    if (to < 0 || to >= ids.length) return;
    [ids[index], ids[to]] = [ids[to], ids[index]];
    try {
      await reorder.mutateAsync({ routeId, stage: active, sectionIds: ids });
    } catch (error) {
      onNotice(serverReason(error, "Couldn't change the order. Try again."), "error");
    }
  };

  const addSection = async ({ title, format, prompt, showSources }: SectionSettings): Promise<string | null> => {
    if (routeId === null) return "That address isn't a journey.";
    try {
      await add.mutateAsync({ routeId, stage: active, title, format, prompt, showSources });
      onNotice("Section added. Choose the contents it is written from.", "success");
      setAdding(false);
      return null;
    } catch (error) {
      return serverReason(error, "Couldn't add the section. Try again.");
    }
  };

  let reveal = false;
  let body: React.ReactNode;
  if (!configured) {
    body = <Alert severity="info">Flight Deck isn&apos;t connected yet. Set <code>ONE_WSO2_SMART_SEARCH_BACKEND_URL</code> in <code>public/config.js</code> and reload.</Alert>;
  } else if (subState.status === "error") {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={retryIdentity}>Retry</Button>}>Couldn&apos;t confirm who you are, so the journey can&apos;t load yet.</Alert>;
  } else if (gate.isError) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={gate.retry}>Retry</Button>}>Couldn&apos;t check your access, so the journey can&apos;t load yet.</Alert>;
  } else if (routes.isPending && !routes.isError) {
    body = <Box aria-busy="true" aria-label="Loading the journey"><Skeleton variant="rectangular" height={320} sx={{ borderRadius: "20px" }} /></Box>;
  } else if (routes.isError) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void routes.refetch()}>Retry</Button>}>Couldn&apos;t load this journey.</Alert>;
  } else if (olderRoute) {
    body = <Navigate to={journeyPath(olderRoute.path, stageParam)} replace />;
  } else if (routeId === null) {
    body = <Unavailable text="That address isn't a Sales Journey." />;
  } else if (gate.isResolving || (query.isPending && !query.isError)) {
    body = <Box aria-busy="true" aria-label="Loading the journey"><Skeleton variant="rectangular" height={320} sx={{ borderRadius: "20px" }} /></Box>;
  } else if (query.isError) {
    body = <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void query.refetch()}>Retry</Button>}>Couldn&apos;t load this journey.</Alert>;
  } else if (!query.data) {
    body = <Unavailable text="This product has no journey, or it isn't open to you." />;
  } else {
    reveal = true;
    body = (
      <>
        {gate.isAdmin && <Alert severity="info" sx={{ mb: 3 }}>Add sections to a stage, choose the contents each one is written from, write it with AI, read the draft, then publish it. Sellers only see what is published.</Alert>}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "320px minmax(0, 1fr)" }, gap: { xs: 2, md: 4 }, alignItems: "start" }}>
          <Box sx={{ position: { md: "sticky" }, top: { md: 16 } }}>
            <JourneyStageRail counts={counts} active={active} onChange={chooseStage} />
          </Box>
          <Box role="tabpanel" id={STAGE_PANEL_ID} aria-labelledby={`journey-tab-${active}`} sx={{ minWidth: 0 }}>
            <Eyebrow>Stage {stage.number}</Eyebrow>
            <Typography component="h2" sx={{ fontWeight: 600, fontSize: { xs: "1.6rem", md: "2rem" }, lineHeight: 1.15, letterSpacing: "-0.4px", mt: 0.5 }}>{stage.title}</Typography>
            <Typography sx={{ mb: 3, color: "var(--fd-muted)" }}>{stage.subtitle}</Typography>
            {gate.isAdmin ? (
              <>
                {stageAdmin.length === 0 && <Typography color="text.secondary" sx={{ mb: 2 }}>This stage has no sections yet.</Typography>}
                {stageAdmin.map((section, i) => (
                  <JourneyAdminSection key={section.sectionId} section={section} canMoveUp={i > 0 && !reorder.isPending} canMoveDown={i < stageAdmin.length - 1 && !reorder.isPending} onMove={(d) => void move(i, d)} onNotice={onNotice} />
                ))}
                <Button variant="outlined" startIcon={<PlusIcon size={16} aria-hidden />} disabled={stageAdmin.length >= SECTIONS_PER_STAGE_MAX} onClick={() => setAdding(true)}>Add a section</Button>
                {stageAdmin.length >= SECTIONS_PER_STAGE_MAX && <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.75 }}>A stage can have {SECTIONS_PER_STAGE_MAX} sections at most.</Typography>}
              </>
            ) : stageSeller.length === 0 ? (
              <Typography color="text.secondary">This stage has no sections yet.</Typography>
            ) : (
              stageSeller.map((section, i) => (
                <Fragment key={section.sectionId}>
                  {i > 0 && <Divider aria-hidden sx={{ mb: 5, borderColor: "var(--fd-line)" }} />}
                  <Box component="section" aria-labelledby={`journey-section-${section.sectionId}`} sx={{ mb: 5 }}>
                    <Typography id={`journey-section-${section.sectionId}`} component="h3" sx={{ fontWeight: 600, fontSize: { xs: "1.3rem", md: "1.6rem" }, letterSpacing: "-0.3px", mb: 2, overflowWrap: "anywhere" }}>{section.title}</Typography>
                    <JourneyBlocks blocks={section.blocks} sources={section.sources} showSources={section.showSources} idPrefix={`s${section.sectionId}`} />
                  </Box>
                </Fragment>
              ))
            )}
          </Box>
        </Box>
        {adding && <JourneySectionDialog heading={`Add a section to ${stage.title}`} submitLabel="Add section" initial={{ title: "", format: "text", prompt: "", showSources: true }} onSubmit={addSection} onClose={() => setAdding(false)} />}
      </>
    );
  }

  usePageTimeTracker(reveal && productPath ? journeyPath(productPath) : null);

  return (
    <Box sx={{ position: "relative", flex: "1 0 auto", m: -3, p: 3, pb: 6, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
      <ScrollToTop />
      <BrandBar />
      <Box sx={{ maxWidth: 1280, mx: "auto" }}>
        <Button component={Link} to={SALES_FLIGHT_DECK_JOURNEYS_PATH} startIcon={<ArrowLeftIcon size={16} />} sx={{ mb: 2 }}>All journeys</Button>
        {reveal && (
          <PageHero eyebrow="Sales journey" title={<>{name}<PreviewBadge feature="aiSalesJourney" /></>} label={name} scene="climb">
            {productPath && <ProductViewToggle active="journey" journeyTo={journeyPath(productPath)} contentTo={flightDeckPagePath(productPath)} />}
          </PageHero>
        )}
        {body}
      </Box>
      <Snackbar open={notice !== null} autoHideDuration={5000} onClose={() => setNotice(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setNotice(null)}>{notice}</Alert>
      </Snackbar>
      <Snackbar open={problem !== null} autoHideDuration={5000} onClose={() => setProblem(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="error" variant="filled" onClose={() => setProblem(null)}>{problem}</Alert>
      </Snackbar>
    </Box>
  );
}

export default withFlightScope(GeneratedJourneyPage);
