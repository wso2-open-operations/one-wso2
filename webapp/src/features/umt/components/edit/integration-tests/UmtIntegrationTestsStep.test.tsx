// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License. You may obtain a copy of the License at
//
// http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing,
// software distributed under the License is distributed on an
// "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

// The Integration Tests step lists the Compatible Initial (major) product
// first, then the other products in the order the update holds them. Ignoring
// the major product's test ignores every product's test. A containerized
// update gives each product its own Helm Chart Tag.

import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UmtUpdateProduct, UmtUpdateSummary } from "../../../api/umtUpdates";

const save = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn() }),
}));
vi.mock("../../../api/useUmtIntegrationTests", () => ({
  useUmtSaveIntegrationTests: () => ({ isPending: false, mutateAsync: save }),
}));

const { default: UmtIntegrationTestsStep } = await import("./UmtIntegrationTestsStep");

function product(productId: number, name: string, version: string, type: string): UmtUpdateProduct {
  return { productId, product: { name, version }, type };
}

function renderStep(products: UmtUpdateProduct[]) {
  render(<UmtIntegrationTestsStep id="42" update={{ id: 42, products } as UmtUpdateSummary} />);
}

// The product cards' headings, top to bottom.
const cardHeadings = () => screen.getAllByRole("heading", { level: 6 }).map((heading) => heading.textContent);

describe("product order on the Integration Tests step", () => {
  it("lists the Compatible Initial product first, and the others in their own order", () => {
    renderStep([
      product(1, "wso2si", "1.1.0.69.full", "Primary"),
      product(2, "wso2is", "7.0.0.135.full", "Compatible"),
      product(3, "wso2is", "6.1.0.258.full", "CompatibleInitial"),
    ]);

    expect(cardHeadings()).toEqual(["wso2is - 6.1.0.258.full", "wso2si - 1.1.0.69.full", "wso2is - 7.0.0.135.full"]);
  });

  it("keeps the order when the Compatible Initial product is already first", () => {
    renderStep([
      product(3, "wso2is", "6.1.0.258.full", "CompatibleInitial"),
      product(1, "wso2si", "1.1.0.69.full", "Primary"),
    ]);

    expect(cardHeadings()).toEqual(["wso2is - 6.1.0.258.full", "wso2si - 1.1.0.69.full"]);
  });

  it("keeps the order when no product is Compatible Initial", () => {
    renderStep([
      product(1, "wso2si", "1.1.0.69.full", "Primary"),
      product(2, "wso2is", "7.0.0.135.full", "Compatible"),
    ]);

    expect(cardHeadings()).toEqual(["wso2si - 1.1.0.69.full", "wso2is - 7.0.0.135.full"]);
  });
});

describe("Helm Chart Tags of a containerized update", () => {
  // The second product came in on the way into Staging, without a tag.
  const products: UmtUpdateProduct[] = [
    { ...product(1, "wso2am", "4.2.0.15.full", "CompatibleInitial"), helmChartTag: "4.2.0-15" },
    { ...product(2, "wso2am", "4.3.0.8.full", "Compatible"), helmChartTag: "" },
  ];
  const renderContainerized = () =>
    render(
      <UmtIntegrationTestsStep id="42" update={{ id: 42, products, isContainerizedUpdate: true } as UmtUpdateSummary} />,
    );

  it("are asked for on each product, filled with that product's own tag", () => {
    renderContainerized();

    expect(screen.getAllByLabelText("Helm Chart Tag").map((field) => (field as HTMLInputElement).value)).toEqual([
      "4.2.0-15",
      "",
    ]);
  });

  it("hold Save until every product has one, and save each product's own", async () => {
    save.mockClear();
    renderContainerized();
    const [, missing] = screen.getAllByLabelText("Helm Chart Tag");
    const saveButton = screen.getByRole("button", { name: "Save" });

    await userEvent.type(missing, " ");
    expect(saveButton).toBeDisabled();
    await userEvent.clear(missing);
    await userEvent.type(missing, "4.3.0-8");
    await userEvent.click(saveButton);

    expect(save).toHaveBeenCalledWith([
      expect.objectContaining({ productId: 1, helmChartTag: "4.2.0-15", testPr: "" }),
      expect.objectContaining({ productId: 2, helmChartTag: "4.3.0-8", testPr: "" }),
    ]);
  });
});

