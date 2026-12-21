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

/**
 * Tags in text an employee writes (own posts, a repost's thoughts). The text Amplify stores and sends carries each tag
 * as a token, `@[Jane Perera](amplify:person:<employeeId>)` or `@[Choreo Labs](amplify:org)`; the editor shows only the
 * name. amplify-api checks the tags and amplify-jobs turns them into LinkedIn mentions, only for colleagues who allow
 * tagging (ADR-052).
 */

/** Most tags in one post or one repost's thoughts while `GET /me/own-posts` `rules.maxMentions` loads (the default). */
export const MENTION_MAX = 5;
/** The line under an editor that takes tags. */
export const MENTION_NOTICE = "People you tag are notified on LinkedIn.";
/** The suggestions' empty state. */
export const MENTION_EMPTY = "No colleagues match. Only colleagues who allow tagging appear.";

/** One tag as the editor holds it. */
export interface Mention {
  /** The name shown */
  label: string;
  /** `person:<employeeId>` or `org` */
  ref: string;
}

/** A run of the text: plain, or a tag. */
export type MentionPart = { kind: "text"; text: string } | ({ kind: "mention" } & Mention);

const TOKEN = /@\[([^[\]\r\n]{1,100})\]\(amplify:(person:[A-Za-z0-9._@+-]{1,255}|org)\)/g;

/** The text split into plain runs and tags, in order. */
export function mentionParts(raw: string): MentionPart[] {
  const parts: MentionPart[] = [];
  let at = 0;
  for (const m of raw.matchAll(TOKEN)) {
    const start = m.index ?? 0;
    if (start > at) parts.push({ kind: "text", text: raw.slice(at, start) });
    parts.push({ kind: "mention", label: m[1].trim(), ref: m[2] });
    at = start + m[0].length;
  }
  if (at < raw.length) parts.push({ kind: "text", text: raw.slice(at) });
  return parts;
}

/** The token a tag is stored as. Brackets can't appear in a label, so they are dropped. */
export function mentionToken(m: Mention): string {
  return `@[${m.label.replace(/[[\]\r\n]/g, "").trim()}](amplify:${m.ref})`;
}

const joinParts = (parts: MentionPart[]) => parts.map((p) => (p.kind === "text" ? p.text : mentionToken(p))).join("");

/** The text as readers see it: each tag is its name. Lengths and rules are checked on this. */
export function visibleText(raw: string): string {
  return mentionParts(raw)
    .map((p) => (p.kind === "text" ? p.text : p.label))
    .join("");
}

/** The text with every tag removed: what counts as the employee's own words. */
export function untaggedText(raw: string): string {
  return mentionParts(raw)
    .map((p) => (p.kind === "text" ? p.text : " "))
    .join("");
}

/** The tags in the text, in order. */
export function mentionsIn(raw: string): Mention[] {
  return mentionParts(raw).flatMap((p) => (p.kind === "mention" ? [{ label: p.label, ref: p.ref }] : []));
}

/** Where each tag sits in the visible text, `[start, end)`. */
export function mentionRanges(raw: string): (Mention & { start: number; end: number })[] {
  const ranges: (Mention & { start: number; end: number })[] = [];
  let at = 0;
  for (const p of mentionParts(raw)) {
    if (p.kind === "text") {
      at += p.text.length;
    } else {
      ranges.push({ label: p.label, ref: p.ref, start: at, end: at + p.label.length });
      at += p.label.length;
    }
  }
  return ranges;
}

/** Splits the stored text at a visible position, never inside a tag (`inside` says when it fell in one). */
function rawAt(raw: string, visiblePos: number): { before: MentionPart[]; after: MentionPart[] } {
  const before: MentionPart[] = [];
  const after: MentionPart[] = [];
  let at = 0;
  for (const p of mentionParts(raw)) {
    const len = p.kind === "text" ? p.text.length : p.label.length;
    if (at + len <= visiblePos) before.push(p);
    else if (at >= visiblePos) after.push(p);
    else if (p.kind === "text") {
      before.push({ kind: "text", text: p.text.slice(0, visiblePos - at) });
      after.push({ kind: "text", text: p.text.slice(visiblePos - at) });
    } else {
      // A cut through a tag: the tag goes to the side the cut is nearer to; callers widen cuts so this is rare.
      (visiblePos - at < at + len - visiblePos ? after : before).push(p);
    }
    at += len;
  }
  return { before, after };
}

/**
 * Plain text the employee typed or pasted, kept plain: a tag token in it (`@[Jane](amplify:person:e1)`) becomes its
 * name, so only picking a suggestion makes a tag. That keeps the suggestion list, the duplicate check and the
 * `MENTION_MAX` limit the only way in.
 */
export function plainInserted(text: string): string {
  return text.replace(TOKEN, (_m, label: string) => label.trim());
}

