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

import { beforeEach, describe, expect, it, vi } from "vitest";

// Whether the playback address has arrived: until it has, the player shows no video.
const playback = { loaded: true };
vi.mock("../api/useSalesData", () => ({
  useRecordingPlayback: () => ({
    data: playback.loaded ? { url: "https://stream.example/42" } : undefined,
    isLoading: !playback.loaded,
    error: null,
    refetch: vi.fn(async () => ({ data: { url: "https://stream.example/42" } })),
  }),
}));

import { createRef } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import RecordingPlayer, { type RecordingPlayerHandle } from "./RecordingPlayer";

// jsdom has no media engine: play() is "not implemented" there and returns nothing.
const play = vi.fn(() => Promise.resolve());

beforeEach(() => {
  play.mockClear();
  playback.loaded = true;
  Object.defineProperty(HTMLMediaElement.prototype, "play", { configurable: true, value: play });
});

describe("RecordingPlayer opening position", () => {
  it("moves to the second it was given once the recording can seek, tells the page, and only once", () => {
    const onTimeUpdate = vi.fn();
    const { container } = render(<RecordingPlayer meetingId={42} startAt={760} onTimeUpdate={onTimeUpdate} />);
    const video = container.querySelector("video") as HTMLVideoElement;

    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(760);
    expect(onTimeUpdate).toHaveBeenCalledWith(760);
    expect(play).toHaveBeenCalledTimes(1);

    // A re-minted URL reloads the element; where playback was is restored, not where it began.
    video.currentTime = 900;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(900);
    expect(onTimeUpdate).toHaveBeenCalledTimes(1);
  });

  it("stays at the start without one, and does not try to play", () => {
    const { container } = render(<RecordingPlayer meetingId={42} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(0);
    expect(play).not.toHaveBeenCalled();
  });

  it("keeps the opening position through a load that fails before any metadata", async () => {
    const { container } = render(<RecordingPlayer meetingId={42} startAt={760} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    // An expired URL fails at once: the time is still 0, and must not replace the 760.
    fireEvent.error(video);
    await Promise.resolve();
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(760);
  });

  it("is not thrown off by a browser that refuses to play", async () => {
    play.mockImplementationOnce(() => Promise.reject(new DOMException("blocked", "NotAllowedError")));
    const { container } = render(<RecordingPlayer meetingId={42} startAt={30} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    fireEvent.loadedMetadata(video);
    await Promise.resolve();
    expect(video.currentTime).toBe(30);
  });
});

describe("RecordingPlayer playing from a moment", () => {
  it("plays from the very start when asked to, though the position is 0", () => {
    const { container } = render(<RecordingPlayer meetingId={42} startAt={0} playOnStart />);
    const video = container.querySelector("video") as HTMLVideoElement;
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("holds a seek asked for before the recording could load, and applies it then", () => {
    playback.loaded = false;
    const handle = createRef<RecordingPlayerHandle>();
    const { container, rerender } = render(<RecordingPlayer meetingId={42} ref={handle} />);
    expect(container.querySelector("video")).toBeNull();
    handle.current?.seekTo(0);

    playback.loaded = true;
    rerender(<RecordingPlayer meetingId={42} ref={handle} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    video.scrollIntoView = vi.fn();
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("applies the latest seek when a second one comes while the metadata is still loading", () => {
    playback.loaded = false;
    const handle = createRef<RecordingPlayerHandle>();
    const onTimeUpdate = vi.fn();
    const { container, rerender } = render(<RecordingPlayer meetingId={42} ref={handle} onTimeUpdate={onTimeUpdate} />);
    handle.current?.seekTo(75);

    playback.loaded = true;
    rerender(<RecordingPlayer meetingId={42} ref={handle} onTimeUpdate={onTimeUpdate} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    video.scrollIntoView = vi.fn();
    // The element is there but has no metadata yet (jsdom's readyState is HAVE_NOTHING).
    handle.current?.seekTo(200);
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(200);
    expect(onTimeUpdate).toHaveBeenCalledWith(200);
    expect(onTimeUpdate).not.toHaveBeenCalledWith(75);
  });

  it("drops a pending position once a seek can apply at once", () => {
    const handle = createRef<RecordingPlayerHandle>();
    const { container } = render(<RecordingPlayer meetingId={42} startAt={75} ref={handle} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(video, "readyState", { configurable: true, value: HTMLMediaElement.HAVE_METADATA });
    video.scrollIntoView = vi.fn();
    handle.current?.seekTo(200);
    expect(video.currentTime).toBe(200);

    // A later reload of the same element must not pull playback back to the old position.
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(200);
  });

  it("brings the player into view for a seek it has to hold while the metadata loads", () => {
    const handle = createRef<RecordingPlayerHandle>();
    const { container } = render(<RecordingPlayer meetingId={42} ref={handle} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    video.scrollIntoView = vi.fn();
    handle.current?.seekTo(120);
    expect(video.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("brings the player into view for a seek held before it mounted, once that seek applies", () => {
    playback.loaded = false;
    const handle = createRef<RecordingPlayerHandle>();
    const { container, rerender } = render(<RecordingPlayer meetingId={42} ref={handle} />);
    handle.current?.seekTo(90);

    playback.loaded = true;
    rerender(<RecordingPlayer meetingId={42} ref={handle} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    video.scrollIntoView = vi.fn();
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(90);
    expect(video.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("scrolls once when a seek held before mount is followed by another while the metadata loads", () => {
    playback.loaded = false;
    const handle = createRef<RecordingPlayerHandle>();
    const { container, rerender } = render(<RecordingPlayer meetingId={42} ref={handle} />);
    handle.current?.seekTo(75);

    playback.loaded = true;
    rerender(<RecordingPlayer meetingId={42} ref={handle} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    video.scrollIntoView = vi.fn();
    handle.current?.seekTo(200);
    expect(video.scrollIntoView).toHaveBeenCalledTimes(1);

    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(200);
    expect(video.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("holds a seek made while the element has failed, and applies it on the renewed load", () => {
    const handle = createRef<RecordingPlayerHandle>();
    const { container } = render(<RecordingPlayer meetingId={42} ref={handle} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    // A fatal error after the metadata: readyState stays high, but nothing can play.
    Object.defineProperty(video, "readyState", { configurable: true, value: HTMLMediaElement.HAVE_METADATA });
    Object.defineProperty(video, "error", { configurable: true, value: { code: 2 } });
    video.scrollIntoView = vi.fn();

    handle.current?.seekTo(200);
    expect(video.currentTime).toBe(0);

    // The renewed address loads: the held moment applies and playback starts there.
    Object.defineProperty(video, "error", { configurable: true, value: null });
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(200);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it("keeps the page's opening position through a failure and Try again", async () => {
    const { container } = render(<RecordingPlayer meetingId={42} startAt={760} />);
    fireEvent.error(container.querySelector("video") as HTMLVideoElement);
    await act(async () => {});
    fireEvent.error(container.querySelector("video") as HTMLVideoElement);
    await act(async () => {});
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    });
    const video = container.querySelector("video") as HTMLVideoElement;
    video.scrollIntoView = vi.fn();
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(760);
    expect(video.scrollIntoView).not.toHaveBeenCalled();
  });

  it("drops a seek made while the error alert shows, so Try again does not play it or scroll", async () => {
    const handle = createRef<RecordingPlayerHandle>();
    const { container } = render(<RecordingPlayer meetingId={42} ref={handle} />);
    // A second failure after the one silent retry shows the alert in place of the player.
    fireEvent.error(container.querySelector("video") as HTMLVideoElement);
    await act(async () => {});
    fireEvent.error(container.querySelector("video") as HTMLVideoElement);
    await act(async () => {});
    expect(container.querySelector("video")).toBeNull();

    handle.current?.seekTo(300);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    });
    const video = container.querySelector("video") as HTMLVideoElement;
    video.scrollIntoView = vi.fn();
    fireEvent.loadedMetadata(video);
    expect(video.currentTime).toBe(0);
    expect(play).not.toHaveBeenCalled();
    expect(video.scrollIntoView).not.toHaveBeenCalled();
  });
});
