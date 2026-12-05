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


import { useEffect, useState, type ReactNode } from "react";
import { Box, keyframes } from "@wso2/oxygen-ui";
import { FLIGHT, JET_PATH } from "./art";
// Flight Deck's fonts, bundled with the app (one-wso2's CSP allows font-src
// 'self' only, so no font services) and loaded with the Flight Deck pages that use
// this kit. All three are OFL. Latin is the only subset that downloads.
import "@fontsource/saira-stencil-one/400.css";
import "@fontsource-variable/saira/wdth.css";
import "@fontsource/b612-mono/latin-400.css";

const REDUCED = "@media (prefers-reduced-motion: reduce)";
const lockOn = keyframes`
  from { opacity: 1; inset: 30px; }
  60%  { opacity: 1; inset: 6px; }
  to   { opacity: 0; inset: 8px; }
`;
const boot = keyframes`
  0%   { opacity: 0; }
  15%  { opacity: 1; }
  80%  { opacity: 1; }
  100% { opacity: 0; }
`;
const scan = keyframes`
  from { transform: translateY(-100%); }
  to   { transform: translateY(100vh); }
`;
const drawIn = keyframes`
  from { stroke-dashoffset: 400; }
  to   { stroke-dashoffset: 0; }
`;

// Fonts: stencil for hero headlines, Saira for sections, B612 Mono for numbers, Inter for the rest.
export const STENCIL = '"Saira Stencil One", "Inter Variable", sans-serif';
export const DISPLAY = '"Saira Variable", "Inter Variable", sans-serif';
export const HUD_MONO = '"B612 Mono", ui-monospace, monospace';
export const LABEL_SX = { fontFamily: '"Inter Variable", sans-serif', fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" } as const;
export const HUD = "#38BDF8";
/** Sunset amber for non-AI accents; HUD cyan is kept for what the AI does. */
export const WARM_INK = "light-dark(#B45309, #FFB547)";
const WARM_LINE = "light-dark(rgba(180,83,9,.24), rgba(255,181,71,.2))";

export const chamfer = (n = 16) => `polygon(${n}px 0, 100% 0, 100% calc(100% - ${n}px), calc(100% - ${n}px) 100%, 0 100%, 0 ${n}px)`;

const bracket = (c: string) =>
  [
    `linear-gradient(${c}, ${c}) top right / 16px 2px no-repeat`,
    `linear-gradient(${c}, ${c}) top right / 2px 16px no-repeat`,
    `linear-gradient(${c}, ${c}) bottom left / 16px 2px no-repeat`,
    `linear-gradient(${c}, ${c}) bottom left / 2px 16px no-repeat`,
  ].join(", ");

/**
 * The canvas: night in dark mode, day ops in light (light-dark() follows the scheme).
 * Heroes set data-color-scheme="dark" to stay dark.
 */
export const NIGHT_CANVAS_SX = {
  bgcolor: "light-dark(#EEF3F8, #060B17)",
  backgroundImage: [
    "radial-gradient(110% 55% at 75% -12%, light-dark(rgba(255,115,0,.10), rgba(255,115,0,.20)), transparent 62%)",
    "radial-gradient(70% 45% at -5% 0%, light-dark(rgba(180,83,9,.06), rgba(255,181,71,.07)), transparent 60%)",
  ].join(", "),
  backgroundAttachment: "local",

  "& .MuiCard-root": {
    borderRadius: "0 !important",
    clipPath: chamfer(16),
    position: "relative",
    backgroundColor: "light-dark(rgba(255,255,255,.88), rgba(9,18,38,.78))",
    backgroundImage: "linear-gradient(180deg, light-dark(rgba(180,83,9,.04), rgba(255,181,71,.05)), rgba(255,181,71,0) 45%)",
    border: `1px solid ${WARM_LINE}`,
    boxShadow: "light-dark(0 14px 30px -24px rgba(13,26,51,.45), none)",
    backdropFilter: "blur(6px)",
    "&::after": { content: '""', position: "absolute", inset: 8, pointerEvents: "none", background: bracket(WARM_INK), opacity: 0, transition: "opacity 180ms ease, inset 180ms ease", zIndex: 2 },
    "&:hover::after": { opacity: 1, inset: 4 },
  },
  // Content inside a slide is part of its panel: no second frame or cut corner.
  "& .slide .MuiCard-root, & .slide .MuiPaper-root": { clipPath: "none", border: 0, background: "transparent", backdropFilter: "none", "&::after": { display: "none" } },
  "& .MuiButton-root": { borderRadius: "2px", letterSpacing: ".04em" },
  "& .MuiButton-contained": { background: `linear-gradient(90deg, ${FLIGHT.burner}, ${FLIGHT.flare})`, color: "#fff", boxShadow: `0 0 18px -4px ${FLIGHT.flare}` },
  "& .MuiButton-outlined": { borderColor: "light-dark(rgba(180,83,9,.5), rgba(255,181,71,.5))", color: WARM_INK },
  "& .MuiChip-root": { borderRadius: "3px" },
  "& .MuiToggleButtonGroup-grouped": { borderRadius: "2px !important", borderColor: `${WARM_LINE} !important`, bgcolor: "light-dark(rgba(255,255,255,.85), rgba(9,18,38,.7)) !important", color: "light-dark(#334155, #CBD5E1) !important" },
  "& .MuiToggleButtonGroup-grouped.Mui-selected": { bgcolor: "light-dark(rgba(180,83,9,.1), rgba(255,181,71,.14)) !important", color: `${WARM_INK} !important`, borderColor: `${WARM_INK} !important`, boxShadow: `0 0 14px -4px ${FLIGHT.sun}` },
  "& h1, & .stencil": { fontFamily: STENCIL, fontWeight: "400 !important", letterSpacing: "0.01em !important", textTransform: "uppercase" },
  "& .deck-title": { fontFamily: DISPLAY, fontStretch: "75%", fontWeight: "700 !important", letterSpacing: "0.02em !important", textTransform: "uppercase" },
  "& .hud-eyebrow, & .hud-badge": LABEL_SX,
  "& .hud-num": { fontFamily: HUD_MONO, fontVariantNumeric: "tabular-nums", textShadow: "light-dark(none, 0 0 18px rgba(56,189,248,.35))" },
  "& .contacts .MuiCard-root::after": { animation: `${lockOn} 900ms ease both`, animationDelay: "calc(var(--i, 0) * 70ms)" },
  "& section:has(form[role=search]:hover) .jet-burner, & section:has(form[role=search]:focus-within) .jet-burner": { filter: `brightness(1.5) drop-shadow(0 0 8px ${FLIGHT.flare})`, transform: "scaleY(1.35)" },
  "& .jet-burner": { transition: "filter 250ms ease, transform 250ms ease" },
  [REDUCED]: { "& .MuiCard-root::after": { transition: "none" }, "& .contacts .MuiCard-root::after": { animation: "none" }, "& .jet-burner": { transition: "none" } },
} as const;

/** Once per session, on the first Flight Deck page, the HUD boots with brackets and a scan line. Skipped with reduced motion. */
const BOOT_KEY = "flight-deck-hud-boot";

function shouldBoot(): boolean {
  if (reducedMotion()) return false;
  try {
    return !sessionStorage.getItem(BOOT_KEY);
  } catch {
    return false;
  }
}

export function HudBoot() {
  const [show, setShow] = useState(() => shouldBoot());
  useEffect(() => {
    if (!show) return;
    try {
      sessionStorage.setItem(BOOT_KEY, "1");
    } catch {
      // Storage is blocked: the boot may play again on the next page, which is harmless.
    }
    const t = setTimeout(() => setShow(false), 1100);
    return () => clearTimeout(t);
  }, [show]);
  if (!show) return null;
  return (
    <Box aria-hidden sx={{ position: "absolute", inset: 0, zIndex: 5, pointerEvents: "none", overflow: "hidden", animation: `${boot} 1100ms ease both` }}>
      <Box sx={{ position: "absolute", inset: 18, border: "1px solid transparent", background: [
        `linear-gradient(${HUD}, ${HUD}) top left / 60px 2px no-repeat`, `linear-gradient(${HUD}, ${HUD}) top left / 2px 60px no-repeat`,
        `linear-gradient(${HUD}, ${HUD}) top right / 60px 2px no-repeat`, `linear-gradient(${HUD}, ${HUD}) top right / 2px 60px no-repeat`,
        `linear-gradient(${HUD}, ${HUD}) bottom left / 60px 2px no-repeat`, `linear-gradient(${HUD}, ${HUD}) bottom left / 2px 60px no-repeat`,
        `linear-gradient(${HUD}, ${HUD}) bottom right / 60px 2px no-repeat`, `linear-gradient(${HUD}, ${HUD}) bottom right / 2px 60px no-repeat`,
      ].join(", ") }} />
      <Box sx={{ position: "absolute", left: 0, right: 0, top: 0, height: 120, background: `linear-gradient(rgba(56,189,248,0), rgba(56,189,248,.18))`, borderBottom: `1px solid ${HUD}`, animation: `${scan} 900ms linear both` }} />
      <Box component="svg" viewBox="0 0 400 60" sx={{ position: "absolute", left: 40, top: 34, width: 260, height: 40, color: HUD, "& path": { strokeDasharray: 400, animation: `${drawIn} 700ms ease both` } }}>
        <path d="M0 30 H60 L70 10 H130 L140 30 H400" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <text x="150" y="26" fontFamily="B612 Mono, monospace" fontSize="14" fill="currentColor">SYS ▸ READY</text>
      </Box>
    </Box>
  );
}

export function Reticle({ on, size = 16 }: { on: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
      {on && <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />}
    </svg>
  );
}

const glow = keyframes`
  0%, 100% { opacity: .75; }
  50%      { opacity: 1; }
`;

export type LampColor = "green" | "amber" | "red" | "cyan";
const LAMP: Record<LampColor, string> = { green: "#4ADE80", amber: "#FBBF24", red: "#F43F5E", cyan: HUD };

export function Lamp({ color, label, sx }: { color: LampColor; label: string; sx?: object }) {
  const c = LAMP[color];
  return (
    <Box
      role="img"
      aria-label={label}
      title={label}
      sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: c, boxShadow: `0 0 0 2px rgba(6,11,23,.9), 0 0 10px 2px ${c}`, animation: `${glow} 2.4s ease-in-out infinite`, [REDUCED]: { animation: "none" }, ...sx }}
    />
  );
}

