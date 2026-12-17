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


import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router";
import { Box, Button, Card, CardActionArea, Chip, InputBase, keyframes, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@wso2/oxygen-ui";
import {
  BookOpenIcon,
  CalendarIcon,
  LayoutGridIcon,
  MessageSquareIcon,
  PinIcon,
  RouteIcon,
  SparklesIcon,
  StarIcon,
  TrophyIcon,
  type LucideIcon,
} from "@wso2/oxygen-ui-icons-react";
import { ACCENT, FLIGHT, FlightScene, hasPhoto, type Accent, type Scene } from "./art";
import { chamfer, HUD, HUD_MONO, HudOverlay, HudReadouts, LaunchOverlay, reducedMotion, WARM_INK, type HudReadout, type HudTrack } from "./bold";
import { riseIn } from "./motion";

const REDUCED = "@media (prefers-reduced-motion: reduce)";
const afterburner = keyframes`
  0%, 100% { box-shadow: 0 0 16px -4px #FF4D00, 0 0 0 0 rgba(255,115,0,0); }
  50%      { box-shadow: 0 0 28px 0 #FF4D00, 0 0 0 4px rgba(255,115,0,.12); }
`;
export const HUD_INK = "var(--fd-blue-label)";
const PILL_ON = { bgcolor: "var(--fd-ink)", color: "var(--fd-selected-ink)" };

export function Eyebrow({ children, icon }: { children: ReactNode; icon?: boolean }) {
  return (
    <Typography className="hud-eyebrow" variant="caption" sx={{ display: "flex", alignItems: "center", gap: 0.75, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", color: icon ? HUD_INK : WARM_INK }}>
      {icon && <SparklesIcon size={13} />}
      {children}
    </Typography>
  );
}

function Display({ children, large = true }: { children: ReactNode; large?: boolean }) {
  return (
    <Typography className="stencil" component="h1" sx={{ fontSize: large ? { xs: 40, md: 76 } : { xs: 32, md: 56 }, fontWeight: 800, lineHeight: 0.98, letterSpacing: "-0.035em", mt: 1, textShadow: "0 0 32px rgba(255,115,0,.25)" }}>
      {children}
    </Typography>
  );
}

/** Photos where the full HUD belongs in the picture: the cockpit and the radar room. */
const HUD_SCENES: Scene[] = ["hud", "radar"];

/** A page's hero. `open` (Home): headline beside a large scene; `panel` (Library): shorter, smaller headline. */
export function FlightHero({
  eyebrow,
  title,
  children,
  scene,
  image,
  accent = "orange",
  variant = "open",
  hud,
  track,
}: {
  eyebrow: string;
  title: ReactNode;
  children?: ReactNode;
  scene: Scene;
  /** A picture address an admin chose: shown instead of the scene. */
  image?: string;
  accent?: Accent;
  variant?: "open" | "panel";
  hud?: HudReadout[];
  track?: HudTrack;
}) {
  const tall = variant === "open";
  return (
    <Card component="section" aria-label={eyebrow} data-color-scheme="dark" sx={{ colorScheme: "dark", mb: tall ? 5 : 3.5, mt: tall ? 0.5 : 0, overflow: "hidden", color: "#F8FAFC", ...riseIn(0) }}>
      <Box sx={{ position: "relative", minHeight: { xs: tall ? 380 : 260, md: tall ? 470 : 320 }, display: "flex", alignItems: "center" }}>
        <Box sx={{ position: "absolute", inset: 0 }}>
          {image ? <Box component="img" src={image} alt="" referrerPolicy="no-referrer" sx={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <FlightScene scene={scene} accent={accent} motion />}
        </Box>
        <Box sx={{ display: { xs: "none", md: "block" } }}><HudOverlay heading={tall ? 340 : 20} readouts={hud} track={track} tint={accent === "orange" ? undefined : ACCENT[accent][1]} lines={!hasPhoto(scene) || HUD_SCENES.includes(scene)} /></Box>
        <Box aria-hidden sx={{ position: "absolute", inset: 0, background: "linear-gradient(90deg, rgba(6,11,23,.94) 0%, rgba(6,11,23,.78) 42%, rgba(6,11,23,.15) 78%, rgba(6,11,23,0) 100%)" }} />
        <Box sx={{ position: "relative", zIndex: 1, p: { xs: 2.5, md: tall ? 6 : 5 }, maxWidth: { xs: "100%", md: tall ? 720 : 640 }, minWidth: 0 }}>
          <Eyebrow icon={tall}>{eyebrow}</Eyebrow>
          <Display large={tall}>{title}</Display>
          {children && <Box sx={{ mt: 3 }}>{children}</Box>}
          {/* On phones the readouts sit under the words instead of over the scene. */}
          {((hud?.length ?? 0) > 0 || track) && <Box sx={{ mt: 2.5, display: { xs: "block", md: "none" } }}><HudReadouts readouts={hud ?? []} track={track} compact /></Box>}
        </Box>
      </Box>
    </Card>
  );
}

/** The Ask bar. A jet streaks across the screen, then `onAsk` runs with the question; blank questions do nothing. */
export function AskBar({
  placeholder = "Ask Flight Deck anything",
  button = "Ask",
  label = "Ask Flight Deck",
  onAsk,
  suggestions = [],
  maxLength,
}: {
  placeholder?: string;
  button?: string;
  label?: string;
  onAsk: (question: string) => void;
  suggestions?: string[];
  maxLength?: number;
}) {
  const [q, setQ] = useState("");
  const [launching, setLaunching] = useState(false);
  // One launch at a time, even for two sends in the same moment; none after the person has left the page; free again once it has asked.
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
        // A page that stays (a preview, say) can be asked again; one that goes simply isn't there to notice.
        launched.current = false;
        setLaunching(false);
      }
    }, 620);
  };
  return (
    <Box>
      <Box
        component="form"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          send(q);
        }}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          pl: 2.5,
          pr: 0.75,
          py: 0.75,
          maxWidth: 680,
          borderRadius: "2px",
          clipPath: chamfer(12),
          bgcolor: "rgba(6,11,23,.82)",
          border: 1,
          borderColor: "rgba(56,189,248,.55)",
          boxShadow: "inset 0 0 24px -8px rgba(56,189,248,.35)",
          backdropFilter: "blur(8px)",
          transition: "box-shadow 200ms ease, border-color 200ms ease",
          "&:focus-within": { borderColor: HUD, boxShadow: "inset 0 0 30px -6px rgba(56,189,248,.5)" },
        }}
      >
        <Box sx={{ color: HUD_INK, display: "flex" }}><SparklesIcon size={18} /></Box>
        <InputBase value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} inputProps={{ "aria-label": label, maxLength }} sx={{ flex: 1, fontSize: 16, py: 0.75, color: "#F8FAFC", "& input::placeholder": { color: "rgba(203,213,225,.7)", opacity: 1 } }} />
        <Button type="submit" variant="contained" disabled={launching} sx={{ borderRadius: "2px", clipPath: chamfer(8), px: 3.25, py: 1.15, fontWeight: 800, letterSpacing: ".12em", textTransform: "uppercase", background: `linear-gradient(90deg, ${FLIGHT.burner}, ${FLIGHT.flare})`, animation: `${afterburner} 1.8s ease-in-out infinite`, [REDUCED]: { animation: "none" } }}>
          {button}
        </Button>
      </Box>
      {suggestions.length > 0 && (
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", mt: 2 }}>
          {suggestions.map((s) => (
            <Chip key={s} label={s} clickable variant="outlined" onClick={() => send(s)} sx={{ borderRadius: "2px", bgcolor: "rgba(6,11,23,.6)", borderColor: "rgba(56,189,248,.4)", color: "#E2E8F0", fontFamily: HUD_MONO, fontWeight: 500, px: 0.5, height: 34, "&:hover": { borderColor: HUD } }} />
          ))}
        </Stack>
      )}
      {launching && <LaunchOverlay />}
    </Box>
  );
}

