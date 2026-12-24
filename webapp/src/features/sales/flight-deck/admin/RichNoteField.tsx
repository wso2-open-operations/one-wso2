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
import ReactQuill, { Quill } from "react-quill-new";
import "react-quill-new/dist/quill.snow.css";
import { Box, FormHelperText, FormLabel, useTheme } from "@wso2/oxygen-ui";
import { isBlankNote, isBlankRich, sanitizeNoteHtml, sanitizeRichHtml } from "../util/richText";
import { RICH_FONTS, RICH_SIZES, richClassesSx } from "../util/richStyles";

// The full editor offers a set of fonts and sizes; the editor writes each as a class the page then draws. Quill is shared by
// every editor in the app, so the values are added to what its fonts and sizes already allow, never put in their place.
function allowAlso(format: string, values: readonly string[]) {
  const attributor = Quill.import(format) as unknown as { whitelist?: string[] | null };
  if (Array.isArray(attributor.whitelist)) attributor.whitelist = Array.from(new Set([...attributor.whitelist, ...values]));
}
allowAlso("formats/size", RICH_SIZES);
allowAlso("formats/font", RICH_FONTS.map((f) => f.value));

// Only what the page shows when read (util/richText): headings, fonts, sizes and alignment are left out, as the page would drop them.
const FORMATS = ["bold", "italic", "underline", "color", "background", "script", "list", "blockquote", "link"];
// A section's title and description: everything the editor offers, and the page shows all of it.
const FULL_FORMATS = ["header", "font", "size", "bold", "italic", "underline", "strike", "color", "background", "align", "script", "list", "indent", "blockquote", "link"];
const FULL_TOOLBAR = [
  [{ header: [1, 2, 3, false] }],
  [{ font: RICH_FONTS.map((f) => f.value) }],
  [{ size: [...RICH_SIZES] }],
  ["bold", "italic", "underline", "strike"],
  [{ color: [] }, { background: [] }],
  [{ align: [] }],
  [{ script: "sub" }, { script: "super" }],
  [{ list: "ordered" }, { list: "bullet" }],
  [{ indent: "-1" }, { indent: "+1" }],
  ["blockquote", "link", "clean"],
];
const FULL_LABELS: [string, string][] = [
  [".ql-strike", "Strikethrough"],
  [".ql-indent[value='-1']", "Decrease indent"],
  [".ql-indent[value='+1']", "Increase indent"],
  [".ql-picker.ql-header > .ql-picker-label", "Heading"],
  [".ql-picker.ql-font > .ql-picker-label", "Font"],
  [".ql-picker.ql-size > .ql-picker-label", "Text size"],
  [".ql-picker.ql-align > .ql-picker-label", "Alignment"],
];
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
export default function RichNoteField({ label, value, onChange, helperText, minHeight = 120, variant = "note", placeholder = "Add a note (select text to format it)" }: { label: string; value: string; onChange: (html: string) => void; helperText?: string; minHeight?: number; /** "full" is a section's title and description: every option the editor has. */ variant?: "note" | "full"; placeholder?: string }): JSX.Element {
  const full = variant === "full";
  const theme = useTheme();
  const palette = (theme.vars ?? theme).palette;
  const border = `1px solid color-mix(in srgb, ${palette.text.primary} 30%, transparent)`;
  const quillRef = useRef<ReactQuill>(null);
  const [initial] = useState(() => (full ? sanitizeRichHtml(value) : sanitizeNoteHtml(value)));

  // Quill's toolbar buttons have no names: give each a tooltip and an accessible name. So has the text box itself.
  useEffect(() => {
    const root = quillRef.current?.getEditor().root;
    root?.setAttribute("role", "textbox");
    root?.setAttribute("aria-multiline", "true");
    root?.setAttribute("aria-label", label);
    const container = (quillRef.current?.getEditor().getModule("toolbar") as { container?: HTMLElement } | undefined)?.container;
    if (!container) return;
    for (const [selector, name] of full ? [...LABELS, ...FULL_LABELS] : LABELS) {
      container.querySelectorAll(selector).forEach((el) => {
        el.setAttribute("title", name);
        el.setAttribute("aria-label", name);
      });
    }
  }, [full, label]);

  const modules = useMemo(
    () => ({
      toolbar: full ? FULL_TOOLBAR : [["bold", "italic", "underline"], [{ color: [] }, { background: [] }], [{ script: "sub" }, { script: "super" }], [{ list: "ordered" }, { list: "bullet" }], ["blockquote", "link", "clean"]],
      clipboard: { matchVisual: false },
    }),
    [full],
  );

  return (
    <Box>
      <FormLabel sx={{ display: "block", mb: 0.75, fontSize: 14, fontWeight: 600, color: "text.primary", "&.Mui-focused": { color: "text.primary" } }}>{label}</FormLabel>
      <Box
        role="group"
        aria-label={label}
        sx={{
          "& .quill": { border, borderRadius: "12px", display: "flex", flexDirection: "column" },
          "& .ql-container.ql-snow, & .ql-toolbar.ql-snow": { border: "none" },
          "& .ql-toolbar.ql-snow": { borderBottom: border },
          "& .ql-container": { fontSize: "inherit", fontFamily: "inherit" },
          "& .ql-editor": { minHeight, padding: "10px 14px", overflowWrap: "break-word", color: `${palette.text.primary} !important`, lineHeight: 1.6 },
          "& .ql-snow .ql-stroke": { stroke: palette.text.secondary },
          "& .ql-snow .ql-fill": { fill: palette.text.secondary },
          "& .ql-snow .ql-picker": { color: palette.text.secondary },
          "& .ql-snow .ql-tooltip": { zIndex: 2 },
          ...(full && {
            // The editor names a font or size from its list only for the ones it knows; the others are named here.
            "& .ql-snow .ql-picker.ql-font .ql-picker-label::before, & .ql-snow .ql-picker.ql-font .ql-picker-item::before": { content: '"Default font"' },
            ...Object.fromEntries(RICH_FONTS.map((f) => [`& .ql-snow .ql-picker.ql-font .ql-picker-label[data-value="${f.value}"]::before, & .ql-snow .ql-picker.ql-font .ql-picker-item[data-value="${f.value}"]::before`, { content: `"${f.label}"`, fontFamily: f.stack }])),
            "& .ql-snow .ql-picker.ql-size .ql-picker-label::before, & .ql-snow .ql-picker.ql-size .ql-picker-item::before": { content: '"Normal size"' },
            ...Object.fromEntries(RICH_SIZES.map((s) => [`& .ql-snow .ql-picker.ql-size .ql-picker-label[data-value="${s}"]::before, & .ql-snow .ql-picker.ql-size .ql-picker-item[data-value="${s}"]::before`, { content: `"${s}"` }])),
            "& .ql-editor": { minHeight, padding: "10px 14px", overflowWrap: "break-word", color: `${palette.text.primary} !important`, lineHeight: 1.6, ...richClassesSx },
          }),
        }}
      >
        <ReactQuill
          ref={quillRef}
          theme="snow"
          defaultValue={initial}
          modules={modules}
          formats={full ? FULL_FORMATS : FORMATS}
          placeholder={placeholder}
          onChange={(html, _delta, source) => {
            if (source !== "user") return;
            onChange((full ? isBlankRich(html) : isBlankNote(html)) ? "" : html);
          }}
        />
      </Box>
      {helperText ? <FormHelperText sx={{ mx: 1.75 }}>{helperText}</FormHelperText> : null}
    </Box>
  );
}
