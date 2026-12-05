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

import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const http = vi.hoisted(() => ({ post: vi.fn(), patch: vi.fn(), del: vi.fn() }));

// The hooks that pull Asgardeo into the module graph are replaced: that package does not resolve under vitest's ESM loader.
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ userSub: "u1", ready: true, configured: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@api/http", async (original) => ({ ...(await original<typeof import("@api/http")>()), authedPost: http.post, authedPatch: http.patch, authedDelete: http.del }));

import { ROOT } from "../api/flightDeckClient";
import { useSaveButtons, useCreatePage, useCreateSection, useCreateTestimonial, useDeletePage, useDeleteSection, useDeleteTestimonial, useUpdatePage, useUpdateSection, useUpdateTestimonial } from "./useStructureAdmin";

const appLikeClient = () => new QueryClient({ defaultOptions: { queries: { refetchOnMount: false, retry: false } } });
const wrapperFor = (client: QueryClient) => ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
const call = <V,>(hook: () => { mutateAsync: (v: V) => Promise<void> }, vars: V) => {
  const { result } = renderHook(hook, { wrapper: wrapperFor(appLikeClient()) });
  return act(async () => {
    await result.current.mutateAsync(vars);
  });
};

describe("what each change sends", () => {
  it("adds, changes and deletes a page", async () => {
    await call(useCreatePage, { parentId: 1, label: "Case Studies" });
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/routes$/), "token", { parentId: 1, label: "Case Studies" });
    await call(useUpdatePage, { routeId: 3, payload: { title: "T" } });
    expect(http.patch).toHaveBeenLastCalledWith(expect.stringMatching(/\/routes\/3$/), "token", { title: "T" });
    await call(useDeletePage, { routeId: 3 });
    expect(http.del).toHaveBeenLastCalledWith(expect.stringMatching(/\/routes\/3$/), "token");
  });

  it("adds, changes and deletes a section", async () => {
    await call(useCreateSection, { routeId: 3, title: "Decks" });
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/sections$/), "token", { routeId: 3, title: "Decks" });
    await call(useUpdateSection, { sectionId: 9, payload: { title: "T" } });
    expect(http.patch).toHaveBeenLastCalledWith(expect.stringMatching(/\/sections\/9$/), "token", { title: "T" });
    await call(useDeleteSection, { sectionId: 9 });
    expect(http.del).toHaveBeenLastCalledWith(expect.stringMatching(/\/sections\/9$/), "token");
  });

  it("adds, changes and deletes a customer", async () => {
    await call(useCreateTestimonial, { name: "Acme" });
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/testimonials$/), "token", { name: "Acme" });
    await call(useUpdateTestimonial, { id: 4, payload: { name: "B" } });
    expect(http.patch).toHaveBeenLastCalledWith(expect.stringMatching(/\/testimonials\/4$/), "token", { name: "B" });
    await call(useDeleteTestimonial, { id: 4 });
    expect(http.del).toHaveBeenLastCalledWith(expect.stringMatching(/\/testimonials\/4$/), "token");
  });
});

describe("after a change", () => {
  it("reads the menu, the pages' sections and the customers again, even where nothing is open", async () => {
    const client = appLikeClient();
    const routes = vi.fn().mockResolvedValue([]);
    const testimonials = vi.fn().mockResolvedValue([]);
    const sections = vi.fn().mockResolvedValue([]);
    await client.fetchQuery({ queryKey: [ROOT, "u1", "routes"], queryFn: routes });
    await client.fetchQuery({ queryKey: [ROOT, "u1", "testimonials"], queryFn: testimonials });
    await client.fetchQuery({ queryKey: [ROOT, "u1", "page-sections", "/products"], queryFn: sections });
    const { result } = renderHook(() => useCreatePage(), { wrapper: wrapperFor(client) });
    await act(async () => {
      await result.current.mutateAsync({ parentId: 1 });
    });
    await waitFor(() => expect(routes).toHaveBeenCalledTimes(2));
    expect(testimonials).toHaveBeenCalledTimes(2);
    expect(sections).toHaveBeenCalledTimes(2);
  });
});

describe("saving a content's buttons", () => {
  const changes = { remove: [4], create: [{ label: "New" }], update: [{ id: 2, payload: { label: "Renamed" } }] };

  it("adds, then changes, then deletes, one after another, each to its own address", async () => {
    const order: string[] = [];
    http.del.mockImplementation(async () => void order.push("delete"));
    http.post.mockImplementation(async () => void order.push("add"));
    http.patch.mockImplementation(async () => void order.push("change"));
    await call(useSaveButtons, changes);
    expect(order).toEqual(["add", "change", "delete"]);
    expect(http.del).toHaveBeenLastCalledWith(expect.stringMatching(/\/custom-buttons\/4$/), "token");
    expect(http.post).toHaveBeenLastCalledWith(expect.stringMatching(/\/custom-buttons$/), "token", { label: "New" });
    // The number in the change address is the button's own id, though the path says "contents".
    expect(http.patch).toHaveBeenLastCalledWith(expect.stringMatching(/\/contents\/2\/custom-buttons$/), "token", { label: "Renamed" });
  });

  it("stops at the first one that fails, leaving the rest unsent, and says so", async () => {
    http.del.mockReset();
    http.post.mockReset();
    http.patch.mockReset();
    http.post.mockRejectedValueOnce(new Error("nope"));
    const { result } = renderHook(useSaveButtons, { wrapper: wrapperFor(appLikeClient()) });
    await expect(act(async () => result.current.mutateAsync(changes))).rejects.toThrow("nope");
    expect(http.patch).not.toHaveBeenCalled();
    expect(http.del).not.toHaveBeenCalled();
  });

  it("deletes nothing when an add or a change is refused, so no button is lost", async () => {
    http.del.mockReset();
    http.post.mockReset();
    http.patch.mockReset();
    http.post.mockResolvedValue(undefined);
    http.patch.mockRejectedValueOnce(new Error("refused"));
    const { result } = renderHook(useSaveButtons, { wrapper: wrapperFor(appLikeClient()) });
    await expect(act(async () => result.current.mutateAsync(changes))).rejects.toThrow("refused");
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(http.del).not.toHaveBeenCalled();
  });

  it("reads the buttons of screens that aren't open again afterwards", async () => {
    http.del.mockReset();
    http.post.mockReset();
    http.patch.mockReset();
    const client = appLikeClient();
    const buttons = vi.fn().mockResolvedValue([]);
    await client.fetchQuery({ queryKey: [ROOT, "u1", "buttons", 5], queryFn: buttons });
    const { result } = renderHook(useSaveButtons, { wrapper: wrapperFor(client) });
    await act(async () => {
      await result.current.mutateAsync({ remove: [], create: [{ label: "x" }], update: [] });
    });
    await waitFor(() => expect(buttons).toHaveBeenCalledTimes(2));
  });
});
