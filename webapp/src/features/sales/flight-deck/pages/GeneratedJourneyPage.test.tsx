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
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";

vi.setConfig({ testTimeout: 30_000 });

const mocks = vi.hoisted(() => {
  const noop = () => ({ mutateAsync: vi.fn(), isPending: false });
  const state = {
    gate: { isAdmin: false, isResolving: false } as { isAdmin: boolean; isResolving: boolean; isError?: boolean; retry?: () => void },
    basis: { configured: true, subState: { status: "ready" } as { status: string } },
    retryIdentity: vi.fn(),
    seller: {} as Record<string, unknown>,
    admin: {} as Record<string, unknown>,
    sellerIds: [] as unknown[],
    adminCalls: [] as unknown[][],
    add: vi.fn(),
    reorder: vi.fn(),
    reorderPending: false,
    tracked: [] as unknown[],
    routes: {} as Record<string, unknown>,
    noop,
  };
  return state;
});
vi.mock("../api/usePageTimeTracker", () => ({ usePageTimeTracker: (route: unknown) => mocks.tracked.push(route) }));
vi.mock("../admin/useFlightDeckAdminGate", () => ({ useFlightDeckAdminGate: () => mocks.gate }));
vi.mock("../api/useFlightDeckHome", () => ({ useFlightDeckBasis: () => ({ ...mocks.basis, retryIdentity: mocks.retryIdentity }) }));
vi.mock("../journeyGen/useJourney", () => ({
  useJourney: (id: unknown) => { mocks.sellerIds.push(id); return mocks.seller; },
  useAdminJourney: (id: unknown, enabled: unknown) => { mocks.adminCalls.push([id, enabled]); return mocks.admin; },
  useAddJourneySection: () => ({ mutateAsync: mocks.add, isPending: false }),
  useReorderJourneySections: () => ({ mutateAsync: mocks.reorder, isPending: mocks.reorderPending }),
  useUpdateJourneySection: mocks.noop,
  useUndoJourneySection: mocks.noop,
  useEditJourneyDraft: mocks.noop,
  useSaveJourneyMedia: mocks.noop,
  useSetJourneyContents: mocks.noop,
  useGenerateJourneySection: mocks.noop,
  usePublishJourneySection: mocks.noop,
  useUnpublishJourneySection: mocks.noop,
  useDeleteJourneySection: mocks.noop,
}));
vi.mock("../api/useFlightDeckPages", () => ({ useRoutes: () => mocks.routes }));
vi.mock("../admin/useAdminContent", () => ({ useAdminContentPicker: () => ({ data: { pages: [{ items: [], total: 0 }] }, isError: false, hasNextPage: false }) }));

import { HttpError } from "@api/http";
import GeneratedJourneyPage from "./GeneratedJourneyPage";
import { readAdminJourney, readSellerJourney } from "../journeyGen/journeyTypes";

const text = (heading: string) => ({ type: "text", heading, paragraphs: ["Body"], paragraphSources: [[1]] });
const sources = [{ contentId: "12", title: "Guide", truncated: false }];
const published = (sectionId: number, title: string, heading = `${title} block`) => ({ sectionId, title, blocks: [text(heading)], sources });
const sellerData = (stages: unknown[]) => readSellerJourney({ routeId: 3, name: "Choreo", stages });
const adminSection = (sectionId: number, stage: string, title: string, sortOrder = 0, over: Record<string, unknown> = {}) => ({ sectionId, stage, title, sortOrder, contents: [{ contentId: 12, title: "Guide" }], status: "published", outOfDate: false, linksChanged: false, draft: null, published: { blocks: [text(`${title} block`)], sources, publishedBy: "a@x.com", publishedAt: "2026-12-08 10:00:00" }, ...over });
const adminData = (sections: unknown[]) => readAdminJourney({ routeId: 3, productName: "Choreo", sections });
const ok = (data: unknown) => ({ data, isPending: false, isError: false, refetch: vi.fn() });

// The Products page, with the product the journey is of (page 3, "/products/choreo") and another one.
const PRODUCTS_TREE = [{ routeId: 1, path: "/products", menuItem: "Products", routeOrder: 1, children: [
  { routeId: 3, path: "/products/choreo", menuItem: "Choreo", routeOrder: 1, children: [] },
  { routeId: 4, path: "/products/api-platform", menuItem: "API Platform", routeOrder: 2, children: [] },
] }];

