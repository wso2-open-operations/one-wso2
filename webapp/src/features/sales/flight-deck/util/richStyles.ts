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

/** The fonts of the full text editor, with the font each one is drawn in. */
export const RICH_FONTS: readonly { value: string; label: string; stack: string }[] = [
  { value: "roboto", label: "Roboto", stack: "Roboto, 'Helvetica Neue', Arial, sans-serif" },
  { value: "open-sans", label: "Open Sans", stack: "'Open Sans', 'Segoe UI', Arial, sans-serif" },
  { value: "lato", label: "Lato", stack: "Lato, 'Helvetica Neue', Arial, sans-serif" },
  { value: "serif", label: "Serif", stack: "Georgia, 'Times New Roman', serif" },
  { value: "monospace", label: "Monospace", stack: "'Courier New', Courier, monospace" },
  { value: "cursive", label: "Cursive", stack: "'Brush Script MT', 'Segoe Script', cursive" },
];

/** The text sizes of the full text editor. */
export const RICH_SIZES: readonly string[] = ["14px", "16px", "18px", "20px"];

/** How far one step of indent moves a block, in the editor's own unit. */
const INDENT_EM = 3;

/**
 * What the editor's font, size, alignment and indent classes look like, in the editor and wherever the text is shown. The editor
 * writes them as classes, and the page cleans the text down to just these.
 */
export const richClassesSx = {
  ...Object.fromEntries(RICH_FONTS.map((f) => [`& .ql-font-${f.value}`, { fontFamily: f.stack }])),
  ...Object.fromEntries(RICH_SIZES.map((s) => [`& .ql-size-${s}`, { fontSize: s }])),
  // The editor's own named sizes, which pasted text can carry and the editor draws at these sizes.
  "& .ql-size-small": { fontSize: "0.75em" },
  "& .ql-size-large": { fontSize: "1.5em" },
  "& .ql-size-huge": { fontSize: "2.5em" },
  "& .ql-align-center": { textAlign: "center" },
  "& .ql-align-right": { textAlign: "right" },
  "& .ql-align-justify": { textAlign: "justify" },
  ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`& .ql-indent-${i + 1}`, { paddingLeft: `${(i + 1) * INDENT_EM}em` }])),
};

/** The rest of how rich text looks when it is shown: headings, lists, quotes, strikethrough, and no gaps that break a title. */
export const richTextSx = {
  overflowWrap: "anywhere",
  "& p": { m: 0, mb: "0.5em", "&:last-child": { mb: 0 } },
  "& h1, & h2, & h3": { m: 0, mb: "0.4em", fontWeight: 700, lineHeight: 1.25, "&:last-child": { mb: 0 } },
  "& h1": { fontSize: "1.6em" },
  "& h2": { fontSize: "1.35em" },
  "& h3": { fontSize: "1.15em" },
  "& ul, & ol": { m: 0, mb: "0.5em", pl: 3 },
  "& blockquote": { m: 0, mb: "0.5em", pl: 1.5, borderLeft: "3px solid", borderColor: "divider", opacity: 0.9 },
  "& s": { textDecoration: "line-through" },
  "& a": { color: "inherit", textDecoration: "underline" },
  ...richClassesSx,
};
