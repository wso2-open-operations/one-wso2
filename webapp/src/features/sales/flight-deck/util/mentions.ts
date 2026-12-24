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

import { escapeRegExp } from "../../util/escapeRegExp";

export interface PickedMention {
  name: string;
  email: string;
}

/**
 * The mentions still in the text: for each name, as many of the latest picks as the text has "@name" in it. Two people with the same
 * name are told apart by how many are left, so one removed from the text is not emailed, and two that remain both are.
 * Longer names are read first and their words used up, so "@Sam Silva Santos" is not also taken for "@Sam Silva".
 */
export function retainedMentions(text: string, picked: readonly PickedMention[]): PickedMention[] {
  const names = [...new Set(picked.map((m) => m.name))];
  const found = new Map<string, number>();
  let rest = text;
  for (const name of [...names].sort((a, b) => b.length - a.length)) {
    const mention = new RegExp(`@${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "gu");
    found.set(name, (rest.match(mention) ?? []).length);
    rest = rest.replace(mention, " ");
  }
  const kept: PickedMention[] = [];
  for (const name of names) {
    const count = found.get(name) ?? 0;
    if (count > 0) kept.push(...picked.filter((m) => m.name === name).slice(-count));
  }
  return kept;
}
