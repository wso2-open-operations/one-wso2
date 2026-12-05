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

import type { FlightDeckContent } from "../api/flightDeckTypes";
import { openTargetOf } from "./contentLook";
import { embedUrlOf } from "./contentPicture";

export type ViewerPlan =
  | { kind: "frame"; src: string }
  | { kind: "check"; link: string }
  /** Can't be framed: it opens in a new tab. `link` is that address, null when there is no safe one. */
  | { kind: "tab"; link: string | null; why: "unsafe" | "course" | "folder" | "blocked" };

const isDriveFolder = (link: string): boolean => {
  try {
    const url = new URL(link);
    return url.hostname === "drive.google.com" && /\/folders\//.test(url.pathname);
  } catch {
    return false;
  }
};

const withoutTrailingSlash = (path: string): string => (path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path);

/** A blocked entry as a site and, when it names one, a part of that site: "https://wiki.example.com/hr" or "wiki.example.com/hr". */
function parseEntry(entry: string): { host: string; path: string | null } | null {
  const text = entry.trim();
  if (text === "") return null;
  // Written with or without https://, it is read as an address either way, so its site and path are cleaned up like any link's.
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    return url.hostname === "" ? null : { host: url.hostname.toLowerCase(), path: url.pathname };
  } catch {
    return null;
  }
}

/**
 * Whether an address is on the list of those that can't be framed: that site or one of its subdomains, and, when the entry
 * names a part of the site, only that part. The site is compared as a whole name, never as the start of the address.
 */
export function isBlockedLink(link: string, blocked: readonly string[]): boolean {
  let host = "";
  let path = "";
  try {
    const url = new URL(link);
    host = url.hostname.toLowerCase();
    path = withoutTrailingSlash(url.pathname);
  } catch {
    return false;
  }
  return blocked.some((entry) => {
    const parsed = parseEntry(entry);
    if (!parsed || !(host === parsed.host || host.endsWith(`.${parsed.host}`))) return false;
    if (!parsed.path || parsed.path === "/") return true;
    const part = withoutTrailingSlash(parsed.path);
    return path === part || path.startsWith(`${part}/`);
  });
}

/**
 * How a content opens: only https addresses are used; Google files and YouTube are framed at once; courses, Salesforce,
 * Drive folders and blocked addresses open in a new tab; others are framed if the backend allows it.
 */
export function viewerPlanOf(item: Pick<FlightDeckContent, "contentType" | "contentSubtype" | "contentLink">, blocked: readonly string[]): ViewerPlan {
  const link = openTargetOf(item);
  if (!link) return { kind: "tab", link: null, why: "unsafe" };
  const embed = embedUrlOf(item);
  if (embed) return { kind: "frame", src: embed };
  if (item.contentType === "lms" || item.contentType === "salesforce") return { kind: "tab", link, why: "course" };
  if (isDriveFolder(link)) return { kind: "tab", link, why: "folder" };
  if (isBlockedLink(link, blocked)) return { kind: "tab", link, why: "blocked" };
  return { kind: "check", link };
}
