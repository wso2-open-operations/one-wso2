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

import { useEffect, useMemo, useRef, useState, type JSX } from "react";
import ReactQuill from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { Box, FormHelperText, FormLabel, useTheme } from "@wso2/oxygen-ui";
import { isBlankNote, sanitizeNoteHtml } from "../util/richText";

// Only what the page shows when read (util/richText): headings, fonts, sizes and alignment are left out, as the page would drop them.
const FORMATS = ["bold", "italic", "underline", "color", "background", "script", "list", "blockquote", "link"];
const LABELS: [string, string][] = [
  [".ql-bold", "Bold"],
  [".ql-italic", "Italic"],
  [".ql-underline", "Underline"],
  [".ql-color", "Text colour"],
  [".ql-background", "Background colour"],
  [".ql-script[value=sub]", "Subscript"],
  [".ql-script[value=super]", "Superscript"],
  [".ql-list[value=ordered]", "Numbered list"],
  [".ql-list[value=bullet]", "Bulleted list"],
  [".ql-blockquote", "Quote"],
  [".ql-link", "Link"],
  [".ql-clean", "Clear formatting"],
];

/** Reports only what the admin changes, never the editor's own tidying of what it was given. */
export default function RichNoteField({ label, value, onChange, helperText, minHeight = 120 }: { label: string; value: string; onChange: (html: string) => void; helperText?: string; minHeight?: number }): JSX.Element {
  const theme = useTheme();
  const palette = (theme.vars ?? theme).palette;
  const border = `1px solid color-mix(in srgb, ${palette.text.primary} 30%, transparent)`;
  const quillRef = useRef<ReactQuill>(null);
  const [initial] = useState(() => sanitizeNoteHtml(value));

  // Quill's toolbar buttons have no names: give each a tooltip and an accessible name.
  useEffect(() => {
    const container = (quillRef.current?.getEditor().getModule("toolbar") as { container?: HTMLElement } | undefined)?.container;
    if (!container) return;
    for (const [selector, name] of LABELS) {
      container.querySelectorAll(selector).forEach((el) => {
        el.setAttribute("title", name);
        el.setAttribute("aria-label", name);
      });
    }
  }, []);

  const modules = useMemo(
    () => ({
      toolbar: [["bold", "italic", "underline"], [{ color: [] }, { background: [] }], [{ script: "sub" }, { script: "super" }], [{ list: "ordered" }, { list: "bullet" }], ["blockquote", "link", "clean"]],
      clipboard: { matchVisual: false },
    }),
    [],
  );

  return (
    <Box>
      <FormLabel sx={{ display: "block", mb: 0.75, fontSize: 14, fontWeight: 600, color: "text.primary", "&.Mui-focused": { color: "text.primary" } }}>{label}</FormLabel>
      <Box
        role="group"
        aria-label={label}
        sx={{
          "& .quill": { border, borderRadius: 1, display: "flex", flexDirection: "column" },
          "& .ql-container.ql-snow, & .ql-toolbar.ql-snow": { border: "none" },
          "& .ql-toolbar.ql-snow": { borderBottom: border },
          "& .ql-container": { fontSize: "inherit", fontFamily: "inherit" },
          "& .ql-editor": { minHeight, padding: "10px 14px", overflowWrap: "break-word", color: `${palette.text.primary} !important`, lineHeight: 1.6 },
          "& .ql-snow .ql-stroke": { stroke: palette.text.secondary },
          "& .ql-snow .ql-fill": { fill: palette.text.secondary },
          "& .ql-snow .ql-picker": { color: palette.text.secondary },
          "& .ql-snow .ql-tooltip": { zIndex: 2 },
        }}
      >
        <ReactQuill
          ref={quillRef}
          theme="snow"
          defaultValue={initial}
          modules={modules}
          formats={FORMATS}
          placeholder="Add a note (select text to format it)"
          onChange={(html, _delta, source) => {
            if (source !== "user") return;
            onChange(isBlankNote(html) ? "" : html);
          }}
        />
      </Box>
      {helperText ? <FormHelperText sx={{ mx: 1.75 }}>{helperText}</FormHelperText> : null}
    </Box>
  );
}
