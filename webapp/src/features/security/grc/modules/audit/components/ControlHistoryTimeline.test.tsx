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

import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import ControlHistoryTimeline from "./ControlHistoryTimeline";

const { state } = vi.hoisted(() => ({
  state: { trail: [] as unknown[], comments: [] as unknown[] },
}));
vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({ useAuthApiClient: () => vi.fn() }));
vi.mock("@features/security/grc/modules/audit/api/useGetTrail", () => ({
  useGetTrail: () => ({ data: state.trail, isLoading: false, isError: false }),
}));
vi.mock("@features/security/grc/modules/audit/api/useGetEvidence", () => ({
  useGetEvidence: () => ({ data: [], isLoading: false, isError: false }),
}));
vi.mock("@features/security/grc/modules/audit/api/useGetPopulation", () => ({
  useGetPopulation: () => ({ data: undefined, isLoading: false, isError: false }),
}));
vi.mock("@features/security/grc/modules/audit/api/useComments", () => ({
  useGetComments: () => ({ data: state.comments, isLoading: false, isError: false }),
}));

function entry(details: object) {
  return {
    id: 1,
    action: "DELETED",
    evidenceId: null,
    details,
    createdAt: "2026-01-01T00:00:00Z",
    createdBy: "alice",
    createdByName: "Alice",
  };
}

function renderTimeline(details: object) {
  state.trail = [entry(details)];
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ControlHistoryTimeline auditId={1} controlId={2} currentStatus="EVIDENCE_PENDING" requirementType="DESIGN" />
    </QueryClientProvider>,
  );
}

describe("ControlHistoryTimeline DELETED entries", () => {
  it("titles a file removal with the file names", () => {
    renderTimeline({ via: "web-app", issuer: "x", files: ["a.pdf", "b.pdf"] });
    expect(screen.getByText("Evidence file removed")).toBeInTheDocument();
    expect(screen.getByText(/via Web App · a\.pdf, b\.pdf/)).toBeInTheDocument();
  });

  it("titles a fileless round removal without a file list", () => {
    renderTimeline({ via: "web-app", issuer: "x" });
    expect(screen.getByText("Evidence submission removed")).toBeInTheDocument();
    expect(screen.getByText("via Web App")).toBeInTheDocument();
  });

  it("does not show a refused control delete as an evidence removal", () => {
    renderTimeline({ controlNumber: "C-1", forced: false });
    expect(screen.getByText("Control deletion attempted")).toBeInTheDocument();
    expect(screen.queryByText(/Evidence (file|submission) removed/)).not.toBeInTheDocument();
  });

  it("treats an entry with no via as a control delete", () => {
    renderTimeline({ forced: true });
    expect(screen.getByText("Control deletion attempted")).toBeInTheDocument();
  });
});

describe("ControlHistoryTimeline rejection reasons", () => {
  it("shows a rejection reason once, keeping another author's identical comment", () => {
    state.trail = [{
      id: 5, action: "REJECTED", evidenceId: null, details: { comment: "Wrong file", to: "EVIDENCE_REJECTED" },
      createdAt: "2026-01-01T10:00:00Z", createdBy: "bob", createdByName: "Bob",
    }];
    const c = (id: number, by: string, name: string, at: string) => ({
      id, controlId: 2, parentCommentId: null, content: "Wrong file", isInternal: false,
      createdBy: by, createdByName: name, createdAt: at,
    });
    state.comments = [c(1, "alice", "Alice", "2026-01-01T09:59:50Z"), c(2, "bob", "Bob", "2026-01-01T10:00:01Z")];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ControlHistoryTimeline auditId={1} controlId={2} currentStatus="EVIDENCE_PENDING" requirementType="DESIGN" />
      </QueryClientProvider>,
    );
    expect(screen.getAllByText("Wrong file")).toHaveLength(2); // Alice's comment + the rejection
    state.comments = [];
  });
});
