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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import { useEffect, useRef, useState } from "react";
import { IconButton, InputAdornment, TextField } from "@wso2/oxygen-ui";
import { SearchIcon, XIcon } from "@wso2/oxygen-ui-icons-react";

// How long the text must stay unchanged before it is searched. Each search is
// a backend query, so this sends one query per pause, not one per key.
export const UMT_UPDATES_SEARCH_DELAY_MS = 1000;

// Elements that keep the keys typed in them: other text fields, and open
// drawers, dialogs and menus (MUI keeps focus inside an open one).
const KEEPS_OWN_KEYS = [
  "input", "textarea", "select", "[contenteditable]:not([contenteditable='false'])",
  ".MuiModal-root", "[role='dialog']", "[role='menu']", "[role='listbox']",
].join(", ");

function keepsOwnKeys(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(KEEPS_OWN_KEYS) !== null;
}

// True when no element has focus, so the key goes to the page itself.
function isPage(target: EventTarget | null): boolean {
  return target === document.body || target === document.documentElement;
}

// The search box of the Updates list. `value` is the searched text. The box
// sends its text with onSearch after a pause in typing, at once on Enter, and
// as empty text when it is cleared.
//
// While the box is on screen, a key press anywhere on the page that types,
// deletes or pastes text moves focus to the box, unless the key goes to an
// element that keeps its own keys. The browser then applies the key to the box.
//
// The box reads `value` only when it mounts. To make it show other text, such
// as when the list starts clean, remount it with a new `key`. That also drops
// text that was typed but not yet searched.
export default function UmtUpdatesSearchField({
  value,
  onSearch,
}: {
  value: string;
  onSearch: (text: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (draft === value) return;
    const id = setTimeout(() => onSearch(draft), UMT_UPDATES_SEARCH_DELAY_MS);
    return () => clearTimeout(id);
  }, [draft, value, onSearch]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const input = inputRef.current;
      if (!input || event.defaultPrevented || event.altKey || keepsOwnKeys(event.target)) return;
      const shortcut = event.ctrlKey || event.metaKey;
      const paste = shortcut && event.key.toLowerCase() === "v";
      // Printable characters are one long; named keys such as Tab are longer.
      const typing = !shortcut && event.key.length === 1;
      const deleting = !shortcut && (event.key === "Backspace" || event.key === "Delete");
      if (!paste && !typing && !deleting) return;
      // Space keeps its own action on the element that has focus, such as
      // pressing a button or scrolling from a link. With nothing focused, it
      // scrolls the page until there is text to add it to.
      if (event.key === " " && (!input.value || !isPage(event.target))) return;
      input.focus();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const clear = () => {
    setDraft("");
    onSearch("");
  };

  return (
    <TextField
      size="small"
      placeholder="Search by update ID, product, Jira ID, case ID or internal Git issue URL"
      inputRef={inputRef}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && draft !== value) onSearch(draft);
      }}
      sx={{ flex: "1 1 320px" }}
      slotProps={{
        htmlInput: { "aria-label": "Search updates" },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon size={16} />
            </InputAdornment>
          ),
          endAdornment: draft ? (
            <InputAdornment position="end">
              <IconButton aria-label="Clear search" edge="end" onClick={clear} size="small">
                <XIcon size={16} />
              </IconButton>
            </InputAdornment>
          ) : undefined,
        },
      }}
    />
  );
}
