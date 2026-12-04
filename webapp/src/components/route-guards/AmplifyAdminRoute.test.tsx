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
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import AmplifyAdminRoute from "./AmplifyAdminRoute";

const access = vi.hoisted(() => ({
  value: { hasAccess: false, isResolving: false, error: undefined as string | undefined, retry: () => undefined },
}));

vi.mock("@features/amplify/api/useAmplifyEditorAccess", () => ({
  useAmplifyAdminAccess: () => access.value,
}));

function renderAt() {
  return render(
    <MemoryRouter initialEntries={["/amplify/past-leaderboards"]}>
      <Routes>
        <Route path="/amplify/celebrate" element={<div>celebrate page</div>} />
        <Route
          path="/amplify/past-leaderboards"
          element={
            <AmplifyAdminRoute>
              <div>past boards</div>
            </AmplifyAdminRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  access.value = { hasAccess: false, isResolving: false, error: undefined, retry: () => undefined };
});

describe("AmplifyAdminRoute", () => {
  it("opens the screen for an admin", () => {
    access.value.hasAccess = true;
    renderAt();
    expect(screen.getByText("past boards")).toBeTruthy();
  });

  it("sends everyone else to Celebrate", () => {
    renderAt();
    expect(screen.getByText("celebrate page")).toBeTruthy();
    expect(screen.queryByText("past boards")).toBeNull();
  });

  it("shows nothing while the check is resolving", () => {
    access.value.isResolving = true;
    const { container } = renderAt();
    expect(container.textContent).toBe("");
  });

  it("says so when the check fails", () => {
    access.value.error = "boom";
    renderAt();
    expect(screen.getByText("Couldn't check your access.")).toBeTruthy();
  });
});
