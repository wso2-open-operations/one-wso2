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

import { useEffect, useRef, type JSX } from "react";
import { Box, Button, IconButton, Typography } from "@wso2/oxygen-ui";
import { PaletteIcon, XIcon } from "@wso2/oxygen-ui-icons-react";

/** The colour a new swatch starts as. */
const FIRST_COLOUR = "#000000";

interface SwatchFieldProps {
  /** The swatch, like #1A2B3C, or empty for none. */
  readonly value: string;
  /** The option value the swatch is for, to name the controls. */
  readonly valueName: string;
  readonly onChange: (hex: string) => void;
}

/**
 * An option value's swatch, picked with the browser's colour picker. A colour input always holds a colour, so with no
 * swatch yet a button adds one first, then opens the picker. The swatch already holds the start colour by then, so
 * choosing that same colour keeps it: the picker reports no change for it.
 */
export default function SwatchField({ value, valueName, onChange }: SwatchFieldProps): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const openPicker = useRef(false);

  useEffect(() => {
    if (!value || !openPicker.current || !input.current) return;
    openPicker.current = false;
    input.current.focus();
    try {
      input.current.showPicker();
    } catch {
      // A browser without showPicker, or one that refuses it here. The focused swatch opens the picker when clicked.
    }
  }, [value]);

  if (!value) {
    return (
      <Button
        size="small"
        variant="outlined"
        startIcon={<PaletteIcon size={14} />}
        aria-label={`Add a swatch for ${valueName}`}
        onClick={() => {
          openPicker.current = true;
          onChange(FIRST_COLOUR);
        }}
      >
        Add swatch
      </Button>
    );
  }
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
      <Box
        component="input"
        type="color"
        ref={input}
        // A colour input holds lower case. Swatches are kept in upper case, like #1A2B3C.
        value={value.toLowerCase()}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        aria-label={`Swatch for ${valueName}`}
        sx={{ width: 40, height: 40, p: 0.5, border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "transparent", cursor: "pointer" }}
      />
      <Typography variant="body2" sx={{ fontFamily: "monospace", minWidth: 64 }}>
        {value.toUpperCase()}
      </Typography>
      <IconButton aria-label={`Remove the swatch for ${valueName}`} onClick={() => onChange("")}>
        <XIcon size={16} />
      </IconButton>
    </Box>
  );
}
