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
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AskBar } from "./kit";
import { HudBoot } from "./bold";
import { riseIn } from "./motion";

const reduced = (on: boolean) => vi.stubGlobal("matchMedia", (query: string) => ({ matches: on && query.includes("reduce"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
const typeAndSend = (question: string) => {
  fireEvent.change(screen.getByLabelText("Ask Flight Deck"), { target: { value: question } });
  fireEvent.submit(screen.getByRole("search"));
};

beforeEach(() => {
  vi.useFakeTimers();
  reduced(false);
  window.sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("asking from the AskBar", () => {
  it("asks after the launch has played, not before", () => {
    const onAsk = vi.fn();
    render(<AskBar onAsk={onAsk} />);
    typeAndSend("  How do I price this?  ");
    expect(onAsk).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(619); });
    expect(onAsk).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2); });
    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(onAsk).toHaveBeenCalledWith("How do I price this?");
  });

  it("asks once, however many times it is sent while the launch plays", () => {
    const onAsk = vi.fn();
    const { container } = render(<AskBar onAsk={onAsk} suggestions={["Pricing"]} />);
    const form = screen.getByRole("search");
    fireEvent.change(screen.getByLabelText("Ask Flight Deck"), { target: { value: "First" } });
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.click(screen.getByText("Pricing"));
    act(() => { vi.advanceTimersByTime(300); });
    expect(container.querySelector("button[type=submit]")).toBeDisabled();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(onAsk).toHaveBeenCalledWith("First");
  });

  it("can ask again once it has asked, when the page stays", () => {
    const onAsk = vi.fn();
    const { container } = render(<AskBar onAsk={onAsk} />);
    typeAndSend("First");
    act(() => { vi.advanceTimersByTime(700); });
    expect(onAsk).toHaveBeenCalledTimes(1);
    expect(container.querySelector("button[type=submit]")).toBeEnabled();
    typeAndSend("Second");
    act(() => { vi.advanceTimersByTime(700); });
    expect(onAsk).toHaveBeenCalledTimes(2);
    expect(onAsk).toHaveBeenLastCalledWith("Second");
  });

  it("is free again even when asking throws", () => {
    const onAsk = vi.fn().mockImplementationOnce(() => { throw new Error("nope"); });
    const { container } = render(<AskBar onAsk={onAsk} />);
    typeAndSend("First");
    expect(() => act(() => { vi.advanceTimersByTime(700); })).toThrow("nope");
    act(() => undefined);
    expect(container.querySelector("button[type=submit]")).toBeEnabled();
    typeAndSend("Second");
    act(() => { vi.advanceTimersByTime(700); });
    expect(onAsk).toHaveBeenLastCalledWith("Second");
  });

  it("asks at once when motion is reduced", () => {
    reduced(true);
    const onAsk = vi.fn();
    render(<AskBar onAsk={onAsk} />);
    typeAndSend("Quick one");
    expect(onAsk).toHaveBeenCalledWith("Quick one");
  });

  it("sends nothing for an empty question", () => {
    const onAsk = vi.fn();
    render(<AskBar onAsk={onAsk} />);
    typeAndSend("   ");
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onAsk).not.toHaveBeenCalled();
  });

  it("does not ask after the person has left the page", () => {
    const onAsk = vi.fn();
    const { unmount } = render(<AskBar onAsk={onAsk} />);
    typeAndSend("Too late");
    unmount();
    act(() => { vi.advanceTimersByTime(2000); });
    expect(onAsk).not.toHaveBeenCalled();
  });
});

describe("the HUD boot", () => {
  it("plays once, then goes away, and is not played again in the same session", () => {
    const first = render(<HudBoot />);
    expect(first.container.firstChild).not.toBeNull();
    expect(window.sessionStorage.getItem("flight-deck-hud-boot")).toBe("1");
    act(() => { vi.advanceTimersByTime(1200); });
    expect(first.container.firstChild).toBeNull();
    first.unmount();
    const second = render(<HudBoot />);
    expect(second.container.firstChild).toBeNull();
  });

  it("does not play with reduced motion, and leaves its timer behind when it goes early", () => {
    reduced(true);
    expect(render(<HudBoot />).container.firstChild).toBeNull();
    reduced(false);
    window.sessionStorage.clear();
    const cleared = vi.spyOn(globalThis, "clearTimeout");
    const { unmount } = render(<HudBoot />);
    const before = cleared.mock.calls.length;
    unmount();
    expect(cleared.mock.calls.length).toBeGreaterThan(before);
  });
});

describe("riseIn", () => {
  it("staggers by place, up to the tenth, and is off with reduced motion", () => {
    expect(riseIn(0).animationDelay).toBe("0ms");
    expect(riseIn(3).animationDelay).toBe("180ms");
    expect(riseIn(40).animationDelay).toBe("600ms");
    expect(riseIn()["@media (prefers-reduced-motion: reduce)"]).toEqual({ animation: "none" });
  });

  it("waits out its delay hidden, and lets go of the element afterwards so a hover style can apply", () => {
    const { animation } = riseIn(2);
    expect(animation).toMatch(/\bbackwards$/);
    expect(animation).not.toMatch(/\b(both|forwards)\b/);
  });
});
