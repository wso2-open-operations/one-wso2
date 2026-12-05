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


import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { croppedImageUrl } from "./cropImage";

// jsdom loads no pictures and draws nothing: a stand-in picture reports how it ended, and a stand-in canvas records what was drawn.
const state = vi.hoisted(() => ({ outcome: "load" as "load" | "error", width: 1000, height: 500 }));
class FakeImage {
  crossOrigin = "";
  referrerPolicy = "";
  naturalWidth = state.width;
  naturalHeight = state.height;
  onload: () => void = () => undefined;
  onerror: () => void = () => undefined;
  set src(_value: string) {
    queueMicrotask(() => (state.outcome === "load" ? this.onload() : this.onerror()));
  }
}

const drawImage = vi.fn();
const toDataURL = vi.fn();
const getContext = vi.fn();
let realGetContext: typeof HTMLCanvasElement.prototype.getContext;
let realToDataURL: typeof HTMLCanvasElement.prototype.toDataURL;

beforeEach(() => {
  state.outcome = "load";
  state.width = 1000;
  state.height = 500;
  vi.stubGlobal("Image", FakeImage);
  [drawImage, toDataURL, getContext].forEach((m) => m.mockReset());
  getContext.mockReturnValue({ drawImage });
  toDataURL.mockReturnValue("data:image/jpeg;base64,AAAA");
  realGetContext = HTMLCanvasElement.prototype.getContext;
  realToDataURL = HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.getContext = getContext as never;
  HTMLCanvasElement.prototype.toDataURL = toDataURL as never;
});
afterEach(() => {
  vi.unstubAllGlobals();
  HTMLCanvasElement.prototype.getContext = realGetContext;
  HTMLCanvasElement.prototype.toDataURL = realToDataURL;
});

const crop = { x: 100, y: 50, width: 600, height: 300 };

describe("croppedImageUrl", () => {
  it("cuts the picture to the crop and gives it back as an image address", async () => {
    await expect(croppedImageUrl("https://example.com/a.jpg", crop)).resolves.toBe("data:image/jpeg;base64,AAAA");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 100, 50, 600, 300, 0, 0, 600, 300);
    expect(toDataURL).toHaveBeenCalledWith("image/jpeg", 0.92);
  });

  it("gives null, not a failure, when the picture can't be loaded", async () => {
    state.outcome = "error";
    await expect(croppedImageUrl("https://example.com/missing.jpg", crop)).resolves.toBeNull();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("gives null for a crop that isn't a part of the picture", async () => {
    await expect(croppedImageUrl("https://example.com/a.jpg", { x: 900, y: 0, width: 600, height: 300 })).resolves.toBeNull();
    expect(drawImage).not.toHaveBeenCalled();
  });

  it("gives null when there is nothing to draw on, or the picture's site doesn't allow it to be read", async () => {
    getContext.mockReturnValueOnce(null);
    await expect(croppedImageUrl("https://example.com/a.jpg", crop)).resolves.toBeNull();
    toDataURL.mockImplementationOnce(() => { throw new Error("tainted"); });
    await expect(croppedImageUrl("https://example.com/a.jpg", crop)).resolves.toBeNull();
  });
});