// Each product's card, found from its heading.
const card = (heading: string) =>
  screen.getByRole("heading", { level: 6, name: heading }).closest<HTMLElement>(".MuiPaper-root")!;
const ignoreBox = (heading: string) => within(card(heading)).getByRole("checkbox", { name: "Ignore Test" });
const reasonBox = (heading: string) => within(card(heading)).getByRole("textbox", { name: "Ignore Test Reason" });
const testPrBox = (heading: string) => within(card(heading)).getByRole("textbox", { name: "Test PR" });

const MAJOR = "wso2is - 6.1.0.258.full";
const OTHER = "wso2is - 7.0.0.135.full";

function renderMajorAndOther() {
  renderStep([product(2, "wso2is", "7.0.0.135.full", "Compatible"), product(3, "wso2is", "6.1.0.258.full", "CompatibleInitial")]);
}

describe("the major product on the Integration Tests step", () => {
  it("labels the Compatible Initial product as the major product, and the others by their type", () => {
    renderMajorAndOther();

    expect(within(card(MAJOR)).getByText("Major product")).toBeInTheDocument();
    expect(within(card(OTHER)).getByText("Compatible")).toBeInTheDocument();
    expect(within(card(OTHER)).queryByText("Major product")).not.toBeInTheDocument();
  });

  it("ignores every product's test, and locks the others, when the major product's test is ignored", async () => {
    renderMajorAndOther();

    await userEvent.click(ignoreBox(MAJOR));

    expect(ignoreBox(OTHER)).toBeChecked();
    expect(ignoreBox(OTHER)).toBeDisabled();
    expect(within(card(OTHER)).getByRole("textbox", { name: "Test PR" })).toBeDisabled();
  });

  it("copies the major product's reason to every product", async () => {
    renderMajorAndOther();

    await userEvent.click(ignoreBox(MAJOR));
    await userEvent.type(reasonBox(MAJOR), "No test changes");

    expect(reasonBox(OTHER)).toHaveValue("No test changes");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("gives the major product's saved reason to a product saved with no reason", () => {
    renderStep([
      { ...product(2, "wso2is", "7.0.0.135.full", "Compatible"), testPr: "https://github.com/wso2/product-is/pull/2" },
      { ...product(3, "wso2is", "6.1.0.258.full", "CompatibleInitial"), ignoreTestReason: "No test changes" },
    ]);

    expect(reasonBox(OTHER)).toHaveValue("No test changes");
  });

  it("frees the others, still ignored, when the major product's test is no longer ignored", async () => {
    renderMajorAndOther();

    await userEvent.click(ignoreBox(MAJOR));
    await userEvent.click(ignoreBox(MAJOR));

    expect(ignoreBox(MAJOR)).not.toBeChecked();
    expect(ignoreBox(OTHER)).toBeChecked();
    expect(ignoreBox(OTHER)).toBeEnabled();
  });

  it("hides the typed Test PRs while the tests are ignored, and shows them again when they are not", async () => {
    renderMajorAndOther();
    const majorPr = "https://github.com/wso2/product-is/pull/1";
    const otherPr = "https://github.com/wso2/product-is/pull/2";
    await userEvent.type(testPrBox(MAJOR), majorPr);
    await userEvent.type(testPrBox(OTHER), otherPr);

    await userEvent.click(ignoreBox(MAJOR));

    expect(testPrBox(MAJOR)).toHaveValue("");
    expect(testPrBox(OTHER)).toHaveValue("");

    await userEvent.click(ignoreBox(MAJOR));
    await userEvent.click(ignoreBox(OTHER));

    expect(testPrBox(MAJOR)).toHaveValue(majorPr);
    expect(testPrBox(OTHER)).toHaveValue(otherPr);
  });

  it("keeps the other products' Ignore Test to themselves", async () => {
    renderMajorAndOther();

    await userEvent.click(ignoreBox(OTHER));

    expect(ignoreBox(MAJOR)).not.toBeChecked();
    expect(ignoreBox(MAJOR)).toBeEnabled();
  });
});
