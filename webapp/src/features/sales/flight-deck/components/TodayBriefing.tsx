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

import { isPreviewEnabled } from "@config/previewFeatures";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { Box, Button, CardActionArea, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { ArrowRightIcon } from "@wso2/oxygen-ui-icons-react";
import { FlightScene, sceneFor } from "../flight/art";
import { riseIn } from "../flight/motion";
import MiniCover from "./MiniCover";
import ThumbRow from "./ThumbRow";
import { useMustReadsCard, useRecentlyViewed } from "../api/useFlightDeckHome";
import { useRoutes } from "../api/useFlightDeckPages";
import type { FlightDeckContent } from "../api/flightDeckTypes";
import { CARD_LABEL, cardLive, type CardSize, type HomeCard } from "../layout/homeLayout";
import { useLocalToday } from "../util/useLocalToday";
import { pagePathFrom, flightDeckPagePath, SALES_FLIGHT_DECK_JOURNEYS_PATH, SALES_FLIGHT_DECK_MUST_READS_PATH } from "../flightDeckPaths";
import { isVideo } from "../util/contentLook";
import { sceneOfValue } from "../util/contentPicture";
import { findRoute } from "../util/routeTree";
import PreviewBadge from "@components/preview-badge/PreviewBadge";

// The Flight Deck design's cards: a dark navy panel, 22px corners, a thin border and a soft shadow.
const CARD_SHADOW = "var(--fd-shadow)";
const LIFT = { transition: "transform .22s cubic-bezier(.4,0,.2,1), box-shadow .22s", "&:hover": { transform: "translateY(-3px)" }, "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } } } as const;
const tileSx = { height: "100%", borderRadius: "22px", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: CARD_SHADOW, ...LIFT } as const;
const panelSx = { ...tileSx, bgcolor: "var(--fd-panel)", border: "1px solid var(--fd-line)", color: "var(--fd-ink)" } as const;
const HUD_LINK = "var(--fd-blue-label)";
const TITLE_SX = { fontSize: 22, fontWeight: 600, letterSpacing: "-0.3px", lineHeight: 1.2 } as const;

function Eyebrow({ children, color = HUD_LINK }: { children: ReactNode; color?: string }) {
  return <Typography component="span" sx={{ display: "block", fontSize: 12, fontWeight: 600, letterSpacing: "2.5px", textTransform: "uppercase", color }}>{children}</Typography>;
}

export const SPAN: Record<CardSize, object> = {
  small: { gridColumn: "span 1", gridRow: "span 1" },
  wide: { gridColumn: { xs: "span 1", md: "span 2" }, gridRow: "span 1" },
  tall: { gridColumn: "span 1", gridRow: { xs: "span 1", md: "span 2" } },
};

function Frame({ children }: { children: ReactNode }) {
  return (
    <Box sx={panelSx}>
      <Box sx={{ p: 3, height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", position: "relative" }}>{children}</Box>
    </Box>
  );
}

function Placeholder({ label }: { label: string }) {
  return (
    <Frame>
      <Eyebrow>{label}</Eyebrow>
      <Box sx={{ mt: "auto" }}>
        <Typography component="h3" sx={{ ...TITLE_SX }}>Coming soon</Typography>
      </Box>
    </Frame>
  );
}

export const recentCover = (i: FlightDeckContent) => <FlightScene scene={isVideo(i) ? "sunset" : i.contentType === "slides" ? "formation" : "hud"} />;

function RecentCard({ onOpen }: { onOpen: (item: FlightDeckContent) => void }) {
  const recent = useRecentlyViewed();
  const items = recent.data ?? [];
  return (
    <Frame>
      <Eyebrow>Pick up where you left off</Eyebrow>
      {recent.isPending ? (
        <Box aria-busy="true" aria-label="Loading recently viewed" sx={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 1.25, mt: 2 }}>
          {[0, 1, 2].map((k) => <Skeleton key={k} variant="rounded" width="100%" height={68} />)}
        </Box>
      ) : recent.isError ? (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">Couldn&apos;t load your recent views.</Typography>
          <Button size="small" onClick={() => void recent.refetch()} sx={{ mt: 0.5, px: 0 }}>Retry</Button>
        </Box>
      ) : (
        <Box sx={{ mt: 2 }}><ThumbRow items={items} cover={recentCover} onOpen={onOpen} /></Box>
      )}
      <Box sx={{ mt: "auto", minWidth: 0 }}>
        <Typography component="h3" sx={TITLE_SX}>Recently viewed</Typography>
        <Typography variant="body2" color="text.secondary" noWrap>
          {items[0] ? `Last: ${items[0].description}` : recent.isPending || recent.isError ? " " : "Open something and it will show up here."}
        </Typography>
      </Box>
    </Frame>
  );
}

function MustReadsCard({ onOpen }: { onOpen: (item: FlightDeckContent) => void }) {
  const reads = useMustReadsCard();
  const items = reads.data ?? [];
  return (
    <Frame>
      <Eyebrow>Read these first</Eyebrow>
      {reads.isPending ? (
        <Stack aria-busy="true" aria-label="Loading must-reads" spacing={1} sx={{ mt: 2 }}>
          {[0, 1, 2].map((k) => <Skeleton key={k} variant="rounded" height={28} />)}
        </Stack>
      ) : reads.isError ? (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">Couldn&apos;t load the must-reads.</Typography>
          <Button size="small" onClick={() => void reads.refetch()} sx={{ mt: 0.5, px: 0 }}>Retry</Button>
        </Box>
      ) : items.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Nothing is marked as a must-read yet.</Typography>
      ) : (
        <Box sx={{ mt: 2 }}><ThumbRow items={items} cover={(i) => <MiniCover item={i} />} onOpen={onOpen} /></Box>
      )}
      <Box sx={{ mt: "auto", minWidth: 0 }}>
        <Stack direction="row" sx={{ alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
          <Typography component="h3" sx={TITLE_SX}>Must-reads</Typography>
          {items.length > 0 && <Button component={Link} to={SALES_FLIGHT_DECK_MUST_READS_PATH} size="small" sx={{ color: HUD_LINK, px: 0, flexShrink: 0 }}>View all</Button>}
        </Stack>
        {items[0] && <Typography variant="body2" color="text.secondary" noWrap>{`Latest: ${items[0].description}`}</Typography>}
      </Box>
    </Frame>
  );
}

function JourneyCard() {
  return (
    <Frame>
      <Eyebrow>Learn the pitch</Eyebrow>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>One path for each product, from what it is to getting certified.</Typography>
      <Box sx={{ mt: "auto", minWidth: 0 }}>
        <Typography component="h3" sx={TITLE_SX}>Sales journey<PreviewBadge feature="aiSalesJourney" /></Typography>
        <Button component={Link} to={SALES_FLIGHT_DECK_JOURNEYS_PATH} size="small" endIcon={<ArrowRightIcon size={14} />} sx={{ color: HUD_LINK, px: 0 }}>Open the journeys</Button>
      </Box>
    </Frame>
  );
}

interface Chosen {
  eyebrow: string;
  title: string;
  text?: string;
  linkLabel: string;
  scene: ReturnType<typeof sceneFor>;
  size: CardSize;
}

function Chosen({ chosen: c, to, onClick }: { chosen: Chosen; to?: string; onClick?: () => void }) {
  const area = { height: "100%", display: "block" } as const;
  const wrap = (body: ReactNode) =>
    to ? <CardActionArea component={Link} to={to} aria-label={`${c.eyebrow}: ${c.title}`} sx={area}>{body}</CardActionArea> : <CardActionArea onClick={onClick} aria-label={`${c.eyebrow}: ${c.title}`} sx={area}>{body}</CardActionArea>;
  if (c.size === "tall") {
    const linkSx = { alignSelf: "flex-start", px: 0, minWidth: 0, color: HUD_LINK, fontSize: 14, fontWeight: 600, textTransform: "none" } as const;
    return (
      <Box sx={panelSx}>
        <Box sx={{ position: "relative", flex: "1 1 0", minHeight: 110, bgcolor: "var(--fd-panel-hover)", overflow: "hidden" }}>
          <FlightScene scene={c.scene} motion />
        </Box>
        {/* The words take the room they need (at least a third of the card, so a short title leaves the picture about two thirds); the picture gives way. */}
        <Box sx={{ flex: "0 0 auto", minHeight: "36%", p: "22px 28px", boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "center", gap: "10px", borderTop: "1px solid var(--fd-line)", minWidth: 0 }}>
          <Box component="span" sx={{ alignSelf: "flex-start", p: "5px 10px", borderRadius: "6px", bgcolor: "var(--fd-accent)", color: "var(--fd-accent-ink)", fontSize: 10, fontWeight: 600, letterSpacing: "1.5px", textTransform: "uppercase" }}>{c.eyebrow}</Box>
          <Typography component="h3" sx={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.5px", lineHeight: 1.15, overflowWrap: "anywhere" }}>{c.title}</Typography>
          {c.text && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>{c.text}</Typography>}
          {to ? (
            <Button component={Link} to={to} endIcon={<ArrowRightIcon size={16} />} sx={linkSx}>{c.linkLabel}</Button>
          ) : (
            <Button onClick={onClick} endIcon={<ArrowRightIcon size={16} />} sx={linkSx}>{c.linkLabel}</Button>
          )}
        </Box>
      </Box>
    );
  }
  return (
    <Box sx={{ ...tileSx, color: "#FFFFFF" }}>
      {wrap(
        <Box sx={{ position: "relative", height: "100%", minHeight: 200, textAlign: "left" }}>
          <FlightScene scene={c.scene} motion />
          <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(5,10,28,0.05) 30%, rgba(5,10,28,0.85) 100%)" }} />
          <Box sx={{ position: "relative", height: "100%", p: 3, boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: "6px" }}>
            <Eyebrow color="#A9C2FF">{c.eyebrow}</Eyebrow>
            <Typography component="h3" sx={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.5px", lineHeight: 1.12, overflowWrap: "anywhere" }}>{c.title}</Typography>
            {c.text && c.size === "wide" && <Typography sx={{ fontSize: 14, opacity: 0.85, maxWidth: 560, overflowWrap: "anywhere" }}>{c.text}</Typography>}
            <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, fontSize: 14, fontWeight: 600, color: "#8FB0FF" }}>{c.linkLabel} <ArrowRightIcon size={16} /></Box>
          </Box>
        </Box>,
      )}
    </Box>
  );
}

function FeaturedCard({ card }: { card: HomeCard }) {
  const routes = useRoutes();
  const path = pagePathFrom(card.pagePath ?? null);
  const route = path && routes.data ? findRoute(routes.data, path) : undefined;
  const eyebrow = card.eyebrow ?? "Featured";
  // While the navigation loads the card is assumed fine; once it is known, a missing or hidden page is not offered. When it can't
  // be loaded at all, the page can't be checked, so the card doesn't point at it.
  if (!path || (routes.isError && !routes.data) || (routes.data && (!route || route.isRouteVisible !== true))) return <Placeholder label={eyebrow} />;
  return <Chosen chosen={{ eyebrow, title: card.title ?? route?.menuItem ?? path, text: card.text, linkLabel: card.linkLabel ?? "Open", scene: card.scene ?? sceneOfValue(route?.thumbnail) ?? sceneFor(path), size: card.size }} to={flightDeckPagePath(path)} />;
}

function MaterialCard({ card, onOpen }: { card: HomeCard; onOpen: (item: FlightDeckContent) => void }) {
  const eyebrow = card.eyebrow ?? "Material";
  const m = card.material;
  if (!m) return <Placeholder label={eyebrow} />;
  const item: FlightDeckContent = { contentId: m.contentId, contentLink: m.link, contentType: m.type, contentSubtype: null, description: m.title, likesCount: 0, commentCount: 0, createdOn: "", countsUnknown: true };
  return <Chosen chosen={{ eyebrow, title: card.title ?? m.title, text: card.text, linkLabel: card.linkLabel ?? "Open", scene: card.scene ?? sceneFor(String(m.contentId)), size: card.size }} onClick={() => onOpen(item)} />;
}

function CardView({ card, onOpen }: { card: HomeCard; onOpen: (item: FlightDeckContent) => void }) {
  switch (card.type) {
    case "featured":
      return <FeaturedCard card={card} />;
    case "material":
      return <MaterialCard card={card} onOpen={onOpen} />;
    case "recent":
      return <RecentCard onOpen={onOpen} />;
    case "mustReads":
      return <MustReadsCard onOpen={onOpen} />;
    case "journey":
      // While the AI Sales Journey is off, the card is the "coming soon" one it has always been.
      return isPreviewEnabled("aiSalesJourney") ? <JourneyCard /> : <Placeholder label={CARD_LABEL[card.type].label} />;
  }
}

export default function TodayBriefing({ cards, onOpen, today }: { cards: readonly HomeCard[]; onOpen: (item: FlightDeckContent) => void; today?: string }) {
  const now = useLocalToday();
  const day = today ?? now;
  const shown = cards.filter((c) => cardLive(c, day));
  if (shown.length === 0) return null;
  return (
    <Box component="section" aria-labelledby="home-today" sx={{ mb: 5 }}>
      <Typography id="home-today" component="h2" sx={{ m: 0, mb: "20px", display: "flex", alignItems: "center", gap: "14px", fontSize: 26, fontWeight: 600, letterSpacing: "-0.4px" }}>
        <Box component="span" aria-hidden sx={{ width: 4, height: 24, bgcolor: "var(--fd-accent)" }} />
        Today's briefing
      </Typography>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", md: `repeat(${Math.min(3, shown.length)}, minmax(0, 1fr))` }, gridAutoRows: { xs: "auto", md: "240px" }, gridAutoFlow: "dense", gap: "20px" }}>
        {shown.map((c, i) => (
          <Box key={c.id} className="mission" sx={{ ...SPAN[CARD_LABEL[c.type].once ? "small" : c.size], minHeight: { xs: 200, md: 0 }, ...riseIn(i) }}>
            <CardView card={c} onOpen={onOpen} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
