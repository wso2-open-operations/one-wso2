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

// The Testing step shows no results while staging or the testing environment
// is being set up, and lists the major product first, labelled.

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { UmtStagingTestResultRecord, UmtUpdateSummary } from "../api/umtUpdates";

const records: UmtStagingTestResultRecord[] = [
  { productId: 1, productName: "wso2am-tm", baseVersion: "4.6.0", type: "Compatible", automatedTestResult: "success" },
  { productId: 2, productName: "wso2am", baseVersion: "4.6.0", type: "CompatibleInitial", automatedTestResult: "success" },
];

vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn() }),
}));
vi.mock("../api/useUmtTesting", () => ({
  UmtPartialTestingSaveError: class extends Error {},
  useUmtStagingTestResults: () => ({ isPending: false, isError: false, data: records, refetch: vi.fn() }),
  useUmtSaveTestingResults: () => ({ isPending: false, mutateAsync: vi.fn() }),
  useUmtRetriggerStagingTest: () => ({ isPending: false, mutateAsync: vi.fn() }),
}));

const { default: UmtTestingStep } = await import("../components/edit/testing/UmtTestingStep");

const renderStep = (lifecycleState: string) =>
  render(<UmtTestingStep id="42" update={{ id: 42, lifecycleState } as UmtUpdateSummary} />);

describe("the Testing step", () => {
  it.each([
    ["StagingRequested", "Processing test request…"],
    ["TestingEnvironmentRequested", "Provisioning the testing environment…"],
  ])("shows only the progress message in %s, not earlier results", (lifecycleState, message) => {
    renderStep(lifecycleState);

    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.queryByText(/wso2am/)).not.toBeInTheDocument();
  });

  it("lists the major product first, labelled, and the others by their type", () => {
    renderStep("Staging");

    expect(screen.getAllByRole("heading", { level: 6 }).map((heading) => heading.textContent)).toEqual([
      "wso2am - 4.6.0",
      "wso2am-tm - 4.6.0",
    ]);
    expect(screen.getByText("Major product")).toBeInTheDocument();
    expect(screen.getByText("Compatible")).toBeInTheDocument();
  });
});
