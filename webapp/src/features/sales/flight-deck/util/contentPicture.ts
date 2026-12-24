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

import { PICKABLE_SCENES, type Scene } from "../flight/art";
import type { FlightDeckContent } from "../api/flightDeckTypes";

/** A flight picture is saved in the content's picture field as "scene:" and its name. */
const SCENE_PREFIX = "scene:";

export const sceneValue = (scene: Scene): string => `${SCENE_PREFIX}${scene}`;

export function sceneOfValue(value: string | null | undefined): Scene | null {
  const name = (value ?? "").trim();
  if (!name.startsWith(SCENE_PREFIX)) return null;
  return PICKABLE_SCENES.find((s) => s === name.slice(SCENE_PREFIX.length)) ?? null;
}

export const isValidPictureValue = (value: string): boolean => {
  const v = value.trim();
  return v === "" || sceneOfValue(v) !== null || parseHttps(v) !== null;
};

const DRIVE_FILE = /^\/(?:a\/[^/]+\/)?file\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]+)(?:\/|$)/;
const GOOGLE_FILE = /^\/(?:document|presentation|spreadsheets)\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/;

function parseHttps(link: string): URL | null {
  try {
    const url = new URL(link);
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function googleFileId(url: URL): string | null {
  if (url.hostname === "drive.google.com") {
    const m = url.pathname.match(DRIVE_FILE);
    if (m) return m[1];
    const id = url.pathname === "/open" || url.pathname === "/uc" ? url.searchParams.get("id") : null;
    return id && /^[a-zA-Z0-9_-]+$/.test(id) ? id : null;
  }
  if (url.hostname === "docs.google.com") return url.pathname.match(GOOGLE_FILE)?.[1] ?? null;
  return null;
}

function youtubeEmbed(url: URL): string | null {
  const list = url.searchParams.get("list");
  if (list && /^[a-zA-Z0-9_-]+$/.test(list)) return `https://www.youtube.com/embed/videoseries?list=${list}`;
  const host = url.hostname.replace(/^www\./, "");
  const id = host === "youtu.be" ? url.pathname.slice(1, 12) : host === "youtube.com" ? (url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|v|shorts)\/([a-zA-Z0-9_-]{11})/)?.[1] ?? "") : "";
  return /^[a-zA-Z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/embed/${id}` : null;
}

/** The framed address that shows the item itself, or null: only Google files and YouTube allow it. */
export function embedUrlOf(c: Pick<FlightDeckContent, "contentType" | "contentSubtype" | "contentLink">): string | null {
  const url = parseHttps(c.contentLink);
  if (!url) return null;
  if (c.contentType === "youtube") return youtubeEmbed(url);
  const id = googleFileId(url);
  if (!id) return null;
  if (c.contentType === "slides") return url.hostname === "docs.google.com" && url.pathname.startsWith("/presentation/") ? `https://docs.google.com/presentation/d/${id}/embed` : null;
  if (c.contentType === "gsheet") return url.hostname === "docs.google.com" && url.pathname.startsWith("/spreadsheets/") ? `https://docs.google.com/spreadsheets/d/${id}/htmlview` : null;
  if (c.contentType !== "external") return null;
  if (c.contentSubtype === "gdoc" && url.hostname === "docs.google.com" && url.pathname.startsWith("/document/")) return `https://docs.google.com/document/d/${id}/preview`;
  if (url.hostname === "drive.google.com") return `https://drive.google.com/file/d/${id}/preview`;
  return null;
}

export type Picture = { kind: "scene"; scene: Scene } | { kind: "image"; url: string } | { kind: "embed"; url: string } | { kind: "auto" };

/** A card's cover: the admin's choice, else the item in a frame, else a flight picture picked for it. */
export function pictureOf(c: Pick<FlightDeckContent, "contentType" | "contentSubtype" | "contentLink"> & { thumbnail?: string | null }): Picture {
  const scene = sceneOfValue(c.thumbnail);
  if (scene) return { kind: "scene", scene };
  const image = c.thumbnail ? parseHttps(c.thumbnail.trim()) : null;
  if (image) return { kind: "image", url: image.toString() };
  const embed = embedUrlOf(c);
  return embed ? { kind: "embed", url: embed } : { kind: "auto" };
}

/** The picture saved for a page: the admin's choice (a flight picture or an address), else automatic. */
export function pictureOfValue(value: string | null | undefined): Picture {
  const scene = sceneOfValue(value);
  if (scene) return { kind: "scene", scene };
  const image = value ? parseHttps(value.trim()) : null;
  return image ? { kind: "image", url: image.toString() } : { kind: "auto" };
}