export function SectionTitle({ title, sub, action, id, titleStyle, subStyle }: { title: string; sub?: string; action?: ReactNode; id?: string; titleStyle?: CSSProperties; subStyle?: CSSProperties }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "flex-end", justifyContent: "space-between", mb: 2 }}>
      <Box>
        <Typography id={id} className="deck-title" component="h2" sx={{ fontSize: { xs: 22, md: 28 }, fontWeight: 800, letterSpacing: "-0.02em" }} style={titleStyle}>{title}</Typography>
        {sub && <Typography variant="body2" color="text.secondary" style={subStyle}>{sub}</Typography>}
      </Box>
      {action}
    </Stack>
  );
}

export type QuickIcon = "pin" | "star" | "grid" | "route" | "calendar" | "message" | "trophy" | "book";
export const QUICK_ICON: Record<QuickIcon, LucideIcon> = { pin: PinIcon, star: StarIcon, grid: LayoutGridIcon, route: RouteIcon, calendar: CalendarIcon, message: MessageSquareIcon, trophy: TrophyIcon, book: BookOpenIcon };
const QUICK_TINT: Record<QuickIcon, string> = { pin: FLIGHT.flare, star: "#0284C7", grid: "#0284C7", route: "#0284C7", calendar: "#0284C7", message: "#0284C7", trophy: "#D97706", book: "#0284C7" };
export const quickTint = (icon: QuickIcon) => QUICK_TINT[icon];

