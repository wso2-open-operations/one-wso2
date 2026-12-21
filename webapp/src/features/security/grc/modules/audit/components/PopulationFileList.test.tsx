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

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PopulationFileList from "./PopulationFileList";
import { useDeletePopulationFile } from "@features/security/grc/modules/audit/api/useDeletePopulationFile";
import type { PopulationFile } from "@features/security/grc/modules/audit/api/useGetPopulation";

const { authFetch } = vi.hoisted(() => ({ authFetch: vi.fn() }));
vi.mock("@features/security/grc/shim/useAuthApiClient", () => ({ useAuthApiClient: () => authFetch }));
vi.mock("@features/security/grc/modules/audit/api/useDeletePopulationFile", () => ({
  useDeletePopulationFile: vi.fn(() => ({ mutate: vi.fn(), isPending: false, variables: undefined })),
}));

const pfile = (id: number, name: string, readUrl: string | null = `/read/${id}`): PopulationFile => ({
  id,
  populationId: 5,
  fileKind: "POPULATION",
  fileName: name,
  filePath: `p/${name}`,
  fileType: null,
  fileSize: 1,
  createdBy: "alice",
  createdByName: "alice",
  createdAt: "2026-01-01T00:00:00Z",
  readUrl,
});

const ok = () => Promise.resolve(new Response(new Blob(["x"]), { status: 200 }));

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  authFetch.mockReset();
  // jsdom doesn't implement these; stub them and put the originals back afterwards.
  URL.createObjectURL = vi.fn(() => "blob:f");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
});

describe("PopulationFileList bulk download", () => {
  it("shows no tick-boxes or select-all bar with a single downloadable file", () => {
    render(<PopulationFileList files={[pfile(1, "a.csv")]} emptyText="" />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download a.csv" })).toBeInTheDocument();
  });

  it("shows no tick-boxes when only one of two files has a readUrl", () => {
    render(<PopulationFileList files={[pfile(1, "a.csv"), pfile(2, "gone.csv", null)]} emptyText="" />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("offers no tick-box for a file without a readUrl and excludes it from the count", () => {
    const files = [pfile(1, "a.csv"), pfile(2, "b.csv"), pfile(3, "gone.csv", null)];
    render(<PopulationFileList files={files} emptyText="" />);
    expect(screen.queryByRole("checkbox", { name: "Select gone.csv" })).not.toBeInTheDocument();
    expect(screen.getByText("(2 files)")).toBeInTheDocument();
  });

  it("downloads each ticked file individually and clears the selection", async () => {
    authFetch.mockImplementation(ok);
    render(<PopulationFileList files={[pfile(1, "a.csv"), pfile(2, "b.csv"), pfile(3, "c.csv")]} emptyText="" />);

    expect(screen.getByRole("button", { name: /Download selected/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select a.csv" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Select c.csv" }));
    expect(screen.getByText("2 of 3 selected")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Download selected" }));

    await waitFor(() => expect(authFetch).toHaveBeenCalledTimes(2));
    expect(authFetch.mock.calls.map((c) => c[0] as string)).toEqual([
      expect.stringContaining("/read/1"),
      expect.stringContaining("/read/3"),
    ]);
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Select a.csv" })).not.toBeChecked());
  });

  it("select-all ticks every downloadable file and toggles back off", async () => {
    render(<PopulationFileList files={[pfile(1, "a.csv"), pfile(2, "b.csv")]} emptyText="" />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Select all files" }));
    expect(screen.getByRole("checkbox", { name: "Select a.csv" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Download selected" })).toBeEnabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select all files" }));
    expect(screen.getByRole("checkbox", { name: "Select a.csv" })).not.toBeChecked();
  });

  it("on partial failure, still downloads the rest and re-ticks only the failed file", async () => {
    authFetch.mockImplementation((url: string) =>
      url.endsWith("/read/2") ? Promise.resolve(new Response(null, { status: 403 })) : ok(),
    );
    render(<PopulationFileList files={[pfile(1, "dup.csv"), pfile(2, "dup.csv"), pfile(3, "c.csv")]} emptyText="" />);

    await userEvent.click(screen.getByRole("checkbox", { name: "Select all files" }));
    await userEvent.click(screen.getByRole("button", { name: "Download selected" }));

    // Two 300 ms gaps run before the error can show, so allow more than waitFor's 1000 ms default.
    await waitFor(
      () => expect(screen.getByText("Failed to download: dup.csv")).toBeInTheDocument(),
      { timeout: 3000 },
    );
    expect(authFetch).toHaveBeenCalledTimes(3);
    const boxes = screen.getAllByRole("checkbox", { name: "Select dup.csv" });
    expect(boxes[0]).not.toBeChecked();
    expect(boxes[1]).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select c.csv" })).not.toBeChecked();
  });

  it("disables the checkboxes and file actions while a bulk download runs", async () => {
    const mutate = vi.fn();
    vi.mocked(useDeletePopulationFile).mockReturnValue(
      { mutate, isPending: false, variables: undefined } as unknown as ReturnType<typeof useDeletePopulationFile>,
    );
    let release: (r: Response) => void = () => {};
    authFetch.mockImplementation(() => new Promise<Response>((r) => { release = r; }));
    render(
      <PopulationFileList
        files={[pfile(1, "a.csv"), pfile(2, "b.csv")]}
        emptyText=""
        auditId={1}
        controlId={2}
        canDelete
      />,
    );

    await userEvent.click(screen.getByRole("checkbox", { name: "Select a.csv" }));
    await userEvent.click(screen.getByRole("button", { name: "Download selected" }));

    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Select b.csv" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Remove a.csv" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Download b.csv" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select all files" })).toBeDisabled();
    screen.getAllByRole("button", { name: "View" }).forEach((b) => expect(b).toBeDisabled());
    release(new Response(new Blob(["x"]), { status: 200 }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: "Select b.csv" })).toBeEnabled());
  });

  it("unticks a removed file once the remove succeeds, so it can't be bulk downloaded", async () => {
    const mutate = vi.fn((_vars: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
    vi.mocked(useDeletePopulationFile).mockReturnValue(
      { mutate, isPending: false, variables: undefined } as unknown as ReturnType<typeof useDeletePopulationFile>,
    );
    render(
      <PopulationFileList
        files={[pfile(1, "a.csv"), pfile(2, "b.csv")]}
        emptyText=""
        auditId={1}
        controlId={2}
        canDelete
      />,
    );

    await userEvent.click(screen.getByRole("checkbox", { name: "Select a.csv" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Select b.csv" }));
    await userEvent.click(screen.getByRole("button", { name: "Remove a.csv" }));

    // The row is still listed (refetch pending) but no longer ticked.
    expect(screen.getByRole("checkbox", { name: "Select a.csv" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Select b.csv" })).toBeChecked();
  });

  it("keeps the selection and locks it while a remove is in flight", () => {
    vi.mocked(useDeletePopulationFile).mockReturnValue(
      { mutate: vi.fn(), isPending: true, variables: { fileId: 1 } } as unknown as ReturnType<typeof useDeletePopulationFile>,
    );
    render(
      <PopulationFileList
        files={[pfile(1, "a.csv"), pfile(2, "b.csv")]}
        emptyText=""
        auditId={1}
        controlId={2}
        canDelete
      />,
    );

    expect(screen.getByRole("checkbox", { name: "Select a.csv" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select all files" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Download selected" })).toBeDisabled();
  });
});
