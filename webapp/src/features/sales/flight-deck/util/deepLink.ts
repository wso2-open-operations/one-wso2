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


/** A link to one item on a page, as the emails and shared addresses carry it: `?sectionId=12&contentId=345`. */
export interface DeepLink {
  sectionId: number | null;
  contentId: number;
}

// An id is plain digits, within what the database holds: nothing else is treated as an id.
const asId = (raw: string | null): number | null => {
  const text = raw?.trim() ?? "";
  if (!/^[0-9]{1,9}$/.test(text)) return null;
  const n = Number(text);
  return n > 0 ? n : null;
};

export function deepLinkFrom(params: URLSearchParams): DeepLink | null {
  const contentId = asId(params.get("contentId"));
  if (contentId === null) return null;
  return { contentId, sectionId: asId(params.get("sectionId")) };
}
