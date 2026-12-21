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

import { useState } from "react";
import { Box, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@wso2/oxygen-ui";
import { FlightScene, PICKABLE_SCENES, SCENE_NAME, SCENES } from "../flight/art";
import { sceneOfValue, sceneValue } from "../util/contentPicture";

type PictureMode = "auto" | "scene" | "link";

const modeOf = (value: string): PictureMode => (value.trim() === "" ? "auto" : sceneOfValue(value) ? "scene" : "link");

export default function PicturePicker({ value, error, onChange, label = "Thumbnail", autoText = "Shows the material itself when it can be shown (Slides, Sheets, Docs, Drive files, YouTube). Anything else gets a picture from the image library." }: { value: string; error?: string; onChange: (value: string) => void; label?: string; autoText?: string }) {
  const [mode, setMode] = useState<PictureMode>(() => modeOf(value));
  const chosen = sceneOfValue(value);
  const choose = (next: PictureMode | null) => {
    if (!next || next === mode) return;
    setMode(next);
    onChange(next === "scene" ? sceneValue(SCENES[0]) : "");
  };
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.75 }}>{label}</Typography>
      <ToggleButtonGroup exclusive size="small" value={mode} onChange={(_, next: PictureMode | null) => choose(next)} aria-label={label === "Thumbnail" ? "Where the picture comes from" : `Where the picture comes from: ${label}`}>
        <ToggleButton value="auto">Default</ToggleButton>
        <ToggleButton value="scene">Image library</ToggleButton>
        <ToggleButton value="link">Picture address</ToggleButton>
      </ToggleButtonGroup>
      {mode === "auto" && <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.75 }}>{autoText}</Typography>}
      {mode === "scene" && (
        <Box role="radiogroup" aria-label="Image library" sx={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 1, mt: 1 }}>
          {PICKABLE_SCENES.map((name) => (
            <Box
              key={name}
              component="button"
              type="button"
              role="radio"
              aria-checked={chosen === name}
              aria-label={SCENE_NAME[name]}
              onClick={() => onChange(sceneValue(name))}
              sx={{ position: "relative", height: 56, p: 0, overflow: "hidden", cursor: "pointer", bgcolor: "transparent", borderRadius: "14px", border: "3px solid", borderColor: chosen === name ? "primary.main" : "divider", "&:hover": { borderColor: chosen === name ? "primary.main" : "text.secondary" } }}
            >
              <FlightScene scene={name} />
            </Box>
          ))}
        </Box>
      )}
      {mode === "link" && <TextField size="small" fullWidth label="Picture address" value={value} onChange={(e) => onChange(e.target.value)} error={Boolean(error)} helperText={error ?? "Leave empty to use the default."} placeholder="https://" sx={{ mt: 1 }} />}
    </Box>
  );
}