/**
 * The stored text after the employee edited what they see (`newVisible`, with the caret at `caret` after the edit).
 * Deleting into a tag removes the whole tag (Backspace at its end takes the name, not one letter); typing inside a tag
 * turns it back into plain text, so nothing becomes a half tag. Typed or pasted text never makes a tag.
 *
 * The edit is anchored on the caret: when the typed or deleted character equals its neighbour ("the cat" → "the
 * ccat"), only the caret says which one changed. Without a caret the edit is found by matching both ends.
 *
 * @returns the stored text and where the caret goes in the visible text
 */
export function applyVisibleEdit(raw: string, newVisible: string, caret?: number): { raw: string; caret: number } {
  const oldVisible = visibleText(raw);
  const max = Math.min(oldVisible.length, newVisible.length);
  // Text after the caret is unchanged, so the suffix may cover it but no more; the prefix fills what is left.
  const anchor = caret === undefined ? 0 : Math.max(0, Math.min(caret, newVisible.length));
  const suffixMax = caret === undefined ? max : Math.min(max, newVisible.length - anchor);
  let suffix = 0;
  while (
    suffix < suffixMax &&
    oldVisible[oldVisible.length - 1 - suffix] === newVisible[newVisible.length - 1 - suffix]
  )
    suffix++;
  const prefixMax = Math.min(oldVisible.length - suffix, newVisible.length - suffix);
  let prefix = 0;
  while (prefix < prefixMax && oldVisible[prefix] === newVisible[prefix]) prefix++;
  let start = prefix;
  let end = oldVisible.length - suffix;
  const typed = newVisible.slice(prefix, newVisible.length - suffix);
  const inserted = plainInserted(typed);
  const ranges = mentionRanges(raw);
  const touched = ranges.filter((r) => (start < end ? r.start < end && r.end > start : r.start < start && r.end > start));
  let base = raw;
  if (touched.length > 0) {
    if (typed === "") {
      // A deletion that reaches into a tag takes the whole tag.
      start = Math.min(start, ...touched.map((r) => r.start));
      end = Math.max(end, ...touched.map((r) => r.end));
    } else {
      // Typing inside a tag: it becomes plain text first.
      const keep = new Set(touched.map((r) => r.start));
      let at = 0;
      base = joinParts(
        mentionParts(raw).map((p) => {
          const len = p.kind === "text" ? p.text.length : p.label.length;
          const out: MentionPart = p.kind === "mention" && keep.has(at) ? { kind: "text", text: p.label } : p;
          at += len;
          return out;
        }),
      );
    }
  }
  const head = rawAt(base, start).before;
  const tail = rawAt(base, end).after;
  const kept = [...head, ...tail].filter((p) => p.kind === "mention").length;
  let next = joinParts([...head, { kind: "text", text: inserted }, ...tail]);
  if (mentionsIn(next).length > kept) {
    // The new text and its neighbours spelled a token between them; keep every new character plain.
    next = joinParts([...head, { kind: "text", text: inserted.replace(/\[/g, "(").replace(/\]/g, ")") }, ...tail]);
    // Still a new token (the deletion itself joined two halves): refuse the edit rather than make a tag.
    if (mentionsIn(next).length > kept) return { raw, caret: start };
  }
  return { raw: next, caret: start + inserted.length };
}

/** An `@` query being typed: where its `@` is in the visible text and the text after it. */
export interface MentionQuery {
  at: number;
  query: string;
}

/**
 * The tag being typed at the caret, if any: an `@` at the start or after a space, then up to 50 characters with no
 * line break, not inside an existing tag.
 */
export function activeMentionQuery(raw: string, caret: number): MentionQuery | null {
  const visible = visibleText(raw);
  const upTo = visible.slice(0, caret);
  const at = upTo.lastIndexOf("@");
  if (at < 0) return null;
  if (at > 0 && !/\s/.test(upTo[at - 1])) return null;
  const query = upTo.slice(at + 1);
  if (query.length > 50 || /[\r\n@]/.test(query) || /^\s/.test(query)) return null;
  if (mentionRanges(raw).some((r) => at >= r.start && at < r.end)) return null;
  return { at, query };
}

/** The stored text with the `@query` at `q` replaced by a tag and a space. */
export function insertMention(raw: string, q: MentionQuery, caret: number, m: Mention): { raw: string; caret: number } {
  const head = rawAt(raw, q.at).before;
  const tail = rawAt(raw, caret).after;
  const next = joinParts([...head, { kind: "mention", ...m }, { kind: "text", text: " " }, ...tail]);
  return { raw: next, caret: q.at + m.label.length + 1 };
}

/** The text with one tag (by its position among the tags) turned back into its plain name. */
export function untagAt(raw: string, index: number): string {
  let n = -1;
  return joinParts(
    mentionParts(raw).map((p) => (p.kind === "mention" && ++n === index ? { kind: "text", text: p.label } : p)),
  );
}

/** Initials for a suggestion's avatar: "Jane Perera" → "JP". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase() || "?";
}
