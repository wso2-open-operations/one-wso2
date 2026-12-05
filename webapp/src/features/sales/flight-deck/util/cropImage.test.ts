import { describe, expect, it } from "vitest";
import { clampView, cropOf, validCrop, viewOf, ZOOM_MAX, type Frame } from "./cropImage";

// A 1000 x 500 picture under a 400 x 200 frame: the picture is as wide as the frame at zoom 1 (one picture pixel is 0.4 on screen).
const frame: Frame = { boxWidth: 400, boxHeight: 200, imageWidth: 1000, imageHeight: 500 };

describe("the part of the picture the box shows", () => {
  it("is the whole picture at zoom 1 with no move", () => {
    expect(cropOf(frame, { zoom: 1, dx: 0, dy: 0 })).toEqual({ x: 0, y: 0, width: 1000, height: 500 });
  });
  it("is the middle half when zoomed in twice", () => {
    expect(cropOf(frame, { zoom: 2, dx: 0, dy: 0 })).toEqual({ x: 250, y: 125, width: 500, height: 250 });
  });
  it("follows a drag, and never leaves the picture", () => {
    // Dragging the picture 80 px to the right shows the part to the left of the middle.
    expect(cropOf(frame, { zoom: 2, dx: 80, dy: 0 })).toMatchObject({ x: 150, width: 500 });
    expect(cropOf(frame, { zoom: 2, dx: 9999, dy: -9999 })).toEqual({ x: 0, y: 250, width: 500, height: 250 });
  });
  it("is the whole height of a picture that is shorter than the frame", () => {
    const flat: Frame = { boxWidth: 400, boxHeight: 200, imageWidth: 1000, imageHeight: 200 };
    expect(cropOf(flat, { zoom: 1, dx: 0, dy: 50 })).toEqual({ x: 0, y: 0, width: 1000, height: 200 });
  });
  it("keeps the zoom in its range and ignores a move that is not a number", () => {
    expect(clampView(frame, { zoom: 99, dx: NaN, dy: 0 })).toEqual({ zoom: ZOOM_MAX, dx: 0, dy: 0 });
    expect(clampView(frame, { zoom: 0, dx: 5, dy: 5 })).toEqual({ zoom: 1, dx: 0, dy: 0 });
  });
});

describe("showing a stored crop again", () => {
  it("gives back the view it came from", () => {
    const view = { zoom: 2, dx: 80, dy: -20 };
    expect(viewOf(frame, cropOf(frame, view))).toEqual(clampView(frame, view));
  });
  it("falls back to the plain view for a crop that is not a part of the picture", () => {
    const plain = { zoom: 1, dx: 0, dy: 0 };
    expect(viewOf(frame, null)).toEqual(plain);
    expect(viewOf(frame, { x: 900, y: 0, width: 500, height: 250 })).toEqual(plain);
    expect(viewOf(frame, { x: -5, y: 0, width: 500, height: 250 })).toEqual(plain);
  });
});

describe("validCrop", () => {
  it("wants whole positive sizes inside the picture", () => {
    expect(validCrop({ x: 0, y: 0, width: 1000, height: 500 }, 1000, 500)).toBe(true);
    expect(validCrop({ x: 0, y: 0, width: 0, height: 500 }, 1000, 500)).toBe(false);
    expect(validCrop({ x: 0, y: 0, width: 1200, height: 500 }, 1000, 500)).toBe(false);
    expect(validCrop(undefined, 1000, 500)).toBe(false);
  });
});
