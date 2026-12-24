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

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import type { HighRiskItem } from "../../api/riskApi";
import HighRiskDetailModal from "./HighRiskDetailModal";

const risk: HighRiskItem = {
  id: 9,
  risk_code: "SEED-MS-01",
  risk_title: "Seed: Disaster Recovery",
  register_name: "Managed Services",
  owner_name: "Owner",
  identified_date: null,
  treatment_strategy: null,
  implementation_date: null,
};

const Where = () => <div data-testid="where">{useLocation().pathname + useLocation().search}</div>;
const renderModal = () =>
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <HighRiskDetailModal risk={risk} onClose={vi.fn()} />
      <Where />
    </MemoryRouter>,
  );

describe("HighRiskDetailModal — Open in Risk Registers", () => {
  it("is a real link to that risk", () => {
    renderModal();
    expect(screen.getByRole("link", { name: "Open in Risk Registers" })).toHaveAttribute(
      "href",
      "/security/risk/registers?riskId=9",
    );
  });

  it("navigates in-app on a plain click", async () => {
    renderModal();
    await userEvent.click(screen.getByRole("link", { name: "Open in Risk Registers" }));
    expect(screen.getByTestId("where")).toHaveTextContent("/security/risk/registers?riskId=9");
  });

  it("leaves a modifier-click to the browser", () => {
    renderModal();
    const swallow = (e: Event) => e.preventDefault();
    document.addEventListener("click", swallow);
    fireEvent.click(screen.getByRole("link", { name: "Open in Risk Registers" }), { ctrlKey: true });
    document.removeEventListener("click", swallow);
    expect(screen.getByTestId("where")).toHaveTextContent("/dashboard");
  });
});
