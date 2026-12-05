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
import { HttpError } from "@api/http";
import { serverReason } from "./serverReason";

describe("serverReason", () => {
  it("shows a plain sentence the backend wrote when it refuses what was sent", () => {
    expect(serverReason(new HttpError("u", 400, "A Google Doc link is required for this content type"), "fallback")).toBe("A Google Doc link is required for this content type");
  });

  it("never shows a plain-text body from a server fault, which can name internal things", () => {
    expect(serverReason(new HttpError("u", 500, "SQL relation internal_accounts does not exist"), "fallback")).toBe("fallback");
    expect(serverReason(new HttpError("u", 503, "Service unavailable"), "fallback")).toBe("fallback");
  });

  it("still reads a JSON message from a server fault, which the backend wrote for the person", () => {
    expect(serverReason(new HttpError("u", 500, JSON.stringify({ message: "Try again in a moment." })), "fallback")).toBe("Try again in a moment.");
  });

  it("shows a message from a JSON body, or a JSON string", () => {
    expect(serverReason(new HttpError("u", 400, JSON.stringify({ message: "Nope." })), "fallback")).toBe("Nope.");
    expect(serverReason(new HttpError("u", 400, JSON.stringify("Quoted sentence.")), "fallback")).toBe("Quoted sentence.");
  });

  it("uses the fallback for anything long, multi-line, a web page, empty, or not from the backend", () => {
    expect(serverReason(new HttpError("u", 500, "x".repeat(300)), "fallback")).toBe("fallback");
    expect(serverReason(new HttpError("u", 500, "line one\nline two"), "fallback")).toBe("fallback");
    expect(serverReason(new HttpError("u", 502, "<html>Bad gateway</html>"), "fallback")).toBe("fallback");
    expect(serverReason(new HttpError("u", 500, ""), "fallback")).toBe("fallback");
    expect(serverReason(new Error("boom"), "fallback")).toBe("fallback");
    expect(serverReason(undefined, "fallback")).toBe("fallback");
  });

  it("puts a status the caller understands in the caller's words, even when the backend sent no words, or other words", () => {
    const words = { 409: "That is already there." };
    expect(serverReason(new HttpError("u", 409, ""), "fallback", words)).toBe("That is already there.");
    expect(serverReason(new HttpError("u", 409, JSON.stringify({ message: "Content already exists in this section." })), "fallback", words)).toBe("That is already there.");
  });

  it("leaves every other status as it was", () => {
    const words = { 409: "That is already there." };
    expect(serverReason(new HttpError("u", 400, JSON.stringify({ message: "Bad link" })), "fallback", words)).toBe("Bad link");
    expect(serverReason(new HttpError("u", 500, ""), "fallback", words)).toBe("fallback");
    expect(serverReason(new Error("x"), "fallback", words)).toBe("fallback");
    expect(serverReason(new HttpError("u", 409, ""), "fallback")).toBe("fallback");
  });
});
