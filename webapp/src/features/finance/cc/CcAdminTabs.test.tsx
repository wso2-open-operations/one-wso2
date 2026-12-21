/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { activeItemId } from "@components/side-rail/railActive";
import { findPerspectiveByKey } from "@constants/perspectives";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ccPaths } from "./ccPaths";
import type { CcSupplierMapping } from "./ccTypes";

const mappings = {
  data: undefined as CcSupplierMapping[] | undefined,
  isLoading: false,
};

vi.mock("./useCc", () => ({ useCcSupplierMappings: () => mappings }));

const { default: CcAdminTabs } = await import("./CcAdminTabs");

const mapping = (id: number, supplierName: string | null): CcSupplierMapping => ({
  id,
  matchValue: `MATCH ${id}`,
  supplierName,
  active: supplierName !== null,
});

beforeEach(() => {
  mappings.data = [];
  mappings.isLoading = false;
});

function UrlProbe() {
  return <div data-testid="url">{useLocation().pathname}</div>;
}

function show(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <CcAdminTabs />
      <UrlProbe />
    </MemoryRouter>,
  );
}

describe("the CC Admin tab bar", () => {
  it("marks the tab of the current route", () => {
    show(ccPaths.adminSupplierNames);
    expect(screen.getByRole("tab", { name: "Supplier Names" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Statement Upload" })).toHaveAttribute("aria-selected", "false");
  });

  it("opens a tab's route when it is chosen", async () => {
    show(ccPaths.adminStatementUpload);
    await userEvent.setup().click(screen.getByRole("tab", { name: "Supplier Names" }));
    expect(screen.getByTestId("url")).toHaveTextContent(ccPaths.adminSupplierNames);
    expect(screen.getByRole("tab", { name: "Supplier Names" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("the Supplier Names tab's badge", () => {
  const tab = () => screen.getByRole("tab", { name: /Supplier Names/ });

  it("counts the mappings that need a supplier name", () => {
    mappings.data = [mapping(1, "Contoso"), mapping(2, null), mapping(3, null), mapping(4, null)];
    show(ccPaths.adminStatementUpload);
    expect(tab()).toHaveTextContent("Supplier Names3");
    expect(screen.getByRole("tab", { name: "Statement Upload" })).toHaveTextContent(/^Statement Upload$/);
  });

  it("holds its place while the mappings load", () => {
    mappings.data = undefined;
    mappings.isLoading = true;
    show(ccPaths.adminStatementUpload);
    expect(within(tab()).getByTestId("tab-badge-loading")).toBeInTheDocument();
  });

  it("shows nothing when no mapping needs a supplier name", () => {
    mappings.data = [mapping(1, "Contoso")];
    show(ccPaths.adminStatementUpload);
    expect(tab()).toHaveTextContent(/^Supplier Names$/);
    expect(within(tab()).queryByTestId("tab-badge-loading")).not.toBeInTheDocument();
  });

  it("shows nothing when the mappings fail to load", () => {
    mappings.data = undefined;
    show(ccPaths.adminStatementUpload);
    expect(tab()).toHaveTextContent(/^Supplier Names$/);
  });
});

describe("the Admin rail item", () => {
  const sections = findPerspectiveByKey("finance")?.sections ?? [];
  const lit = (pathname: string) => activeItemId({ sections, pathname, overviewId: "overview" });

  it("stays lit on both tab routes", () => {
    expect(lit(ccPaths.adminStatementUpload)).toBe("cc-admin");
    expect(lit(ccPaths.adminSupplierNames)).toBe("cc-admin");
  });
});
