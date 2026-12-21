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

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box } from "@wso2/oxygen-ui";
import { LaunchOverlay, reducedMotion } from "../flight/bold";
import { FlightScene, type Scene } from "../flight/art";
import { FD } from "../flight/palette";
import FallbackImage from "./FallbackImage";

const BASE = `${import.meta.env.BASE_URL}flight-deck/wingman/`;
const FONT = "'Sora Variable', Sora, Inter, Arial, sans-serif";
const ORANGE = FD.accent;
const HERO_ACCENT = FD.heroAccent;
// The compass strip: a tick every 15.83 px, a long one with a label every sixth tick.
const HOME_COMPASS = ["210", "240", "W", "300", "330"];
const CORNERS = [
  { top: 18, left: 18, borderWidth: "1.5px 0 0 1.5px" },
  { top: 18, right: 18, borderWidth: "1.5px 1.5px 0 0" },
  { bottom: 18, left: 18, borderWidth: "0 0 1.5px 1.5px" },
  { bottom: 18, right: 18, borderWidth: "0 1.5px 1.5px 0" },
];

function Compass({ labels }: { labels: readonly string[] }) {
  const ticks = Array.from({ length: 25 }, (_, i) => i);
  return (
    <Box aria-hidden sx={{ position: "absolute", top: 22, right: 48, display: { xs: "none", md: "block" } }}>
      <svg aria-hidden width="380" height="46" viewBox="0 0 380 46" style={{ display: "block" }}>
        {ticks.map((i) => {
          const x = (i * 380) / 24;
          const major = i % 6 === 0;
          return (
            <g key={i}>
              <line x1={x} y1={major ? 26 : 30} x2={x} y2={38} stroke="#FFFFFF" strokeOpacity={major ? 0.8 : 0.45} strokeWidth="1.2" />
              {major && <text x={x} y="20" textAnchor="middle" fontFamily={FONT} fontSize="11" fontWeight="500" fill="#FFFFFF" fillOpacity="0.85">{labels[i / 6]}</text>}
            </g>
          );
        })}
        <path d="M184.0 44 L190.0 38 L196.0 44 Z" style={{ fill: HERO_ACCENT }} />
      </svg>
    </Box>
  );
}

const MOTTO = ["ONE MISSION", "ONE PLATFORM", "ONE TEAM"];

/** The strip under the hero: the line "Winning trusted AI governance", then One mission, One platform, One team. */
function MottoStrip() {
  const word = { fontFamily: FONT, fontSize: 13, fontWeight: 600, letterSpacing: "4px", color: FD.ink } as const;
  return (
    <Box component="section" aria-label="Our motto" sx={{ WebkitFontSmoothing: "auto", MozOsxFontSmoothing: "auto", mb: 5, display: "flex", alignItems: "center", justifyContent: "center", gap: "26px", rowGap: 1.5, flexWrap: "wrap", p: "16px 24px", borderRadius: "14px", bgcolor: FD.panel, border: `1px solid ${FD.line}`, boxShadow: FD.shadow }}>
      <Box component="p" sx={{ m: 0, flexBasis: "100%", textAlign: "center", fontFamily: FONT, fontSize: 12, fontWeight: 600, letterSpacing: "2.5px", textTransform: "uppercase", color: FD.blueLabel }}>Winning trusted AI governance</Box>
      {MOTTO.map((w, i) => (
        <Box key={w} component="span" sx={{ display: "contents" }}>
          {i > 0 && <Box component="span" aria-hidden sx={{ width: 6, height: 6, bgcolor: ORANGE }} />}
          <Box component="span" sx={word}>{w}</Box>
        </Box>
      ))}
    </Box>
  );
}

/** The hero card both pages share: the photo, the dark fade, the corner lines, the compass, then the words and whatever goes under them (`children`). */
export function HeroFrame({ label, image, objectPosition, minHeight, eyebrow, title, titleSize, compass, bottomGap, children, overlay, background, above }: { label: string; image: string; objectPosition: string; minHeight: number; eyebrow: string; title: ReactNode; titleSize: { xs: number; md: number }; compass: readonly string[]; bottomGap: string; children?: ReactNode; overlay?: ReactNode; /** Shown instead of the photo `image`. */ background?: ReactNode; /** Shown first, above the accent bar and the eyebrow. */ above?: ReactNode }) {
  return (
    <Box component="section" aria-label={label} data-color-scheme="dark" sx={{ colorScheme: "dark", WebkitFontSmoothing: "auto", MozOsxFontSmoothing: "auto", position: "relative", overflow: "hidden", mt: 0.5, mb: bottomGap, minHeight, borderRadius: "26px", bgcolor: "#050A1C", boxShadow: "0 1px 2px rgba(0,0,0,0.3), 0 14px 36px rgba(0,0,0,0.35)", display: "flex", alignItems: "center", fontFamily: FONT }}>
      {background ?? <Box component="img" src={`${BASE}${image}`} alt="" sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition }} />}
      <Box aria-hidden sx={{ position: "absolute", inset: 0, background: {
        // The text runs the full width on a phone and about 60-75% of it on a laptop, so the dark side reaches past the text, whatever picture is behind.
        xs: "linear-gradient(rgba(5,10,28,0.72), rgba(5,10,28,0.72)), linear-gradient(0deg, rgba(5,10,28,0.55) 0%, rgba(5,10,28,0) 35%)",
        md: "linear-gradient(90deg, rgba(5,10,28,0.88) 0%, rgba(5,10,28,0.72) 45%, rgba(5,10,28,0.3) 70%, rgba(5,10,28,0.05) 90%), linear-gradient(0deg, rgba(5,10,28,0.55) 0%, rgba(5,10,28,0) 35%)",
      } }} />
      {CORNERS.map((c, i) => (
        <Box key={i} component="span" aria-hidden sx={{ position: "absolute", width: 22, height: 22, borderColor: "rgba(255,255,255,0.7)", borderStyle: "solid", pointerEvents: "none", ...c }} />
      ))}
      <Compass labels={compass} />
      <Box sx={{ position: "relative", zIndex: 1, flex: "1 1 auto", maxWidth: 760, p: { xs: 3, md: 7 }, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 2, color: "#FFFFFF", minWidth: 0 }}>
        {above}
        <Box component="span" aria-hidden sx={{ display: "block", width: 44, height: 4, bgcolor: HERO_ACCENT }} />
        {eyebrow && <Box component="span" sx={{ fontFamily: FONT, fontSize: 12, fontWeight: 600, letterSpacing: "2.5px", textTransform: "uppercase", color: "#A9C2FF" }}>{eyebrow}</Box>}
        <Box component="h1" sx={{ m: 0, fontSize: { xs: titleSize.xs, md: titleSize.md }, lineHeight: 1.04, "&&": { fontFamily: FONT, fontWeight: "600 !important", letterSpacing: "-1.4px !important", textTransform: "none" } }}>{title}</Box>
        {children}
      </Box>
      {overlay}
    </Box>
  );
}

