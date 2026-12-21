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
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import CcAdminTabs from "./CcAdminTabs";
import { ccPaths } from "./ccPaths";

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

describe("the Admin rail item", () => {
  const sections = findPerspectiveByKey("finance")?.sections ?? [];
  const lit = (pathname: string) => activeItemId({ sections, pathname, overviewId: "overview" });

  it("stays lit on both tab routes", () => {
    expect(lit(ccPaths.adminStatementUpload)).toBe("cc-admin");
    expect(lit(ccPaths.adminSupplierNames)).toBe("cc-admin");
  });
});
