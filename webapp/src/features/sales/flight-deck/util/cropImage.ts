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

import type { CropSizing } from "../api/flightDeckTypes";

// The crop is the part of a banner picture to keep, in the picture's own pixels; this turns a drag and zoom into it and back.

export interface Frame {
  boxWidth: number;
  boxHeight: number;
  imageWidth: number;
  imageHeight: number;
}

export interface View {
  zoom: number;
  dx: number;
  dy: number;
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;

const positive = (n: number): boolean => Number.isFinite(n) && n > 0;
export const validFrame = (f: Frame): boolean => positive(f.boxWidth) && positive(f.boxHeight) && positive(f.imageWidth) && positive(f.imageHeight);

/** The size of one picture pixel on screen at zoom 1 (the picture is as wide as the frame). */
const baseScale = (f: Frame): number => f.boxWidth / f.imageWidth;

export const scaleOf = (f: Frame, zoom: number): number => baseScale(f) * zoom;

/** The view moved back so the frame stays on the picture (a picture shorter than the frame stays centred), and the zoom kept in range. */
export function clampView(f: Frame, v: View): View {
  const zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number.isFinite(v.zoom) ? v.zoom : ZOOM_MIN));
  const s = scaleOf(f, zoom);
  const maxX = Math.max(0, (f.imageWidth * s - f.boxWidth) / 2);
  const maxY = Math.max(0, (f.imageHeight * s - f.boxHeight) / 2);
  const within = (n: number, max: number) => Math.min(max, Math.max(-max, Number.isFinite(n) ? n : 0));
  return { zoom, dx: within(v.dx, maxX), dy: within(v.dy, maxY) };
}

export function cropOf(f: Frame, view: View): CropSizing {
  const v = clampView(f, view);
  const s = scaleOf(f, v.zoom);
  const width = f.boxWidth / s;
  const height = f.boxHeight / s;
  // A picture shorter than the frame leaves part of the frame empty: the crop is then the whole height.
  const w = Math.min(width, f.imageWidth);
  const h = Math.min(height, f.imageHeight);
  return {
    x: Math.round(Math.max(0, f.imageWidth / 2 - v.dx / s - width / 2)),
    y: Math.round(Math.max(0, f.imageHeight / 2 - v.dy / s - height / 2)),
    width: Math.round(w),
    height: Math.round(h),
  };
}

export function validCrop(crop: CropSizing | null | undefined, imageWidth: number, imageHeight: number): crop is CropSizing {
  if (!crop || ![crop.x, crop.y, crop.width, crop.height].every((n) => typeof n === "number" && Number.isFinite(n))) return false;
  return crop.width >= 1 && crop.height >= 1 && crop.x >= 0 && crop.y >= 0 && crop.x + crop.width <= imageWidth + 1 && crop.y + crop.height <= imageHeight + 1;
}

export function viewOf(f: Frame, crop: CropSizing | null | undefined): View {
  if (!validFrame(f) || !validCrop(crop, f.imageWidth, f.imageHeight)) return { zoom: ZOOM_MIN, dx: 0, dy: 0 };
  const s = f.boxWidth / crop.width;
  const zoom = s / baseScale(f);
  return clampView(f, { zoom, dx: (f.imageWidth / 2 - (crop.x + crop.width / 2)) * s, dy: (f.imageHeight / 2 - (crop.y + crop.height / 2)) * s });
}

/** The same picture cut to a crop, as an image address, or null when it can't be (the picture's site may not allow it). */
export async function croppedImageUrl(src: string, crop: CropSizing): Promise<string | null> {
  let image: HTMLImageElement;
  try {
    image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.referrerPolicy = "no-referrer";
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("The picture could not be loaded."));
      img.src = src;
    });
  } catch {
    return null;
  }
  if (!validCrop(crop, image.naturalWidth, image.naturalHeight)) return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(crop.width);
  canvas.height = Math.round(crop.height);
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  try {
    return canvas.toDataURL("image/jpeg", 0.92);
  } catch {
    return null;
  }
}