/** The hero of the other Flight Deck pages: a flight picture (or an address), a small label, the page title and, if there is one, a line under it. */
export function PageHero({ eyebrow = "Flight Deck", title, scene, image, label, children }: { eyebrow?: string; title: ReactNode; scene: Scene; image?: string; /** The name screen readers give the hero; the title when that is plain text, else the eyebrow. */ label?: string; children?: ReactNode }) {
  return (
    <HeroFrame
      label={label ?? (typeof title === "string" ? title : eyebrow)}
      image=""
      objectPosition="center"
      minHeight={380}
      eyebrow={eyebrow}
      title={title}
      titleSize={{ xs: 40, md: 56 }}
      compass={["030", "060", "E", "120", "150"]}
      bottomGap="24px"
      background={<Box sx={{ position: "absolute", inset: 0 }}>{image ? <FallbackImage src={image} lazy={false} fallback={<FlightScene scene={scene} />} /> : <FlightScene scene={scene} />}</Box>}
    >
      {children}
    </HeroFrame>
  );
}

/** The Library hero: the hangar photo, "The Hangar", and the Library search (`children`). */
export function HangarHero({ children }: { children?: ReactNode }) {
  return (
    <>
      <HeroFrame label="The Hangar" image="hangar.jpg" objectPosition="center 30%" minHeight={380} eyebrow="Content library" title="The Hangar" titleSize={{ xs: 40, md: 56 }} compass={["030", "060", "E", "120", "150"]} bottomGap="40px">
        {children}
      </HeroFrame>
    </>
  );
}

/** The Home hero: the carrier-deck photo, "What's your mission today?", and the Ask bar. `onAsk` runs with the question; blank questions do nothing. */
export default function WingmanHero({ onAsk, maxLength, banner }: { onAsk: (question: string) => void; maxLength?: number; banner?: ReactNode }) {
  const [q, setQ] = useState("");
  const [launching, setLaunching] = useState(false);
  const launched = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const send = (text: string) => {
    const question = text.trim();
    if (!question || launched.current) return;
    if (reducedMotion()) return onAsk(question);
    launched.current = true;
    setLaunching(true);
    timer.current = setTimeout(() => {
      try {
        onAsk(question);
      } finally {
        launched.current = false;
        setLaunching(false);
      }
    }, 620);
  };
  return (
    <>
    <HeroFrame label="Ask your Wingman" image="hero.jpg" objectPosition="center 55%" minHeight={480} eyebrow="AI Wingman on standby" title={<>What’s your<br />mission today?</>} titleSize={{ xs: 44, md: 72 }} compass={HOME_COMPASS} bottomGap="14px" overlay={launching ? <LaunchOverlay /> : undefined} above={banner}>
      <Box
        component="form"
        role="search"
        onSubmit={(e) => { e.preventDefault(); send(q); }}
        sx={{ width: "100%", maxWidth: 660, display: "flex", alignItems: "center", gap: 1.5, p: "7px 7px 7px 22px", boxSizing: "border-box", borderRadius: "999px", bgcolor: FD.panel, boxShadow: "0 20px 50px rgba(0,0,0,0.35)", "&:focus-within": { boxShadow: `0 0 0 3px ${FD.heroAccent}, 0 20px 50px rgba(0,0,0,0.35)` } }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden style={{ flex: "none", fill: FD.blue }}><path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z" /></svg>
        <Box component="input" value={q} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setQ(e.target.value)} placeholder="Ask your Wingman anything" aria-label="Ask your Wingman anything" maxLength={maxLength} sx={{ flexGrow: 1, minWidth: 0, bgcolor: "transparent", border: 0, outline: "none", color: FD.ink, fontSize: 16, fontFamily: FONT, "&::placeholder": { color: FD.muted, opacity: 1 } }} />
        <Box component="button" type="submit" disabled={launching} sx={{ flex: "none", minHeight: 50, px: 3, borderRadius: "999px", bgcolor: ORANGE, color: FD.accentInk, border: 0, fontFamily: FONT, fontSize: 15, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}>Ask</Box>
      </Box>
    </HeroFrame>
    <MottoStrip />
    </>
  );
}
