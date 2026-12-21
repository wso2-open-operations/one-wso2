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


// A rejection's reason is stored twice on purpose: on the trail's REJECTED
// entry (the "Rejected" row, which carries the status chip) and as a comment in
// the control's thread. Views that merge both sources would show the reason
// twice back to back, so they drop the comment copy with this helper.

/** How far apart a rejection and its generated comment may be; the backend writes both in one request. */
const WINDOW_MS = 10_000;

/** The minimum a timeline or thread row needs for {@link dropRejectionCommentCopies}. */
export interface DedupableEvent {
  tone: string;
  at: string;
  body?: string;
  /** Login of whoever wrote the row; the generated copy is saved under the rejecter. */
  authorId?: string;
}

/**
 * Drops each rejection's generated comment copy and nothing else. A comment is
 * the copy when it has the same text and author as a rejection and sits within
 * {@link WINDOW_MS} of it; each rejection claims at most the closest one, so an
 * independent comment that repeats the words is kept.
 */
export function dropRejectionCommentCopies<T extends DedupableEvent>(events: T[]): T[] {
  const rejected = events.filter((e) => e.tone === "rejected" && e.body);
  if (rejected.length === 0) return events;
  const claimed = new Set<T>();
  for (const r of rejected) {
    const text = r.body!.trim();
    const at = new Date(r.at).getTime();
    let best: T | undefined;
    let bestGap = Infinity;
    for (const c of events) {
      if (c.tone !== "comment" || !c.body || claimed.has(c)) continue;
      if (c.body.trim() !== text || c.authorId !== r.authorId) continue;
      const gap = Math.abs(new Date(c.at).getTime() - at);
      if (gap <= WINDOW_MS && gap < bestGap) {
        best = c;
        bestGap = gap;
      }
    }
    if (best) claimed.add(best);
  }
  return claimed.size === 0 ? events : events.filter((e) => !claimed.has(e));
}
