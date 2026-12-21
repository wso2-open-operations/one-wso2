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

/** The colour the picker opens on when there is no swatch yet. */
const FIRST_COLOUR = "#000000";

const SWATCH_SIZE = "40px";

const swatchSx = {
  width: SWATCH_SIZE,
  height: SWATCH_SIZE,
  p: 0.5,
  border: 1,
  borderColor: "divider",
  borderRadius: 1,
  bgcolor: "transparent",
  cursor: "pointer",
} as const;

/** With no swatch, the input is hidden over the "Add swatch" button, so the picker opens beside it. */
const hiddenSx = {
  position: "absolute",
  left: 0,
  top: 0,
  width: SWATCH_SIZE,
  height: SWATCH_SIZE,
  p: 0,
  border: 0,
  opacity: 0,
  pointerEvents: "none",
} as const;

interface SwatchFieldProps {
  /** The swatch, like #1A2B3C, or empty for none. */
  readonly value: string;
  /** The option value the swatch is for, to name the controls. */
  readonly valueName: string;
  readonly onChange: (hex: string) => void;
}

/**
 * An option value's swatch, picked with the browser's colour picker. A colour input always holds a colour, so with no
 * swatch yet the input is hidden and an "Add swatch" button opens its picker. The swatch is set only when a colour is
 * picked, so a dismissed picker adds nothing. The picker opens on black and reports no change for it, so a new swatch
 * that should be black needs another colour picked first.
 *
 * The input stays mounted, in the same place, with or without a swatch, so the open picker isn't lost when the first
 * pick adds the swatch.
 *
 * Adding or removing a swatch swaps the focused button for another control, so focus moves to the control that takes
 * its place: the swatch after the first pick (it owns the open picker, so focusing it leaves the picker open), and the
 * "Add swatch" button after a removal.
 */
export default function SwatchField({ value, valueName, onChange }: SwatchFieldProps): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  // Set when this field's own control is about to be replaced, so focus can follow to its replacement.
  const refocus = useRef(false);

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    (value ? input.current : addButton.current)?.focus();
  }, [value]);

  const openPicker = (): void => {
    const el = input.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      // A browser without showPicker, or one that refuses it here.
      el.click();
    }
  };

  return (
    <Box sx={{ position: "relative", display: "flex", alignItems: "center", gap: 0.5 }}>
      <Box
        component="input"
        type="color"
        ref={input}
        // A colour input holds lower case. Swatches are kept in upper case, like #1A2B3C.
        value={(value || FIRST_COLOUR).toLowerCase()}
        onChange={(e) => {
          refocus.current = !value;
          onChange(e.target.value.toUpperCase());
        }}
        aria-label={`Swatch for ${valueName}`}
        {...(value ? {} : { tabIndex: -1, "aria-hidden": true })}
        sx={value ? swatchSx : hiddenSx}
      />
      {value ? (
        <>
          <Typography variant="body2" sx={{ fontFamily: "monospace", minWidth: 64 }}>
            {value.toUpperCase()}
          </Typography>
          <IconButton
            aria-label={`Remove the swatch for ${valueName}`}
            onClick={() => {
              refocus.current = true;
              onChange("");
            }}
          >
            <XIcon size={16} />
          </IconButton>
        </>
      ) : (
        <Button
          ref={addButton}
          size="small"
          variant="outlined"
          startIcon={<PaletteIcon size={14} />}
          aria-label={`Add a swatch for ${valueName}`}
          onClick={openPicker}
        >
          Add swatch
        </Button>
      )}
    </Box>
  );
}