/** A tile with an icon and a label, for quick links and "browse" lists. `row` lays the icon beside the label. */
export function QuickTile({ label, icon: Icon, tint = "#0284C7", to, onClick, index = 0, row }: { label: string; icon: LucideIcon; tint?: string; /** A page in One WSO2. */ to?: string; /** Or what to do on click, for a link that leaves it. */ onClick?: () => void; index?: number; row?: boolean }) {
  return (
    <Card variant="outlined" sx={{ borderRadius: "18px", height: "100%", transition: "transform 200ms ease, box-shadow 200ms ease", "&:hover": { transform: "translateY(-3px)", boxShadow: "0 16px 30px -18px rgba(13,26,51,.4)" }, "&:hover .tile-icon": { transform: "rotate(-8deg) scale(1.06)" }, ...riseIn(index), [REDUCED]: { animation: "none", "&:hover": { transform: "none" } } }}>
      <CardActionArea {...(to !== undefined ? { component: Link, to } : { onClick })} sx={{ height: "100%" }}>
        <Box sx={{ p: row ? 1.75 : 2.25, display: "flex", flexDirection: row ? "row" : "column", alignItems: "center", gap: 1.5, textAlign: row ? "left" : "center", width: "100%" }}>
          <Box className="tile-icon" sx={{ width: 46, height: 46, flexShrink: 0, borderRadius: "2px", clipPath: chamfer(8), display: "grid", placeItems: "center", color: tint === "#0284C7" ? "light-dark(#0284C7, #38BDF8)" : tint, bgcolor: `${tint}1F`, border: `1px solid ${tint}66`, transition: "transform 200ms ease", [REDUCED]: { transition: "none" } }}>
            <Icon size={20} />
          </Box>
          <Typography variant="body2" sx={{ fontWeight: 700, letterSpacing: ".04em", textTransform: "uppercase", fontSize: 12.5, overflowWrap: "anywhere" }}>{label}</Typography>
        </Box>
      </CardActionArea>
    </Card>
  );
}

export function PillTabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; label: string }) {
  return (
    <ToggleButtonGroup
      exclusive
      value={value}
      onChange={(_, v: T | null) => v !== null && onChange(v)}
      aria-label={label}
      sx={{ gap: 1, flexWrap: "wrap", "& .MuiToggleButtonGroup-grouped": { border: 1, borderColor: "divider", borderRadius: "999px !important", ml: "0 !important" } }}
    >
      {options.map((o) => (
        <ToggleButton key={o.id} value={o.id} sx={{ textTransform: "none", px: 2.25, py: 0.9, fontWeight: 600, bgcolor: "background.paper", "&.Mui-selected, &.Mui-selected:hover": { ...PILL_ON, borderColor: "transparent" } }}>
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

export function TypeBadge({ label }: { label: string }) {
  return (
    <Box component="span" className="hud-badge" sx={{ position: "absolute", left: 12, top: 12, zIndex: 1, px: 1.1, py: 0.35, borderRadius: "2px", bgcolor: "rgba(6,11,23,.82)", border: "1px solid rgba(255,181,71,.5)", color: FLIGHT.sun, fontSize: 11.5, fontWeight: 700, textTransform: "uppercase" }}>
      {label}
    </Box>
  );
}

export function TagStripe({ color, label }: { color: string; label?: string | null }) {
  return (
    <>
      <Box aria-hidden sx={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 4, zIndex: 1, bgcolor: color }} />
      {label && (
        <Box component="span" className="hud-badge" sx={{ position: "absolute", left: 12, bottom: 14, zIndex: 1, display: "inline-flex", alignItems: "center", gap: 0.75, maxWidth: "calc(100% - 24px)", px: 1, py: 0.3, borderRadius: "2px", bgcolor: "rgba(6,11,23,.82)", color: "#E2E8F0", fontSize: 11.5 }}>
          <Box component="span" aria-hidden sx={{ width: 8, height: 8, flexShrink: 0, borderRadius: "50%", bgcolor: color }} />
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</Box>
        </Box>
      )}
    </>
  );
}
