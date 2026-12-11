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

import { useEffect, useRef, type JSX } from "react";
import { useColorScheme } from "@wso2/oxygen-ui";
import { snowAvailable, useSnowOn } from "./seasonalPreference";

interface Flake {
  x: number;
  y: number;
  /** Radius in CSS pixels. Bigger flakes fall faster and sway more, so they read as nearer. */
  r: number;
  /** Fall speed in CSS pixels per second. */
  speed: number;
  /** Sway phase and how far the flake sways either side of its line. */
  phase: number;
  sway: number;
  opacity: number;
  /** A six-armed crystal rather than a soft dot; a few of these read as "snowflake" at a glance. */
  crystal: boolean;
  angle: number;
  spin: number;
}

/** One flake per this many square CSS pixels, capped so a 4K screen stays cheap. */
const AREA_PER_FLAKE = 10000;
const MAX_FLAKES = 170;
const CRYSTAL_SHARE = 0.07;

function makeFlake(width: number, height: number, anywhere: boolean): Flake {
  const crystal = Math.random() < CRYSTAL_SHARE;
  const r = crystal ? 5 + Math.random() * 4 : 1.2 + Math.random() ** 2 * 3;
  return {
    x: Math.random() * width,
    // New flakes start just above the top edge; the first batch is spread over
    // the whole screen so it doesn't arrive as one visible wave.
    y: anywhere ? Math.random() * height : -r * 2,
    r,
    // Crystals drift down slowly, like big flakes do, instead of racing past.
    speed: crystal ? 22 + Math.random() * 10 : 18 + r * 12 + Math.random() * 12,
    phase: Math.random() * Math.PI * 2,
    sway: crystal ? 18 : 6 + r * 6,
    opacity: crystal ? 0.75 + Math.random() * 0.2 : 0.55 + Math.random() * 0.45,
    crystal,
    angle: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.8,
  };
}

function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, f: Flake): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(f.angle);
  ctx.beginPath();
  for (let arm = 0; arm < 6; arm++) {
    ctx.rotate(Math.PI / 3);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -f.r);
    // A small V on each arm, two thirds of the way out.
    const b = f.r * 0.62;
    const twig = f.r * 0.3;
    ctx.moveTo(0, -b);
    ctx.lineTo(-twig, -b - twig);
    ctx.moveTo(0, -b);
    ctx.lineTo(twig, -b - twig);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Light snowfall over the whole app during the holiday season.
 *
 * Drawn on one fixed canvas that ignores the pointer, so it never sits between
 * a click and a button. It renders nothing unless the deployment has switched
 * seasonal effects on (`ONE_WSO2_SEASONAL_EFFECTS`), nothing outside the season,
 * nothing for anyone who has asked their OS for reduced motion, and nothing for
 * anyone who has switched the snow off themselves.
 *
 * Sits above the top bar (1100) and side rail (1200) but below MUI dialogs and
 * menus (1300+), so snow never falls across a form someone is filling in.
 */
export default function SeasonalSnow(): JSX.Element | null {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { mode, systemMode } = useColorScheme();
  const dark = (mode === "system" ? systemMode : mode) === "dark";
  const snowOn = useSnowOn();
  const active = snowAvailable() && snowOn;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Flakes are white in both themes. On the light theme's near-white pages a
    // white dot vanishes, so there each flake gets a soft winter-blue halo that
    // outlines it; on dark it gets a faint white glow instead.
    const halo = dark ? "rgba(255, 255, 255, 0.55)" : "rgba(92, 132, 186, 0.7)";
    const crystalStroke = dark ? "rgba(235, 244, 255, 0.95)" : "rgba(120, 160, 210, 0.95)";

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];

    const resize = (): void => {
      const dpr = window.devicePixelRatio || 1;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.min(MAX_FLAKES, Math.round((width * height) / AREA_PER_FLAKE));
      if (flakes.length < target) {
        const fresh = Array.from({ length: target - flakes.length }, () =>
          makeFlake(width, height, true),
        );
        flakes = flakes.concat(fresh);
      } else {
        flakes.length = target;
      }
    };
    resize();
    window.addEventListener("resize", resize);

    let frame = 0;
    let last = performance.now();
    const tick = (now: number): void => {
      // Clamped so a tab coming back from the background doesn't teleport
      // every flake to the bottom in one frame.
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      // A slow breeze that drifts left and right over about half a minute.
      const wind = Math.sin(now / 9000) * 14;

      ctx.clearRect(0, 0, width, height);
      ctx.shadowColor = halo;
      ctx.lineCap = "round";
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.speed * dt;
        f.phase += dt * (f.crystal ? 0.5 : 0.6 + f.r * 0.15);
        f.angle += f.spin * dt;
        f.x += wind * dt * (f.crystal ? 1 : f.r / 2);
        const x = f.x + Math.sin(f.phase) * f.sway;

        if (f.y - f.r > height) {
          flakes[i] = makeFlake(width, height, false);
          continue;
        }
        if (f.x < -20) f.x += width + 40;
        else if (f.x > width + 20) f.x -= width + 40;

        ctx.globalAlpha = f.opacity;
        if (f.crystal) {
          ctx.shadowBlur = 3;
          ctx.strokeStyle = crystalStroke;
          ctx.lineWidth = 1.2;
          drawCrystal(ctx, x, f.y, f);
        } else {
          ctx.shadowBlur = f.r * 1.6;
          ctx.beginPath();
          ctx.arc(x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, [active, dark]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="seasonal-snow"
      style={{
        position: "fixed",
        inset: 0,
        width: "100vw",
        height: "100dvh",
        pointerEvents: "none",
        zIndex: 1250,
      }}
    />
  );
}
