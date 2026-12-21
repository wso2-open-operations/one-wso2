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

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box } from "@wso2/oxygen-ui";
import type { FlightDeckContent, FlightDeckTestimonial } from "../api/flightDeckTypes";
import { NIGHT_CANVAS_SX } from "../flight/bold";
import type { HomeLayout, HomeSectionId } from "../layout/homeLayout";
import BrandBar from "./BrandBar";
import ContentCard from "./ContentCard";
import { FeedFrame, FeedRow } from "./ContentFeed";
import { SpotlightFrame, SpotlightRow } from "./CustomerSpotlight";
import QuickLinks from "./QuickLinks";
import TodayBriefing from "./TodayBriefing";
import WingmanHero from "./WingmanHero";
import HeroBanner from "./HeroBanner";

const HOME_WIDTH = 1200;

// Stand-ins for the feed and the spotlight, so the preview doesn't depend on what is in them today.
const SAMPLE_CONTENT: FlightDeckContent[] = [1, 2, 3, 4].map((id) => ({
  contentId: -id,
  contentLink: "https://example.com/sample",
  contentType: "external",
  contentSubtype: "generic",
  description: "Sample content title",
  likesCount: 0,
  commentCount: 0,
  createdOn: "",
  tags: ["Sample"],
}));
const SAMPLE_CUSTOMERS: FlightDeckTestimonial[] = [1, 2, 3, 4].map((id) => ({ id: -id, logoUrl: "", name: "Customer name", subTitle: "Industry · Region", websiteUrl: "https://example.com", linkLabel: "Read the story", isShareable: id % 2 === 0 }));

const nothing = () => undefined;

function Scaled({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 0.5, height: 0 });
  useEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i || typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(() => setSize({ scale: Math.min(1, o.clientWidth / HOME_WIDTH), height: i.offsetHeight }));
    watcher.observe(o);
    watcher.observe(i);
    return () => watcher.disconnect();
  }, []);
  return (
    <Box ref={outer} sx={{ position: "relative", width: "100%", height: size.height ? size.height * size.scale : undefined, minHeight: size.height ? undefined : 240, overflow: "hidden", borderRadius: 1.5 }}>
      <Box ref={inner} sx={{ width: HOME_WIDTH, transform: `scale(${size.scale})`, transformOrigin: "0 0", position: "absolute", top: 0, left: 0 }}>{children}</Box>
    </Box>
  );
}

export default function HomePreview({ layout, today }: { layout: HomeLayout; today: string }) {
  const sections: Record<HomeSectionId, ReactNode> = {
    quick: <Box component="section" aria-label="Quick links" sx={{ mb: 5 }}><QuickLinks extra={layout.quick.extra} /></Box>,
    today: <TodayBriefing cards={layout.today} onOpen={nothing} today={today} />,
    feed: (
      <Box component="section" aria-label="Content feed" sx={{ mb: 5 }}>
        <FeedFrame deck tab="new" onTab={nothing} onScroll={nothing}>
          <FeedRow deck items={SAMPLE_CONTENT} tab="new" renderCard={(item, k) => <ContentCard deck item={item} index={k} pinned={false} onOpen={nothing} onTogglePin={nothing} onToggleLike={nothing} />} />
        </FeedFrame>
      </Box>
    ),
    spotlight: <SpotlightFrame onScroll={nothing}><SpotlightRow list={SAMPLE_CUSTOMERS} /></SpotlightFrame>,
  };
  return (
    <Box data-testid="home-preview" inert aria-hidden sx={{ pointerEvents: "none", userSelect: "none" }}>
      <Scaled>
        <Box sx={{ position: "relative", p: 3, minWidth: 0, overflowX: "clip", ...NIGHT_CANVAS_SX }}>
          <BrandBar />
          <WingmanHero onAsk={nothing} banner={layout.banner ? <HeroBanner banner={layout.banner} /> : undefined} />
          {layout.sections.filter((s) => s.visible).map((s) => <Box key={s.id} data-testid={`preview-${s.id}`}>{sections[s.id]}</Box>)}
        </Box>
      </Scaled>
    </Box>
  );
}
