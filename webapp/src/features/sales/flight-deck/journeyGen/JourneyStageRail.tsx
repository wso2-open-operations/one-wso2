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

import { Box, ButtonBase, Typography, useMediaQuery, useTheme } from "@wso2/oxygen-ui";
import { WARM_INK } from "../flight/bold";
import { STAGES, type StageKey } from "./journeyTypes";

/** The id of the panel that the stage tabs control. */
export const STAGE_PANEL_ID = "journey-stage-panel";

/** The nine stages, one under the other on a wide screen and in a row to scroll on a narrow one. A filled ring says the stage has sections. */
export default function JourneyStageRail({ counts, active, onChange }: { counts: Readonly<Record<StageKey, number>>; active: StageKey; onChange: (stage: StageKey) => void }) {
  // The same breakpoint as the layout below: a column from "md" up, a row under it.
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("md"), { noSsr: true });
  // The arrows of the layout move focus (Home and End go to the ends) and wrap around; Enter and Space then choose, as on any button.
  const moveFocus = (event: React.KeyboardEvent, index: number) => {
    const step = (wide ? { ArrowDown: 1, ArrowUp: -1 } : { ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[event.key];
    const target = step !== undefined ? (index + step + STAGES.length) % STAGES.length : event.key === "Home" ? 0 : event.key === "End" ? STAGES.length - 1 : -1;
    if (target < 0) return;
    event.preventDefault();
    document.getElementById(`journey-tab-${STAGES[target].key}`)?.focus();
  };
  return (
    <Box role="tablist" aria-label="Journey stages" aria-orientation={wide ? "vertical" : "horizontal"} sx={{ display: "flex", flexDirection: { xs: "row", md: "column" }, gap: { xs: 1, md: 0.5 }, overflowX: { xs: "auto", md: "visible" }, pb: { xs: 1, md: 0 } }}>
      {STAGES.map((stage, index) => {
        const selected = stage.key === active;
        const count = counts[stage.key] ?? 0;
        return (
          <ButtonBase
            key={stage.key}
            role="tab"
            id={`journey-tab-${stage.key}`}
            aria-selected={selected}
            aria-controls={STAGE_PANEL_ID}
            // Only the chosen stage is a Tab stop: Tab enters the list there and then leaves it, and the arrows move between the stages.
            tabIndex={selected ? 0 : -1}
            onKeyDown={(event: React.KeyboardEvent) => moveFocus(event, index)}
            onClick={() => onChange(stage.key)}
            sx={{ display: "flex", alignItems: "center", gap: 1.5, flexShrink: 0, width: { xs: "auto", md: "100%" }, minWidth: { xs: 190, md: 0 }, textAlign: "left", justifyContent: "flex-start", p: 1.25, borderRadius: "18px", border: "1px solid", borderColor: selected ? "var(--fd-line)" : "transparent", color: "var(--fd-ink)", bgcolor: selected ? "var(--fd-panel)" : "transparent", boxShadow: selected ? "var(--fd-shadow)" : "none", "&:hover": { bgcolor: "var(--fd-panel-hover)" }, "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main" } }}
          >
            <Box aria-hidden sx={{ width: 48, height: 48, flexShrink: 0, borderRadius: "50%", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 15, border: "2px", borderStyle: count > 0 || selected ? "solid" : "dashed", borderColor: selected ? "text.primary" : count > 0 ? WARM_INK : "divider", color: count > 0 ? WARM_INK : "text.secondary" }}>{stage.number}</Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600, fontSize: 15, lineHeight: 1.25, overflowWrap: "anywhere" }}>{stage.title}</Typography>
              <Typography variant="body2" sx={{ display: { xs: "none", md: "block" }, color: "var(--fd-muted)" }}>{stage.subtitle}</Typography>
            </Box>
            <Box aria-label={`${count} ${count === 1 ? "section" : "sections"}`} sx={{ minWidth: 28, height: 28, px: 0.75, borderRadius: "14px", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, bgcolor: count > 0 ? "var(--fd-accent-tint)" : "action.hover", color: count > 0 ? WARM_INK : "text.secondary" }}>{count}</Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
}
