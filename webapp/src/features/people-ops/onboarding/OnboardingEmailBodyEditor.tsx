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

// The onboarding email's body, edited where it stands: the template's HTML in
// a frame HR types into, so its layout, colours, images and tables stay as
// designed and only the words HR changes are different.
//
// The frame is sandboxed without allow-scripts, so nothing in the template can
// run. allow-same-origin is there only so this app can switch on editing and
// read the edited HTML back. Pasting puts in plain text and dropping is
// refused, so no outside HTML gets in that way. Writing checkers such as
// Grammarly are asked to stay out, and their markup is never saved.

import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { Box } from "@wso2/oxygen-ui";
import { fillRequiredDocuments, serializeDocument } from "./onboardingEmail";

export interface BodyEditorHandle {
  /**
   * Inserts HTML at the caret and reports the edited email. Returns false, and
   * inserts nothing, when the email can't be changed or has no caret in it.
   */
  insertHtml(html: string): boolean;
  /**
   * Rewrites the bullets of the email's required documents list and reports the
   * edited email. Returns false, changing nothing, when the email can't be
   * changed or has no such list.
   */
  setRequiredDocuments(names: string[]): boolean;
}

export default function OnboardingEmailBodyEditor({
  html,
  editable,
  onChange,
  handle,
}: {
  /** The email as last loaded or saved. A new value reloads the frame. */
  html: string;
  /** False while the email can't be changed, e.g. while it is being saved. */
  editable: boolean;
  /** The edited email, whole; `html` itself once every change is undone. */
  onChange: (html: string) => void;
  /** Lets the page insert at the caret, e.g. from an Insert menu. */
  handle?: Ref<BodyEditorHandle>;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  // The document's listeners outlive renders: they read the latest props here.
  const latest = useRef<Latest>({ editable, onChange });
  useEffect(() => {
    latest.current.editable = editable;
    latest.current.onChange = onChange;
  });
  useImperativeHandle(handle, () => ({
    insertHtml(inserted: string) {
      const doc = frame.current?.contentDocument;
      if (!doc?.body || !latest.current.editable) return false;
      const selection = doc.getSelection();
      const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
      if (!selection || !range || !doc.body.contains(range.commonAncestorContainer)) return false;
      // Built with the DOM, not execCommand("insertHTML"): the browser's editing
      // engine rebuilds what it is given and drops a chip's data-placeholder.
      const holder = doc.createElement("template");
      holder.innerHTML = inserted;
      const last = holder.content.lastChild;
      if (!last) return false;
      // A chip is selected whole when clicked: replace it, never nest in it.
      const at = range.startContainer;
      const chip = (at.nodeType === Node.ELEMENT_NODE ? (at as Element) : at.parentElement)?.closest("[data-placeholder]");
      if (chip) range.selectNode(chip);
      range.deleteContents();
      range.insertNode(holder.content);
      range.setStartAfter(last);
      range.collapse(true);
      selection.removeAllRanges();
      selection.addRange(range);
      latest.current.report?.();
      return true;
    },
    setRequiredDocuments(names: string[]) {
      const doc = frame.current?.contentDocument;
      if (!doc?.body || !latest.current.editable || !fillRequiredDocuments(doc, names)) return false;
      latest.current.report?.();
      return true;
    },
  }));
  useEffect(() => {
    setDesignMode(frame.current, editable);
  }, [editable]);

  return (
    <Box
      component="iframe"
      ref={frame}
      title="Onboarding email"
      srcDoc={html}
      sandbox="allow-same-origin"
      onLoad={() => startEditing(frame.current, latest.current)}
      sx={{ width: "100%", height: 520, border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "#fff" }}
    />
  );
}

function setDesignMode(element: HTMLIFrameElement | null, on: boolean) {
  const doc = element?.contentDocument;
  if (doc) doc.designMode = on ? "on" : "off";
}

const CHECKERS_STAY_OUT = ["data-gramm", "data-gramm_editor", "data-enable-grammarly"];

interface Latest {
  editable: boolean;
  onChange: (html: string) => void;
  /** Reports the edited email; set once the frame's document has loaded. */
  report?: () => void;
}

// Switches on editing in the frame's newly loaded document and listens to it.
// The listeners read `latest`, which the editor keeps up to date.
function startEditing(element: HTMLIFrameElement | null, latest: Latest) {
  const doc = element?.contentDocument;
  if (!element || !doc) return;
  const loaded = element.srcdoc;
  // Grammarly's own opt-out. What it and other checkers still add is left out
  // when the HTML is read back (serializeDocument).
  for (const name of CHECKERS_STAY_OUT) doc.body?.setAttribute(name, "false");
  // The browser writes HTML a little differently from the template; compare
  // against its own first reading, so an undone edit reports no change.
  const pristine = serializeDocument(doc);
  doc.designMode = latest.editable ? "on" : "off";
  latest.report = () => {
    if (!latest.editable) return;
    const now = serializeDocument(doc);
    latest.onChange(now === pristine ? loaded : now);
  };
  doc.addEventListener("input", () => latest.report?.());
  doc.addEventListener("paste", (event) => {
    event.preventDefault();
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (latest.editable && text) doc.execCommand("insertText", false, text);
  });
  doc.addEventListener("drop", (event) => event.preventDefault());
}
