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

import { describe, expect, it } from "vitest";
import {
  activeMentionQuery,
  applyVisibleEdit,
  insertMention,
  mentionRanges,
  mentionToken,
  mentionsIn,
  untagAt,
  untaggedText,
  visibleText,
} from "./mentions";

const JANE = mentionToken({ label: "Jane Perera", ref: "person:e1" });
const RAW = `Thanks ${JANE} for this!`;

describe("tag tokens", () => {
  it("shows names and keeps the tokens", () => {
    expect(visibleText(RAW)).toBe("Thanks Jane Perera for this!");
    expect(mentionsIn(RAW)).toEqual([{ label: "Jane Perera", ref: "person:e1" }]);
    expect(mentionRanges(RAW)).toEqual([{ label: "Jane Perera", ref: "person:e1", start: 7, end: 18 }]);
    expect(untaggedText(RAW)).toBe("Thanks   for this!");
  });

  it("treats typed LinkedIn mentions and bare @names as plain text", () => {
    expect(mentionsIn("@[Boss](urn:li:person:x) @Jane")).toEqual([]);
  });

  it("drops brackets from a label", () => {
    expect(mentionToken({ label: "A [B]", ref: "org" })).toBe("@[A B](amplify:org)");
  });
});

describe("editing what the employee sees", () => {
  it("removes the whole tag on Backspace at its end", () => {
    const visible = visibleText(RAW);
    const edited = visible.slice(0, 17) + visible.slice(18); // one letter of "Perera" gone
    const next = applyVisibleEdit(RAW, edited);
    expect(next.raw).toBe("Thanks  for this!");
    expect(next.caret).toBe(7);
  });

  it("turns a tag into plain text when typing inside it", () => {
    const visible = visibleText(RAW);
    const next = applyVisibleEdit(RAW, visible.slice(0, 11) + "X" + visible.slice(11));
    expect(mentionsIn(next.raw)).toEqual([]);
    expect(next.raw).toBe("Thanks JaneX Perera for this!");
  });

  it("keeps tags when typing elsewhere", () => {
    const next = applyVisibleEdit(RAW, "Big thanks Jane Perera for this!");
    expect(next.raw).toBe(`Big thanks ${JANE} for this!`);
    expect(next.caret).toBe(5);
  });

  it("anchors the edit on the caret when the typed letter repeats its neighbour", () => {
    // Typed "c" before "cat" (caret 5) and after it (caret 6): same text, different caret.
    expect(applyVisibleEdit("the cat", "the ccat", 5)).toEqual({ raw: "the ccat", caret: 5 });
    expect(applyVisibleEdit("the cat", "the ccat", 6)).toEqual({ raw: "the ccat", caret: 6 });
    // Typing "cute " before "cat" one key at a time keeps the word whole.
    let raw = "the cat";
    let caret = 4;
    for (const ch of "cute ") {
      const vis = visibleText(raw);
      const next = applyVisibleEdit(raw, vis.slice(0, caret) + ch + vis.slice(caret), caret + 1);
      raw = next.raw;
      caret = next.caret;
    }
    expect(raw).toBe("the cute cat");
    expect(caret).toBe(9);
  });

  it("keeps a tag when the letter typed or deleted before it matches its first letter", () => {
    const raw = `Hi ${JANE}`;
    const typed = applyVisibleEdit(raw, "Hi JJane Perera", 4);
    expect(typed.raw).toBe(`Hi J${JANE}`);
    const deleted = applyVisibleEdit(`J${JANE}`, "Jane Perera", 0);
    expect(deleted.raw).toBe(JANE);
    expect(deleted.caret).toBe(0);
  });

  it("still takes the whole tag when Backspace reaches into it", () => {
    const deleted = applyVisibleEdit(`Hi ${JANE}`, "Hi Jane Perer", 13);
    expect(deleted.raw).toBe("Hi ");
  });

  it("keeps pasted tag syntax as plain names, so pasting can't add tags past the limit", () => {
    const six = Array.from({ length: 6 }, (_, i) => mentionToken({ label: `P${i}`, ref: `person:e${i}` })).join(" ");
    const next = applyVisibleEdit("", six, six.length);
    expect(mentionsIn(next.raw)).toEqual([]);
    expect(next.raw).toBe("P0 P1 P2 P3 P4 P5");
    expect(next.caret).toBe(next.raw.length);
  });

  it("doesn't let new text join its neighbours into a tag", () => {
    const next = applyVisibleEdit("Jane](amplify:org)", "@[Jane](amplify:org)", 2);
    expect(mentionsIn(next.raw)).toEqual([]);
  });

  it("keeps a tag when typing right after it", () => {
    const visible = visibleText(RAW);
    const next = applyVisibleEdit(RAW, visible.slice(0, 18) + "," + visible.slice(18));
    expect(next.raw).toBe(`Thanks ${JANE}, for this!`);
  });
});

describe("typing a tag", () => {
  it("finds the @query at the caret", () => {
    expect(activeMentionQuery("Hello @ja", 9)).toEqual({ at: 6, query: "ja" });
    expect(activeMentionQuery("@", 1)).toEqual({ at: 0, query: "" });
    expect(activeMentionQuery("mail@ja", 7)).toBeNull();
    expect(activeMentionQuery("Hello @ja\nx", 11)).toBeNull();
    expect(activeMentionQuery("Hello @ ja", 10)).toBeNull();
  });

  it("puts the tag and a space where the query was", () => {
    const next = insertMention("Hi @ja!", { at: 3, query: "ja" }, 6, { label: "Jane Perera", ref: "person:e1" });
    expect(next.raw).toBe(`Hi ${JANE} !`);
    expect(visibleText(next.raw)).toBe("Hi Jane Perera !");
    expect(next.caret).toBe(15);
  });

  it("untags a chip back to its name", () => {
    expect(untagAt(RAW, 0)).toBe("Thanks Jane Perera for this!");
  });
});
