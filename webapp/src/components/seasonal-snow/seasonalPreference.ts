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

import { useSyncExternalStore } from "react";
import { seasonalEffectsEnabled } from "@config/seasonalConfig";
import { isSnowSeason } from "./snowSeason";

/**
 * Each person's own on/off for the snow, on this browser. Namespaced like the
 * app's other stored keys (`one-wso2.theme`, `one-wso2.sidebar.collapsed`).
 *
 * Only "off" is stored: someone who never touched the switch sees the snow, and
 * clearing storage puts them back to that default.
 */
export const SNOW_PREFERENCE_KEY = "one-wso2.seasonal-effects";

const listeners = new Set<() => void>();

/** Holds the choice when storage refuses it, so the switch still works until reload. */
let memoryFallback: boolean | null = null;

function readSnowOn(): boolean {
  try {
    return localStorage.getItem(SNOW_PREFERENCE_KEY) !== "off";
  } catch {
    // Private browsing or blocked storage: fall back to the default.
    return true;
  }
}

export function setSnowOn(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SNOW_PREFERENCE_KEY);
    else localStorage.setItem(SNOW_PREFERENCE_KEY, "off");
  } catch {
    // Storage unavailable: the choice still applies until the page reloads.
    memoryFallback = on;
  }
  listeners.forEach((l) => l());
}

function snapshot(): boolean {
  return memoryFallback ?? readSnowOn();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab flipping the switch should stop the snow here too.
  const onStorage = (e: StorageEvent) => {
    if (e.key === SNOW_PREFERENCE_KEY || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** This person's choice, kept in step across every switch and tab. */
export function useSnowOn(): boolean {
  return useSyncExternalStore(subscribe, snapshot, () => true);
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Whether snow can fall here at all, before anyone's own choice: the deployment
 * has switched seasonal effects on, it is the season, and the person has not
 * asked their OS for reduced motion. When this is false the switch is hidden
 * too — a switch that changes nothing is just clutter.
 */
export function snowAvailable(now: Date = new Date()): boolean {
  return seasonalEffectsEnabled && isSnowSeason(now) && !prefersReducedMotion();
}