export interface HudReadout {
  label: string;
  value: ReactNode;
  alert?: boolean;
}
export interface HudTrack {
  label: string;
  value: number;
  max: number;
}

/** Live readouts in HUD type, such as "MUST-READS ▸ 2". */
export function HudReadouts({ readouts, track, compact }: { readouts: HudReadout[]; track?: HudTrack; compact?: boolean }) {
  return (
    <Box role="list" aria-label="Readouts" sx={{ display: "flex", flexWrap: "wrap", gap: compact ? 1 : 1.25, alignItems: "stretch", fontFamily: HUD_MONO, color: HUD }}>
      {readouts.map((r) => (
        <Box key={r.label} role="listitem" sx={{ display: "flex", alignItems: "baseline", gap: 1, px: compact ? 1.25 : 1.5, py: compact ? 0.5 : 0.75, border: "1px solid rgba(56,189,248,.45)", bgcolor: "rgba(6,11,23,.72)", clipPath: chamfer(7) }}>
          <Box component="span" sx={{ fontSize: compact ? 10.5 : 11, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.85 }}>{r.label}</Box>
          <Box component="span" aria-hidden sx={{ opacity: 0.6 }}>▸</Box>
          <Box component="span" className="hud-num" sx={{ fontSize: compact ? 16 : 20, lineHeight: 1, color: r.alert ? FLIGHT.sun : "#F8FAFC" }}>{r.value}</Box>
        </Box>
      ))}
      {track && (
        <Box role="listitem" aria-label={`${track.label}: ${track.value} of ${track.max}`} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 0.75, border: "1px solid rgba(56,189,248,.45)", bgcolor: "rgba(6,11,23,.72)", clipPath: chamfer(7), minWidth: 180 }}>
          <Box component="span" sx={{ fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", opacity: 0.85 }}>{track.label}</Box>
          <Box aria-hidden sx={{ flex: 1, height: 6, position: "relative", background: "repeating-linear-gradient(90deg, rgba(56,189,248,.5) 0 2px, transparent 2px 10px)" }}>
            <Box sx={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.min(100, (track.value / track.max) * 100)}%`, bgcolor: FLIGHT.burner, boxShadow: `0 0 10px ${FLIGHT.flare}` }} />
          </Box>
          <Box component="span" className="hud-num" sx={{ fontSize: 14, color: "#F8FAFC" }}>{track.value}/{track.max}</Box>
        </Box>
      )}
    </Box>
  );
}

/** The heads-up display over a hero's scene; `lines` off keeps only the readouts, for photos where the lines would clutter. */
export function HudOverlay({ heading = 340, readouts, track, tint = HUD, lines = true }: { heading?: number; readouts?: HudReadout[]; track?: HudTrack; /** The HUD's colour: a product's hue on its own pages. */ tint?: string; lines?: boolean }) {
  const ticks = Array.from({ length: 13 }, (_, i) => heading - 30 + i * 5);
  const label = (h: number) => {
    const d = ((h % 360) + 360) % 360;
    return d === 0 ? "N" : d === 90 ? "E" : d === 180 ? "S" : d === 270 ? "W" : String(Math.round(d / 10)).padStart(2, "0");
  };
  return (
    <>
      {lines && <Box aria-hidden sx={{ position: "absolute", inset: 0, pointerEvents: "none", color: tint, opacity: 0.85 }}>
        <svg viewBox="0 0 600 300" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" strokeWidth="1.2">
          <g fontFamily="B612 Mono, monospace" fontSize="10" fill="currentColor" stroke="none">
            {ticks.map((h, i) => (
              <g key={h} transform={`translate(${180 + i * 20} 38)`}>
                <rect x="-0.5" y={h % 10 === 0 ? 0 : 4} width="1" height={h % 10 === 0 ? 8 : 4} />
                {h % 10 === 0 && <text x="0" y="20" textAnchor="middle">{label(h)}</text>}
              </g>
            ))}
            <path d="M300 50 l-5 7 h10 z" />
          </g>
          {[-50, -25, 25, 50].map((d) => <path key={d} d={`M245 ${150 + d} h30 M325 ${150 + d} h30`} strokeDasharray={d > 0 ? "5 4" : undefined} opacity="0.7" />)}
          <path d="M230 150 h45 M325 150 h45" strokeWidth="1.6" />
          <circle cx="300" cy="150" r="8" />
          <path d="M292 150 h-10 M308 150 h10 M300 142 v-8" />
          {[0, 1, 2, 3, 4, 5, 6].map((k) => <path key={k} d={`M140 ${105 + k * 15} h${k % 2 ? 6 : 12} M462 ${105 + k * 15} h-${k % 2 ? 6 : 12}`} opacity="0.7" />)}
        </svg>
      </Box>}
      {((readouts?.length ?? 0) > 0 || track) && (
        <Box sx={{ position: "absolute", right: { md: 24 }, bottom: { md: 22 }, zIndex: 1, maxWidth: "60%" }}>
          <HudReadouts readouts={readouts ?? []} track={track} />
        </Box>
      )}
    </>
  );
}

export function JetGlyph({ size = 22, color = "#fff", angle = 0 }: { size?: number; color?: string; angle?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ transform: `rotate(${angle}deg)`, display: "block" }}>
      <path d={JET_PATH} fill={color} />
    </svg>
  );
}

const streak = keyframes`
  0%   { transform: translate(-20vw, 40vh) rotate(62deg); opacity: 0; }
  12%  { opacity: 1; }
  100% { transform: translate(115vw, -30vh) rotate(62deg); opacity: 1; }
`;

/** The catapult launch: a jet streaks across the screen before Smart Search opens. */
export function LaunchOverlay() {
  return (
    <Box aria-hidden sx={{ position: "fixed", inset: 0, zIndex: 2000, pointerEvents: "none", overflow: "hidden" }}>
      <Box sx={{ position: "absolute", left: 0, top: 0, animation: `${streak} 650ms cubic-bezier(.5,0,.2,1) forwards`, display: "flex", alignItems: "center", flexDirection: "column" }}>
        <JetGlyph size={86} />
        <Box sx={{ width: 6, height: 240, mt: -1, background: `linear-gradient(${FLIGHT.flare}, rgba(255,77,0,0))`, filter: "blur(2px)" }} />
      </Box>
    </Box>
  );
}

export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
