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
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { adminProduct, photo } from "../../testing/fixtures";

const http = vi.hoisted(() => ({
  authedGet: vi.fn(),
  authedPost: vi.fn(),
  authedPatch: vi.fn(),
  authedPut: vi.fn(),
  authedDelete: vi.fn(),
  fetchWithReauth: vi.fn(),
}));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "admin" }, retry: () => {} }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isSwagStoreBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
  authedPost: http.authedPost,
  authedPatch: http.authedPatch,
  authedPut: http.authedPut,
  authedDelete: http.authedDelete,
  fetchWithReauth: http.fetchWithReauth,
}));
vi.mock("../../util/photoResize", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../util/photoResize")>()),
  preparePhoto: async (file: File) => file,
}));

import { HttpError } from "@api/http";
import { FLASH_LONG_MS, FLASH_MS } from "../../components/FlashAlert";
import ProductEditorPage from "./ProductEditorPage";

const originalConfig = window.config;

function backend(product = adminProduct()) {
  http.authedGet.mockImplementation(async (url: string) => {
    if (url === "/admin/categories") return { items: [{ id: "c-apparel", slug: "apparel", name: "Apparel", sort: 1 }] };
    if (url.startsWith("/admin/products?")) return { items: [], total: 0 };
    if (url.endsWith("/removal-impact")) return { openOrders: [], openUnits: 0, carts: 0, cartUnits: 0, pendingAlerts: 0, freeStock: 8 };
    if (url.startsWith("/admin/products/")) return product;
    throw new Error(`unexpected ${url}`);
  });
}

function Where() {
  const { pathname } = useLocation();
  return <output data-testid="where">{pathname}</output>;
}

function renderPage(path = "/people-ops/swag-store/products/p-hoodie") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/people-ops/swag-store/products/new" element={<ProductEditorPage />} />
          <Route path="/people-ops/swag-store/products/:productId" element={<ProductEditorPage />} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const field = (name: string) => screen.getByRole("textbox", { name });
const productReads = () => http.authedGet.mock.calls.filter(([u]) => u === "/admin/products/p-hoodie").length;

beforeEach(() => {
  window.config = { ...(originalConfig ?? {}), ONE_WSO2_PREVIEW_FEATURES: { swagStore: true } } as Window["config"];
  Object.values(http).forEach((f) => f.mockReset());
});

afterEach(() => {
  window.config = originalConfig;
});

describe("a new product", () => {
  it("is created as a draft from the basics, then opens in the editor", async () => {
    backend();
    http.authedPost.mockResolvedValue(adminProduct({ id: "p-new", status: "DRAFT", name: "WSO2 Mug" }));
    renderPage("/people-ops/swag-store/products/new");
    expect(screen.getByRole("heading", { level: 1, name: "New product" })).toBeInTheDocument();
    expect(screen.getByText("Save the draft to add photos.")).toBeInTheDocument();
    await userEvent.type(field("Name"), "WSO2 Mug");
    await userEvent.type(field("Price (O2C)"), "45");
    await userEvent.click(screen.getByRole("button", { name: "Create draft" }));
    expect(http.authedPost).toHaveBeenCalledWith(
      "/admin/products",
      "token",
      expect.objectContaining({ name: "WSO2 Mug", price: 45, restockPolicy: "RESTOCKABLE", maxPerUser: null }),
    );
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/people-ops/swag-store/products/p-new"));
  });

  it("explains a bad price and won't save it", async () => {
    backend();
    renderPage("/people-ops/swag-store/products/new");
    await userEvent.type(field("Name"), "WSO2 Mug");
    await userEvent.type(field("Price (O2C)"), "0");
    expect(screen.getByText("A whole number from 1 to 1,000,000.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create draft" })).toBeDisabled();
  });
});

