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
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = {
  access: ["finance"] as string[],
  userInfoFails: false,
  refetches: 0,
};

vi.mock("../useCc", () => ({
  useCcUserInfo: () => ({
    data: state.userInfoFails ? undefined : { workEmail: "me@example.com", accessLevels: state.access },
    isLoading: false,
    isError: state.userInfoFails,
    isFetching: false,
    error: state.userInfoFails ? new Error("Gateway timeout") : null,
    refetch: () => {
      state.refetches += 1;
    },
  }),
  // CcAdminTabs counts these for the Supplier Names badge. None, so no badge.
  useCcSupplierMappings: () => ({ data: [], isLoading: false }),
}));

vi.mock("../ccTypes", async () => {
  const actual = await vi.importActual<typeof import("../ccTypes")>("../ccTypes");
  return { ...actual, ccHasAccess: (_u: unknown, lvl: string) => state.access.includes(lvl) };
});

vi.mock("../CcSupplierMappings", () => ({ CcSupplierMappings: () => <p>The supplier mappings</p> }));

vi.mock("../../components/FinanceShell", () => ({
  default: ({ title, children }: { title: string; children: React.ReactNode }) => (
    <>
      <h1>{title}</h1>
      {children}
    </>
  ),
}));

const { default: CcSupplierNamesPage } = await import("./CcSupplierNamesPage");

beforeEach(() => {
  state.access = ["finance"];
  state.userInfoFails = false;
  state.refetches = 0;
});

function show() {
  return render(
    <MemoryRouter initialEntries={["/finance/cc/admin/supplier-names"]}>
      <CcSupplierNamesPage />
    </MemoryRouter>,
  );
}

describe("the Supplier Names page", () => {
  it("shows the Admin tabs to a finance user, with Supplier Names selected", () => {
    show();
    expect(screen.getByRole("heading", { name: "Supplier Names" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Supplier Names" })).toHaveAttribute("aria-selected", "true");
  });

  it("shows the mappings to a finance user", () => {
    show();
    expect(screen.getByText("The supplier mappings")).toBeInTheDocument();
  });

  it("shows Retry, not a denial, when /user-info fails", async () => {
    state.userInfoFails = true;
    show();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(state.refetches).toBe(1);
    expect(screen.queryByText(/limited to finance approvers/)).not.toBeInTheDocument();
  });

  it("tells someone without the finance role who it is for, with no tabs", () => {
    state.access = ["cc_owner"];
    show();
    expect(screen.getByText("Supplier names are limited to finance approvers.")).toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByText("The supplier mappings")).not.toBeInTheDocument();
  });
});
