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

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("./pages/CcDashboardPage", () => ({ default: () => <h1>Dashboard page</h1> }));
vi.mock("./pages/CcNewTransactionsPage", () => ({ default: () => <h1>Pending Submissions page</h1> }));
vi.mock("./pages/CcPendingPage", () => ({ default: () => <h1>Pending Approvals page</h1> }));
vi.mock("./pages/CcApprovePage", () => ({ default: () => <h1>Approve Submissions page</h1> }));
vi.mock("./pages/CcHistoryPage", () => ({ default: () => <h1>History page</h1> }));
vi.mock("./pages/CcAutofillRulesPage", () => ({ default: () => <h1>Autofill Rules page</h1> }));
vi.mock("./pages/CcAdminPage", () => ({ default: () => <h1>Statement Upload page</h1> }));
vi.mock("./pages/CcSupplierNamesPage", () => ({ default: () => <h1>Supplier Names page</h1> }));

const { ccRoutes } = await import("./routes");

function UrlProbe() {
  return <div data-testid="url">{useLocation().pathname}</div>;
}

function open(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>{ccRoutes}</Routes>
      <UrlProbe />
    </MemoryRouter>,
  );
}

describe("the CC routes", () => {
  it.each([
    ["/finance/cc/dashboard", "Dashboard page"],
    ["/finance/cc/new", "Pending Submissions page"],
    ["/finance/cc/pending", "Pending Approvals page"],
    ["/finance/cc/approve", "Approve Submissions page"],
    ["/finance/cc/history", "History page"],
    ["/finance/cc/autofill-rules", "Autofill Rules page"],
  ])("open %s", async (url, page) => {
    open(url);
    expect(await screen.findByText(page)).toBeInTheDocument();
  });
});

describe("the CC Admin routes", () => {
  it("open Statement Upload at its own path", async () => {
    open("/finance/cc/admin/statement-upload");
    expect(await screen.findByText("Statement Upload page")).toBeInTheDocument();
  });

  it("open Supplier Names at its own path", async () => {
    open("/finance/cc/admin/supplier-names");
    expect(await screen.findByText("Supplier Names page")).toBeInTheDocument();
  });

  it.each(["/finance/cc/admin", "/finance/cc/settings"])("send %s to Statement Upload", async (url) => {
    open(url);
    expect(await screen.findByText("Statement Upload page")).toBeInTheDocument();
    expect(screen.getByTestId("url")).toHaveTextContent("/finance/cc/admin/statement-upload");
  });
});