describe("an existing product", () => {
  it("waits for photos still uploading before it saves", async () => {
    backend();
    let finish!: (r: Response) => void;
    http.fetchWithReauth.mockReturnValue(new Promise<Response>((r) => (finish = r)));
    renderPage();
    const input = (await screen.findByLabelText("Back photo file")) as HTMLInputElement;
    await userEvent.upload(input, new File(["png"], "back.png", { type: "image/png" }));
    expect(await screen.findByRole("button", { name: "Waiting for photos…" })).toBeDisabled();
    finish(new Response(JSON.stringify({ view: "back", path: "products/p-hoodie/back-0a1b2c3d.png", url: null }), { status: 201 }));
    expect(await screen.findByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("says Saved. only while nothing has changed since", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct());
    http.fetchWithReauth.mockResolvedValue(
      new Response(JSON.stringify({ view: "back", path: "products/p-hoodie/back-0a1b2c3d.png", url: null }), { status: 201 }),
    );
    renderPage();
    await screen.findByRole("textbox", { name: "Price (O2C)" });
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    await userEvent.upload(screen.getByLabelText("Back photo file"), new File(["png"], "back.png", { type: "image/png" }));
    await screen.findByRole("button", { name: "Replace Back photo" });
    expect(screen.queryByText("Saved.")).toBeNull();
  });

  it("saves uploaded photos with the rest of the form", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct());
    const path = "products/p-hoodie/back-0a1b2c3d.png";
    http.fetchWithReauth.mockResolvedValue(new Response(JSON.stringify({ view: "back", path, url: null }), { status: 201 }));
    renderPage();
    const input = (await screen.findByLabelText("Back photo file")) as HTMLInputElement;
    await userEvent.upload(input, new File(["png"], "back.png", { type: "image/png" }));
    await screen.findByRole("button", { name: "Replace Back photo" });
    expect(http.authedPatch).not.toHaveBeenCalled(); // an upload alone changes nothing
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(http.authedPatch).toHaveBeenCalledWith(
      "/admin/products/p-hoodie",
      "token",
      expect.objectContaining({
        images: [
          { view: "front", path: photo("front").path, alt: "Front" },
          { view: "back", path, alt: "" },
        ],
      }),
    );
  });

  it("saves the basics with a PATCH", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct({ price: 95 }));
    renderPage();
    const price = await screen.findByRole("textbox", { name: "Price (O2C)" });
    await userEvent.clear(price);
    await userEvent.type(price, "95");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(http.authedPatch).toHaveBeenCalledWith(
      "/admin/products/p-hoodie",
      "token",
      expect.objectContaining({ name: "WSO2 Hoodie", price: 95, maxPerUser: 2, categoryId: "c-apparel" }),
    );
  });

  it("saves without reading the product again: the answer is the saved product", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct({ price: 95 }));
    renderPage();
    const price = await screen.findByRole("textbox", { name: "Price (O2C)" });
    await userEvent.clear(price);
    await userEvent.type(price, "95");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    expect(productReads()).toBe(1);
  });

  it("fills in the slug the store made, so the next save keeps it", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct());
    renderPage();
    const slug = await screen.findByRole("textbox", { name: "Slug" });
    await userEvent.clear(slug);
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/products/p-hoodie", "token", expect.not.objectContaining({ slug: expect.anything() }));
    await waitFor(() => expect(field("Slug")).toHaveValue("wso2-hoodie"));
    expect(screen.getByText("Saved.")).toBeInTheDocument();
  });

  it("says Saved. only until the form changes again", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct());
    renderPage();
    await screen.findByRole("textbox", { name: "Name" });
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
    await userEvent.type(field("Name"), "!");
    expect(screen.queryByText("Saved.")).toBeNull();
  });

  it("names a saved alternative that is no longer on sale, never by its id", async () => {
    backend(adminProduct({ alternatives: ["p-gone"] }));
    renderPage();
    const select = await screen.findByRole("combobox", { name: "Alternatives" });
    expect(select).toHaveTextContent("Not on sale");
    expect(select).not.toHaveTextContent("p-gone");
  });

  it("deletes a draft and goes back to the Drafts tab", async () => {
    backend(adminProduct({ status: "DRAFT", publishedAt: null }));
    http.authedDelete.mockImplementation(async () => {
      http.authedGet.mockImplementation(async (url: string) => {
        if (url === "/admin/products/p-hoodie") throw new HttpError(url, 404, JSON.stringify({ message: "Not found." }));
        if (url === "/admin/categories") return { items: [] };
        return { items: [], total: 0 };
      });
    });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Delete draft" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, delete" }));
    expect(http.authedDelete).toHaveBeenCalledWith("/admin/products/p-hoodie", "token");
    await waitFor(() => expect(screen.getByTestId("where")).toHaveTextContent("/people-ops/swag-store/products/draft"));
    // Reading the deleted product again would 404 and swap the editor out before the navigation runs.
    expect(productReads()).toBe(1);
  });

  it("removes an active product from the store, from the editor", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct({ status: "REMOVED", removedAt: "2026-11-15T08:00:00Z" }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Remove from store" }));
    const dialog = screen.getByRole("dialog", { name: "Remove WSO2 Hoodie from the store?" });
    await within(dialog).findByText(/No open orders/);
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove from store" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/products/p-hoodie", "token", { status: "REMOVED" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("publishes a draft", async () => {
    backend(adminProduct({ status: "DRAFT", publishedAt: null }));
    http.authedPatch.mockResolvedValue(adminProduct());
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: "Publish" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/products/p-hoodie", "token", { status: "ACTIVE" });
  });

  it("holds Publish while the basics have unsaved changes, so what goes live is what was saved", async () => {
    const draft = adminProduct({ status: "DRAFT", publishedAt: null });
    backend(draft);
    http.authedPatch.mockResolvedValue({ ...draft, name: "WSO2 Hoodie!" });
    renderPage();
    const publish = await screen.findByRole("button", { name: "Publish" });
    expect(publish).toBeEnabled();
    await userEvent.type(field("Name"), "!");
    expect(publish).toBeDisabled();
    expect(screen.getByText("Save the basics first.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(publish).toBeEnabled());
    expect(screen.queryByText("Save the basics first.")).toBeNull();
  });

  it("keeps the variants table's hidden Actions heading 1px wide, so it can't widen the table", async () => {
    backend();
    renderPage();
    await screen.findByRole("table", { name: "Variants" });
    expect(getComputedStyle(screen.getByText("Actions")).width).toBe("1px");
  });

  it("restores a removed product, and says when and why it was removed", async () => {
    backend(adminProduct({ status: "REMOVED", removedAt: "2026-11-10T08:00:00Z", removalNote: "Supplier stopped." }));
    http.authedPatch.mockResolvedValue(adminProduct());
    renderPage();
    expect(await screen.findByText(/Supplier stopped\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/products/p-hoodie", "token", { status: "ACTIVE" });
  });

  it("replaces the options, which rebuilds the variants", async () => {
    backend();
    http.authedPut.mockResolvedValue(adminProduct());
    renderPage();
    const options = await screen.findByRole("region", { name: "Options" });
    await userEvent.click(within(options).getByRole("button", { name: "Add a value to Size" }));
    const values = within(options).getAllByRole("textbox", { name: /^Size value/ });
    await userEvent.type(values[values.length - 1], "L");
    await userEvent.click(within(options).getByRole("button", { name: "Save options" }));
    expect(http.authedPut).toHaveBeenCalledWith("/admin/products/p-hoodie/options", "token", {
      options: [{ name: "Size", values: [{ value: "S" }, { value: "M" }, { value: "L" }] }],
    });
    expect(await screen.findByText(/Options saved/)).toBeInTheDocument();
  });

  it("gives the values of an option named like a colour a swatch, picked with the colour picker", async () => {
    // jsdom has no colour picker to open.
    const showPicker = vi.fn();
    Object.defineProperty(HTMLInputElement.prototype, "showPicker", { configurable: true, value: showPicker });
    try {
      backend();
      http.authedPut.mockResolvedValue(adminProduct());
      renderPage();
      const options = await screen.findByRole("region", { name: "Options" });
      expect(within(options).queryByRole("button", { name: /^Add a swatch/ })).not.toBeInTheDocument();

      await userEvent.click(within(options).getByRole("button", { name: "Add option" }));
      const names = within(options).getAllByRole("textbox", { name: "Option name" });
      await userEvent.type(names[names.length - 1], "Colour");
      await userEvent.type(within(options).getByRole("textbox", { name: "Colour value 1" }), "Navy");
      await userEvent.click(within(options).getByRole("button", { name: "Add a swatch for Navy" }));
      expect(showPicker).toHaveBeenCalledTimes(1);
      // Until a colour is picked there is no swatch, so a dismissed picker adds none.
      expect(within(options).getByRole("button", { name: "Add a swatch for Navy" })).toBeInTheDocument();
      expect(within(options).queryByText("#000000")).not.toBeInTheDocument();
      const swatch = within(options).getByLabelText("Swatch for Navy");
      fireEvent.change(swatch, { target: { value: "#1a2b3c" } });
      expect(within(options).getByText("#1A2B3C")).toBeInTheDocument();
      expect(within(options).queryByRole("button", { name: "Add a swatch for Navy" })).not.toBeInTheDocument();
      // The same input is now the visible swatch, and focus moved to it from the button it replaced.
      expect(within(options).getByLabelText("Swatch for Navy")).toBe(swatch);
      expect(swatch).toHaveFocus();

      await userEvent.click(within(options).getByRole("button", { name: "Save options" }));
      expect(http.authedPut).toHaveBeenCalledWith("/admin/products/p-hoodie/options", "token", {
        options: [
          { name: "Size", values: [{ value: "S" }, { value: "M" }] },
          { name: "Colour", values: [{ value: "Navy", swatchHex: "#1A2B3C" }] },
        ],
      });
    } finally {
      delete (HTMLInputElement.prototype as { showPicker?: unknown }).showPicker;
    }
  });

  it("removes a swatch, and keeps one in sight on an option not named like a colour", async () => {
    backend(
      adminProduct({
        options: [
          { name: "Colour", values: [{ id: "black", value: "Black", swatchHex: "#111111" }] },
          { name: "Finish", values: [{ id: "matte", value: "Matte", swatchHex: "#222222" }] },
        ],
      }),
    );
    http.authedPut.mockResolvedValue(adminProduct());
    renderPage();
    const options = await screen.findByRole("region", { name: "Options" });
    expect(within(options).getByLabelText("Swatch for Matte")).toHaveValue("#222222");

    await userEvent.click(within(options).getByRole("button", { name: "Remove the swatch for Black" }));
    // Focus moves from the removed button to the one that replaced it.
    expect(within(options).getByRole("button", { name: "Add a swatch for Black" })).toHaveFocus();
    await userEvent.click(within(options).getByRole("button", { name: "Remove the swatch for Matte" }));
    // Finish isn't named like a colour, so with its last swatch gone the field goes too, and focus moves to the value.
    expect(within(options).queryByRole("button", { name: "Add a swatch for Matte" })).not.toBeInTheDocument();
    expect(within(options).getByRole("textbox", { name: "Finish value 1" })).toHaveFocus();

    await userEvent.click(within(options).getByRole("button", { name: "Save options" }));
    expect(http.authedPut).toHaveBeenCalledWith("/admin/products/p-hoodie/options", "token", {
      options: [
        { name: "Colour", values: [{ value: "Black" }] },
        { name: "Finish", values: [{ value: "Matte" }] },
      ],
    });
  });

  it("gives each options save its notice's full time, even when nothing changed in between", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      backend();
      http.authedPut.mockResolvedValue(adminProduct());
      renderPage();
      const options = await screen.findByRole("region", { name: "Options" });
      const notice = /Options saved/;
      await userEvent.click(within(options).getByRole("button", { name: "Save options" }));
      expect(await screen.findByText(notice)).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(FLASH_MS - 500);
      });
      await userEvent.click(within(options).getByRole("button", { name: "Save options" }));
      await waitFor(() => expect(http.authedPut).toHaveBeenCalledTimes(2));
      // Past the first save's end, the second save's notice is still up.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(screen.getByText(notice)).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(FLASH_MS);
      });
      expect(screen.queryByText(notice)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("says what saving options does to the variants already there", async () => {
    backend();
    renderPage();
    const options = await screen.findByRole("region", { name: "Options" });
    expect(within(options).getByText(/keeps its SKU, price change and stock/)).toBeInTheDocument();
  });

  it("won't write off more than open orders leave free, or take a count below what they hold", async () => {
    backend();
    renderPage();
    const row = await screen.findByRole("row", { name: /HOODIE-S/ });
    await userEvent.click(within(row).getByRole("button", { name: "Stock for HOODIE-S" }));
    const dialog = screen.getByRole("dialog", { name: "Stock for HOODIE-S" });
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Reason" }));
    await userEvent.click(screen.getByRole("option", { name: "Write off" }));
    const quantity = within(dialog).getByRole("spinbutton", { name: "Quantity" });
    await userEvent.type(quantity, "9");
    expect(within(dialog).getByText("Open orders hold 2, so at most 8 can go.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole("combobox", { name: "Reason" }));
    await userEvent.click(screen.getByRole("option", { name: "Adjust" }));
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "-9");
    expect(within(dialog).getByText("Open orders hold 2, so at most 8 can go.")).toBeInTheDocument();
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "-8");
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("takes whole numbers only for stock", async () => {
    backend();
    renderPage();
    const row = await screen.findByRole("row", { name: /HOODIE-M/ });
    await userEvent.click(within(row).getByRole("button", { name: "Stock for HOODIE-M" }));
    const dialog = screen.getByRole("dialog", { name: "Stock for HOODIE-M" });
    // Typed one key at a time, jsdom drops the "1e"; a browser keeps "1e3" and Number() reads it as 1000.
    fireEvent.change(within(dialog).getByRole("spinbutton", { name: "Quantity" }), { target: { value: "1e3" } });
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("shows what an option costs, and won't let it cost less than 1 coin", async () => {
    backend();
    renderPage();
    const row = await screen.findByRole("row", { name: /HOODIE-M/ });
    await userEvent.click(within(row).getByRole("button", { name: "Edit HOODIE-M" }));
    const dialog = screen.getByRole("dialog", { name: "Edit HOODIE-M" });
    expect(within(dialog).getByText(/This option costs 95 O2C/)).toBeInTheDocument();
    const delta = within(dialog).getByRole("textbox", { name: "Price change (O2C)" });
    await userEvent.clear(delta);
    await userEvent.type(delta, "-90");
    expect(within(dialog).getByText("Every option must cost at least 1 O2C.")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("receives stock for one variant, and says how many people were told", async () => {
    backend();
    http.authedPost.mockResolvedValue({ onHand: 5, reserved: 0, free: 5, notified: 3 });
    renderPage();
    const row = await screen.findByRole("row", { name: /HOODIE-M/ });
    await userEvent.click(within(row).getByRole("button", { name: "Stock for HOODIE-M" }));
    const dialog = screen.getByRole("dialog", { name: "Stock for HOODIE-M" });
    await userEvent.type(within(dialog).getByRole("spinbutton", { name: "Quantity" }), "5");
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Note (optional)" }), "Delivery 12");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(http.authedPost).toHaveBeenCalledWith("/admin/variants/v-m/stock-movements", "token", {
      delta: 5,
      reason: "RECEIVE",
      note: "Delivery 12",
    });
    expect(await screen.findByText("Stock saved. 3 people waiting for it were emailed.")).toBeInTheDocument();
  });

  it("gives each stock save its notice's full time, even when the message is the same", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      backend();
      http.authedPost.mockResolvedValue({ onHand: 5, reserved: 0, free: 5, notified: 3 });
      renderPage();
      const receive = async () => {
        const row = await screen.findByRole("row", { name: /HOODIE-M/ });
        await userEvent.click(within(row).getByRole("button", { name: "Stock for HOODIE-M" }));
        const dialog = screen.getByRole("dialog", { name: "Stock for HOODIE-M" });
        await userEvent.type(within(dialog).getByRole("spinbutton", { name: "Quantity" }), "5");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      };
      const notice = "Stock saved. 3 people waiting for it were emailed.";
      await receive();
      expect(await screen.findByText(notice)).toBeInTheDocument();
      // The long time, not the 2 s default: there is more to read.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(FLASH_LONG_MS - 500);
      });
      expect(screen.getByText(notice)).toBeInTheDocument();
      await receive();
      // Past the first save's end, the second save's notice is still up.
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(screen.getByText(notice)).toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(FLASH_LONG_MS);
      });
      expect(screen.queryByText(notice)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("edits a variant's SKU, price change and restock date", async () => {
    backend();
    http.authedPatch.mockResolvedValue(adminProduct());
    renderPage();
    const row = await screen.findByRole("row", { name: /HOODIE-M/ });
    await userEvent.click(within(row).getByRole("button", { name: "Edit HOODIE-M" }));
    const dialog = screen.getByRole("dialog", { name: "Edit HOODIE-M" });
    const eta = within(dialog).getByLabelText("Restock date");
    await userEvent.type(eta, "2026-12-12");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(http.authedPatch).toHaveBeenCalledWith("/admin/products/p-hoodie/variants/v-m", "token", {
      sku: "HOODIE-M",
      priceDelta: 5,
      active: true,
      restockEta: "2026-12-12",
    });
  });
});
