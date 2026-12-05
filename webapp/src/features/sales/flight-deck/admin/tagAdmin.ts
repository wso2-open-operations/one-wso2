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

export const TAG_MAX_LENGTH = 50;

// A content's tags are kept as one comma-separated text, and a tag's name goes into an address when it is deleted, so
// a name can't have a comma, a slash, a backslash, a question mark, a hash or a percent sign.
const FORBIDDEN = /[,/\\?#%]/;

export type TagInput = { kind: "existing"; name: string } | { kind: "new"; name: string } | { kind: "invalid"; name: string; message: string };

/** Matched to an existing tag regardless of case ("apim" is "APIM"): the backend treats them as two tags. */
export function readTagInput(typed: string, existing: readonly string[]): TagInput {
  const name = typed.trim().replace(/\s+/g, " ");
  // Tags are stored and searched as comma-separated text, so a comma can't be part of a tag, not even one that exists already.
  if (name.includes(",")) return { kind: "invalid", name, message: "A tag can't have a comma, slash, backslash, question mark, hash or percent sign." };
  const found = existing.find((e) => e.toLowerCase() === name.toLowerCase());
  if (found) return { kind: "existing", name: found };
  if (name === "") return { kind: "invalid", name, message: "A tag needs a name." };
  if (name.length > TAG_MAX_LENGTH) return { kind: "invalid", name, message: `Keep a tag under ${TAG_MAX_LENGTH} characters.` };
  if (FORBIDDEN.test(name)) return { kind: "invalid", name, message: "A tag can't have a comma, slash, backslash, question mark, hash or percent sign." };
  return { kind: "new", name };
}

export function uniqueTags(names: readonly string[]): string[] {
  const seen = new Set<string>();
  return names.filter((n) => {
    const k = n.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
