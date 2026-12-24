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

import { Box, MenuItem, TextField, Typography } from "@wso2/oxygen-ui";
import { useEffect, useRef, useState, type JSX } from "react";
import PerspectiveHeader from "@components/perspective-header/PerspectiveHeader";
import {
  landingOptions,
  landingPreference,
  setLandingPreference,
} from "@config/landingConfig";
import { availableSettingsSections, columnOf, type SettingsSection } from "../settingsSections";

const alwaysVisible = (): boolean => true;

/**
 * One section under its heading, or nothing when its `useVisible` says no. Scrolls itself into view when the address
 * names it (`/settings#amplify-admin`), once it shows: an app section can appear only after its grants load. The
 * scroll waits a frame, because AppLayout's effect, which runs after this child's, puts a new page back at the top.
 */
function SettingsSectionBlock({ section }: { section: SettingsSection }): JSX.Element | null {
  const useVisible = section.useVisible ?? alwaysVisible;
  const visible = useVisible();
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!visible || window.location.hash !== `#${section.id}`) return;
    const frame = requestAnimationFrame(() => ref.current?.scrollIntoView?.({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [visible, section.id]);
  if (!visible) return null;
  return (
    <Box ref={ref} component="section" id={section.id} aria-labelledby={`${section.id}-title`} sx={{ minWidth: 0 }}>
      <Typography id={`${section.id}-title`} component="h2" variant="h6" sx={{ mb: 1.5 }}>
        {section.title}
      </Typography>
      {section.render()}
    </Box>
  );
}

/** Where everyone opens until they choose otherwise. */
const DEFAULT_KEY = "me";

export default function SettingsPage(): JSX.Element {
  const options = landingOptions();
  // No "follow the deployment" state to represent any more, so the select shows
  // the perspective that will actually be opened — Me until they pick another.
  const [choice, setChoice] = useState<string>(() => landingPreference() ?? DEFAULT_KEY);

  const sections = availableSettingsSections();
  const personal = sections.filter((s) => columnOf(s) === "personal");
  const app = sections.filter((s) => columnOf(s) === "app");

  const handleChange = (next: string) => {
    setChoice(next);
    setLandingPreference(next);
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <PerspectiveHeader
        title="Settings"
        subtitle="Your preferences, and the settings of the apps you manage."
      />

      {/* Two columns on wide screens: your own settings on the left, the apps' settings (shown by role) on the
          right, where the page was empty. One column on narrow screens, apps' settings last. */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 560px) minmax(0, 1fr)" },
          columnGap: 4,
          rowGap: 3,
          alignItems: "start",
        }}
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
          <Box sx={{ maxWidth: 420 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Open on"
              value={choice}
              onChange={(e) => handleChange(e.target.value)}
              helperText="Saved on this browser."
            >
              {options.map((o) => (
                <MenuItem key={o.key} value={o.key}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Takes effect the next time you open One App without a specific page in
              the address bar.
            </Typography>
          </Box>

          {personal.map((s) => (
            <SettingsSectionBlock key={s.id} section={s} />
          ))}
        </Box>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
          {app.map((s) => (
            <SettingsSectionBlock key={s.id} section={s} />
          ))}
        </Box>
      </Box>
    </Box>
  );
}
