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


import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { FlightScene, PICKABLE_SCENES, SCENES, SCENE_NAME, sceneFor } from "./art";

const photoOf = (container: HTMLElement) => container.querySelector("img") as HTMLImageElement;

describe("the Choreo Labs picture", () => {
  it("is the logo and the product name on black, drawn rather than a photo", () => {
    const { container } = render(<FlightScene scene="choreo" />);
    const logo = photoOf(container);
    expect(logo.getAttribute("src")).toContain("choreo-labs-logo.png");
    expect(logo.getAttribute("alt")).toBe("");
    expect(container.textContent).toBe("Flight Deck");
    expect(getComputedStyle(container.firstElementChild as HTMLElement).backgroundColor).toBe("rgb(0, 0, 0)");
  });

  it("can be chosen, but is never one of the pictures given automatically", () => {
    expect(PICKABLE_SCENES).toContain("choreo");
    expect(SCENE_NAME.choreo).toBe("Choreo Labs");
    expect(SCENES).not.toContain("choreo");
    for (let i = 0; i < 500; i++) expect(sceneFor(String(i))).not.toBe("choreo");
  });
});

describe("a scene's photo", () => {
  it("starts again from the blurred copy when the card is shown another scene", () => {
    const { container, rerender } = render(<FlightScene scene="sunset" />);
    expect(photoOf(container).getAttribute("src")).toContain("sunset");
    expect(getComputedStyle(photoOf(container)).opacity).toBe("0");
    fireEvent.load(photoOf(container));
    expect(getComputedStyle(photoOf(container)).opacity).toBe("1");

    rerender(<FlightScene scene="radar" />);
    expect(photoOf(container).getAttribute("src")).toContain("radar");
    expect(getComputedStyle(photoOf(container)).opacity).toBe("0");
  });

  it("keeps a photo shown when only the motion changes", () => {
    const { container, rerender } = render(<FlightScene scene="deck" />);
    fireEvent.load(photoOf(container));
    rerender(<FlightScene scene="deck" motion />);
    expect(getComputedStyle(photoOf(container)).opacity).toBe("1");
  });
});
