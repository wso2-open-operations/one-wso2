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

import { HttpError } from "@api/http";

/**
 * The backend's reason when it is a short sentence, else `fallback`; `byStatus` gives the words for a bare status such as 409.
 * A JSON message is read for any status. A plain-text sentence is read only for a refusal of what the person sent (400 to 499),
 * which Pitstop writes for them; a server fault (500 and up) never shows its body, since that can name internal things.
 */
export function serverReason(error: unknown, fallback: string, byStatus: Readonly<Record<number, string>> = {}): string {
  if (!(error instanceof HttpError)) return fallback;
  // A refusal the dialog knows the plain meaning of (a 409 "already exists", say) is put in its own words, whatever else came with it.
  const known = byStatus[error.status];
  if (known) return known;
  const body = error.responseBody?.trim();
  if (!body) return fallback;
  let text: string | undefined;
  try {
    const parsed: unknown = JSON.parse(body);
    if (typeof parsed === "string") text = parsed;
    else if (typeof parsed === "object" && parsed !== null && typeof (parsed as { message?: unknown }).message === "string") text = (parsed as { message: string }).message;
  } catch {
    if (error.status < 500 && !body.startsWith("<")) text = body;
  }
  text = text?.trim();
  return text && text.length <= 200 && !text.includes("\n") ? text : fallback;
}