const WHERE = "/sales/flight-deck/journeys";
function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}
const open = (address = `${WHERE}/choreo`) =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path={`${WHERE}/:product`} element={<GeneratedJourneyPage />} />
        <Route path={`${WHERE}/:product/:stage`} element={<GeneratedJourneyPage />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => {
  mocks.gate = { isAdmin: false, isResolving: false };
  mocks.basis = { configured: true, subState: { status: "ready" } };
  mocks.sellerIds = [];
  mocks.adminCalls = [];
  mocks.tracked = [];
  mocks.routes = ok(PRODUCTS_TREE);
  mocks.reorderPending = false;
  mocks.retryIdentity.mockReset();
  mocks.add.mockReset();
  mocks.reorder.mockReset();
  mocks.add.mockResolvedValue(undefined);
  mocks.reorder.mockResolvedValue(undefined);
  mocks.seller = ok(sellerData([{ stage: "product", sections: [published(1, "What it is"), published(2, "Six slides")] }, { stage: "pricing", sections: [published(3, "How pricing works")] }]));
  mocks.admin = ok(adminData([adminSection(1, "product", "What it is", 0), adminSection(2, "product", "Six slides", 1), adminSection(3, "problems", "Why care")]));
});

describe("the journey as a seller reads it", () => {
  it("shows the product, the nine stages with their counts, and the first stage that has sections", () => {
    open();
    expect(screen.getByRole("heading", { name: "Choreo", level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(9);
    expect(screen.getByRole("tab", { name: /Product overview/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("2 sections")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What it is", level: 3 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Six slides", level: 3 })).toBeInTheDocument();
    expect(screen.getByText("What it is block")).toBeInTheDocument();
    expect(screen.getAllByRole("region", { name: "Sources of this section" })).toHaveLength(2);
  });

  it("starts at a later stage when the first ones have nothing", () => {
    mocks.seller = ok(sellerData([{ stage: "pricing", sections: [published(3, "How pricing works")] }]));
    open();
    expect(screen.getByRole("tab", { name: /Pricing/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "How pricing works", level: 3 })).toBeInTheDocument();
  });

  it("shows another stage when it is chosen, and says when a stage has no sections yet", async () => {
    open();
    await userEvent.click(screen.getByRole("tab", { name: /Pricing/ }));
    expect(screen.getByRole("heading", { name: "How pricing works", level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "What it is", level: 3 })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /Battlecards/ }));
    expect(screen.getByText("This stage has no sections yet.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Battlecards", level: 2 })).toBeInTheDocument();
  });

  it("offers no admin controls, and reads only the published journey", () => {
    open();
    for (const name of [/Add a section/, /Write with AI/, /Publish for sellers/, /Rename/, /Delete/]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(screen.queryByText(/Add sections to a stage/)).not.toBeInTheDocument();
    expect(mocks.sellerIds.at(-1)).toBe(3);
    expect(mocks.adminCalls.at(-1)).toEqual([3, false]);
  });

  it("counts time on the journey, by its address, whatever the stage", async () => {
    open();
    expect(mocks.tracked.at(-1)).toBe("/sales/flight-deck/journeys/choreo");
    await userEvent.click(screen.getByRole("tab", { name: /Pricing/ }));
    expect(mocks.tracked.at(-1)).toBe("/sales/flight-deck/journeys/choreo");
  });

  it("opens the stage named in the address", () => {
    open(`${WHERE}/choreo/pricing`);
    expect(screen.getByRole("tab", { name: /Pricing/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("heading", { name: "How pricing works", level: 3 })).toBeInTheDocument();
  });

  it("starts at the first stage with sections when the stage in the address is not one", () => {
    open(`${WHERE}/choreo/nonsense`);
    expect(screen.getByRole("tab", { name: /Product overview/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByTestId("where")).toHaveTextContent(`${WHERE}/choreo/nonsense`);
  });

  it("puts the stage chosen in the address, so a refresh or a shared link keeps it", async () => {
    open();
    expect(screen.getByTestId("where")).toHaveTextContent(`${WHERE}/choreo`);
    await userEvent.click(screen.getByRole("tab", { name: /Pricing/ }));
    expect(screen.getByTestId("where")).toHaveTextContent(`${WHERE}/choreo/pricing`);
    await userEvent.click(screen.getByRole("tab", { name: /Battlecards/ }));
    expect(screen.getByTestId("where")).toHaveTextContent(`${WHERE}/choreo/battlecards`);
  });

  it("finds the product by the name of its page, without caring about case", () => {
    open(`${WHERE}/Choreo`);
    expect(screen.getByRole("heading", { name: "Choreo", level: 1 })).toBeInTheDocument();
    expect(mocks.sellerIds.at(-1)).toBe(3);
  });

  it("sends an older address with the page's number on to the new one, keeping the stage", async () => {
    open(`${WHERE}/3/pricing`);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(`${WHERE}/choreo/pricing`));
    expect(screen.getByRole("tab", { name: /Pricing/ })).toHaveAttribute("aria-selected", "true");
  });

  it("sends the older address of a journey with no stage to the product's address", async () => {
    open(`${WHERE}/3`);
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent(`${WHERE}/choreo`));
    expect(screen.getByTestId("where")).not.toHaveTextContent("/3");
  });

  it("has a way back to the list", () => {
    open();
    expect(screen.getByRole("link", { name: "All journeys" })).toHaveAttribute("href", "/sales/flight-deck/journeys");
  });
});

describe("a journey that can't be shown", () => {
  it("waits for the answer", () => {
    mocks.seller = { data: undefined, isPending: true, isError: false, refetch: vi.fn() };
    open();
    expect(screen.getByLabelText("Loading the journey")).toBeInTheDocument();
    expect(mocks.tracked.at(-1)).toBeNull();
  });

  it("waits while it is not known whether the person is an admin, and reads nothing yet", () => {
    mocks.gate = { isAdmin: false, isResolving: true };
    open();
    expect(screen.getByLabelText("Loading the journey")).toBeInTheDocument();
    expect(mocks.sellerIds.at(-1)).toBeNull();
  });

  it("says so, with a retry, when the access check fails, and reads no journey meanwhile", async () => {
    const retry = vi.fn();
    mocks.gate = { isAdmin: false, isResolving: false, isError: true, retry };
    open();
    expect(screen.getByText("Couldn't check your access, so the journey can't load yet.")).toBeInTheDocument();
    expect(mocks.sellerIds.at(-1)).toBeNull();
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalled();
  });

  it("offers a retry when it can't load", async () => {
    const refetch = vi.fn();
    mocks.seller = { data: undefined, isPending: false, isError: true, refetch };
    open();
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByText("Couldn't load this journey.")).toBeInTheDocument();
  });

  it("says so when there is no such product, or it is not open to the person", () => {
    mocks.seller = ok(null);
    open();
    expect(screen.getByRole("heading", { name: "Journey not available" })).toBeInTheDocument();
    expect(screen.getByText("This product has no journey, or it isn't open to you.")).toBeInTheDocument();
  });

  it.each(["abc", "0", "1.5", "-2", "99", "products"])("says an address like %s is not a journey, and asks for nothing", (name) => {
    open(`${WHERE}/${name}`);
    expect(screen.getByText("That address isn't a Sales Journey.")).toBeInTheDocument();
    expect(mocks.sellerIds.at(-1)).toBeNull();
    expect(mocks.adminCalls.at(-1)?.[0]).toBeNull();
  });

  it("waits for the list of pages before saying anything about the address", () => {
    mocks.routes = { data: undefined, isPending: true, isError: false, refetch: vi.fn() };
    open();
    expect(screen.getByLabelText("Loading the journey")).toBeInTheDocument();
    expect(screen.queryByText("That address isn't a Sales Journey.")).not.toBeInTheDocument();
    expect(mocks.sellerIds.at(-1)).toBeNull();
  });

  it("offers a retry when the list of pages can't load", async () => {
    const refetch = vi.fn();
    mocks.routes = { data: undefined, isPending: false, isError: true, refetch };
    open();
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalled();
  });

  it("says Flight Deck is not connected", () => {
    mocks.basis = { configured: false, subState: { status: "ready" } };
    open();
    expect(screen.getByText(/Flight Deck isn't connected yet/)).toBeInTheDocument();
  });

  it("offers a retry when who the person is can't be worked out", async () => {
    mocks.basis = { configured: true, subState: { status: "error" } };
    open();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.retryIdentity).toHaveBeenCalled();
  });
});

describe("the journey as an admin edits it", () => {
  beforeEach(() => { mocks.gate = { isAdmin: true, isResolving: false }; });

  it("reads the whole journey, not the published one, and says what an admin can do", () => {
    open();
    expect(mocks.adminCalls.at(-1)).toEqual([3, true]);
    expect(mocks.sellerIds.at(-1)).toBeNull();
    expect(screen.getByText(/Add sections to a stage/)).toBeInTheDocument();
    expect(screen.getAllByTestId("journey-admin-section")).toHaveLength(2);
  });

  it("counts every section of a stage, drafts and empty ones too", () => {
    mocks.admin = ok(adminData([adminSection(1, "product", "A", 0, { status: "empty", published: null }), adminSection(2, "product", "B", 1, { status: "draft", published: null, draft: { blocks: [text("d")], sources, generatedBy: "a", generatedAt: "2026-12-08 10:00:00" } })]));
    open();
    expect(screen.getByLabelText("2 sections")).toBeInTheDocument();
  });

  it("shows an empty stage with a way to add the first section", async () => {
    open();
    await userEvent.click(screen.getByRole("tab", { name: /Battlecards/ }));
    expect(screen.getByText("This stage has no sections yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add a section" })).toBeEnabled();
  });

  it("adds a section to the stage that is open, with the title typed, and says so", async () => {
    open();
    await userEvent.click(screen.getByRole("tab", { name: /Pricing/ }));
    await userEvent.click(screen.getByRole("button", { name: "Add a section" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Add a section to Pricing");
    await userEvent.type(screen.getByLabelText("Section title"), "  How pricing works ");
    await userEvent.click(screen.getByRole("button", { name: "Add section" }));
    expect(mocks.add).toHaveBeenCalledWith({ routeId: 3, stage: "pricing", title: "How pricing works", format: "text", prompt: "", showSources: true });
    expect(await screen.findByText("Section added. Choose the contents it is written from.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps the dialog open with the reason when the section is refused", async () => {
    mocks.add.mockRejectedValue(new HttpError("https://x", 400, JSON.stringify({ message: "A stage can have 20 sections at most." })));
    open();
    await userEvent.click(screen.getByRole("button", { name: "Add a section" }));
    await userEvent.type(screen.getByLabelText("Section title"), "More");
    await userEvent.click(screen.getByRole("button", { name: "Add section" }));
    expect(await screen.findByText("A stage can have 20 sections at most.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("can't add a twenty-first section", () => {
    mocks.admin = ok(adminData(Array.from({ length: 20 }, (_, i) => adminSection(i + 1, "product", `Section ${i + 1}`, i))));
    open();
    expect(screen.getByRole("button", { name: "Add a section" })).toBeDisabled();
    expect(screen.getByText("A stage can have 20 sections at most.")).toBeInTheDocument();
  });

  it("moves a section down by sending the stage's new order", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Move What it is down" }));
    expect(mocks.reorder).toHaveBeenCalledWith({ routeId: 3, stage: "product", sectionIds: [2, 1] });
  });

  it("moves a section up", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Move Six slides up" }));
    expect(mocks.reorder).toHaveBeenCalledWith({ routeId: 3, stage: "product", sectionIds: [2, 1] });
  });

  it("can't move the first section up or the last one down", () => {
    open();
    expect(screen.getByRole("button", { name: "Move What it is up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Six slides down" })).toBeDisabled();
  });

  it("puts a section in its place by its order number, not by the order the server listed them", () => {
    mocks.admin = ok(adminData([adminSection(2, "product", "Second", 1), adminSection(1, "product", "First", 0)]));
    open();
    expect(screen.getAllByTestId("journey-admin-section").map((s) => s.getAttribute("aria-label"))).toEqual(["First", "Second"]);
  });

  it("says why when the order can't be changed", async () => {
    mocks.reorder.mockRejectedValue(new Error("down"));
    open();
    await userEvent.click(screen.getByRole("button", { name: "Move What it is down" }));
    expect(await screen.findByText("Couldn't change the order. Try again.")).toBeInTheDocument();
  });

  it("turns every move off while the order is being saved", () => {
    mocks.reorderPending = true;
    open();
    for (const b of screen.getAllByRole("button", { name: /^Move / })) expect(b).toBeDisabled();
  });

  it("says there is no journey when the server has none for the product", () => {
    mocks.admin = ok(null);
    open();
    expect(screen.getByRole("heading", { name: "Journey not available" })).toBeInTheDocument();
  });

  it("counts time on the journey once it is shown", () => {
    open();
    expect(mocks.tracked.at(-1)).toBe("/sales/flight-deck/journeys/choreo");
  });
});
