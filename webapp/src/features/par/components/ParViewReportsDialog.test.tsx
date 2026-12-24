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
import userEvent from "@testing-library/user-event";
import { bytesOf, captureDownloads } from "@/test/downloads";
import type { ParCycle, ParRating } from "../api/types";

const ratings: ParRating[] = [
  {
    parRatingId: 1,
    parCycleId: 7,
    parEmployeeEmail: "amal@example.com",
    parEmployeeName: "Amal Perera",
    parLeadEmail: "lead@example.com",
    parCompany: "Example Ltd",
    parBusinessUnit: "Engineering",
    parDepartment: "Platform",
    parTeam: "Core",
    parSubTeam: "Runtime",
    parRating: "Successful",
    parSpecialRating: "TOP5P",
    parEmployeeStatus: "SHARED",
    parLeadStatus: "SHARED",
    parF2fStatus: "COMPLETED",
    parIsLeadershipEmployee: false,
  },
  {
    parRatingId: 2,
    parCycleId: 7,
    parEmployeeEmail: "nimal@example.com",
    parEmployeeName: "Nimal Silva",
    parBusinessUnit: "Sales",
    parSpecialRating: "NOT_ASSIGNED",
    parEmployeeStatus: "DRAFT",
    parLeadStatus: "PENDING",
    parF2fStatus: "PENDING",
    parIsLeadershipEmployee: false,
  },
  {
    // No Top 5%/20% value at all.
    parRatingId: 3,
    parCycleId: 7,
    parEmployeeEmail: "saman@example.com",
    parEmployeeName: "Saman Kumara",
    parBusinessUnit: "Sales",
    parEmployeeStatus: "PENDING",
    parLeadStatus: "PENDING",
    parF2fStatus: "PENDING",
    parIsLeadershipEmployee: false,
  },
];

vi.mock("../api/useParAdmin", () => ({
  useParAllRatings: () => ({ data: ratings, isLoading: false, isError: false, isSuccess: true }),
}));

const { default: ParViewReportsDialog } = await import("./ParViewReportsDialog");

const cycle = { parCycleId: 7, parCycleName: "2026 H2" } as ParCycle;

async function downloadCsv(user: ReturnType<typeof userEvent.setup>): Promise<{ lines: string[]; fileName: string }> {
  const downloads = captureDownloads();
  await user.click(screen.getByRole("button", { name: "Export" }));
  await user.click(await screen.findByRole("menuitem", { name: "Download as CSV" }));
  expect(downloads.blobs).toHaveLength(1);
  const text = new TextDecoder().decode(await bytesOf(downloads.blobs[0]));
  return { lines: text.trim().split(/\r?\n/), fileName: downloads.filenames[0] };
}

describe("ParViewReportsDialog: download", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("offers CSV and Print", async () => {
    const user = userEvent.setup();
    render(<ParViewReportsDialog open onClose={() => {}} cycle={cycle} />);
    await user.click(screen.getByRole("button", { name: "Export" }));
    expect(await screen.findByRole("menuitem", { name: "Download as CSV" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Print" })).toBeInTheDocument();
  });

  it("downloads the showing columns, with Top 5%/20% as its label", async () => {
    const user = userEvent.setup();
    render(<ParViewReportsDialog open onClose={() => {}} cycle={cycle} />);
    // Employee Name, Company, Location and Lead Email start hidden, so they're not in the file.
    const {
      lines: [header, amal, nimal, saman],
    } = await downloadCsv(user);
    expect(header).toBe(
      "Employee Email,Business Unit,Department,Team,Sub Team,Rating,Top 5%/20% Rating,Employee Status,Lead Status,F2F Status",
    );
    expect(amal).toBe("amal@example.com,Engineering,Platform,Core,Runtime,Successful,Top 5%,SHARED,SHARED,COMPLETED");
    expect(nimal).toBe("nimal@example.com,Sales,,,,,Not Assigned,DRAFT,PENDING,PENDING");
    // No value says "Not Assigned" too, as the table's chip does.
    expect(saman).toBe("saman@example.com,Sales,,,,,Not Assigned,PENDING,PENDING,PENDING");
  });

  it("names the file after the cycle", async () => {
    const user = userEvent.setup();
    render(<ParViewReportsDialog open onClose={() => {}} cycle={cycle} />);
    const { fileName } = await downloadCsv(user);
    expect(fileName).toBe("PAR reports - 2026 H2.csv");
  });

  it("downloads only the rows the search matches", async () => {
    const user = userEvent.setup();
    render(<ParViewReportsDialog open onClose={() => {}} cycle={cycle} />);
    await user.type(screen.getByPlaceholderText("Search"), "nimal");
    const { lines } = await downloadCsv(user);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toMatch(/^nimal@example\.com,/);
  });
});
