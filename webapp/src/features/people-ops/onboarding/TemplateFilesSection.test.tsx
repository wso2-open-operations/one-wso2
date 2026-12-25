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

// A template's Files section. The People App's hooks and the file helpers are
// faked; the size and type checks and the confirmations are real.

import { act, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { TemplateFile } from "../api/peopleOpsTypes";

const mutations = vi.hoisted(() => ({
  upload: { mutateAsync: vi.fn(), isPending: false },
  remove: { mutateAsync: vi.fn(), isPending: false },
}));
vi.mock("../api/useOnboardingEmailTemplates", () => ({
  ONBOARDING_EMAIL_TEMPLATES_KEY: ["people-ops", "onboarding-email-templates"],
  useUploadTemplateFile: () => mutations.upload,
  useDeleteTemplateFile: () => mutations.remove,
}));
const helpers = vi.hoisted(() => ({
  fetchDocumentPreview: vi.fn(),
  downloadDocumentFile: vi.fn(),
}));
vi.mock("./documentFiles", () => helpers);
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "tok" }));
vi.mock("@features/finance/components/ReceiptViewer", () => ({
  ReceiptViewer: ({ title, load, onClose }: { title?: string; load: (() => Promise<unknown>) | null; onClose: () => void }) =>
    load === null ? null : (
      <div role="dialog" aria-label="Viewer">
        {title}
        <button onClick={() => void load()}>Load it</button>
        <button onClick={onClose}>Close viewer</button>
      </div>
    ),
}));

const { peopleServiceUrls } = await import("@config/apiConfig");
const { default: TemplateFilesSection } = await import("./TemplateFilesSection");

const FILES: TemplateFile[] = [
  { name: "Policy.pdf", size: 2048, uploadedOn: "2026-12-19 21:50:34" },
  { name: "Photo.png", size: 3 * 1024 * 1024, uploadedOn: "2026-12-19 21:51:00" },
  { name: "Guide.docx", size: 979, uploadedOn: "2026-12-19 21:52:00" },
  { name: "Sheet.xlsx", size: 1637, uploadedOn: "2026-12-19 21:53:00" },
];

const row = (name: string) => screen.getByRole("listitem", { name });
// The picker is filtered by its accept list in a browser; the checks must hold without it.
const pick = (...picked: File[]) =>
  userEvent.setup({ applyAccept: false }).upload(screen.getByLabelText("Choose files to upload"), picked);
const named = (name: string, size = 100) => new File([new Uint8Array(size)], name);

function show(files: TemplateFile[] = FILES) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <TemplateFilesSection templateId={5} files={files} />
    </QueryClientProvider>,
  );
}

const conflict = () =>
  new HttpError("https://people.test/f", 409, JSON.stringify({ message: '"a.pdf" is already attached. Replace it?' }));

beforeEach(() => {
  mutations.upload.mutateAsync.mockReset().mockResolvedValue(FILES);
  mutations.remove.mutateAsync.mockReset().mockResolvedValue([]);
  mutations.upload.isPending = false;
  mutations.remove.isPending = false;
  helpers.fetchDocumentPreview.mockReset();
  helpers.downloadDocumentFile.mockReset().mockResolvedValue(undefined);
});

describe("the list", () => {
  it("shows each file's name, size and upload date", () => {
    show();
    expect(within(row("Policy.pdf")).getByText("2 KB")).toBeInTheDocument();
    expect(within(row("Policy.pdf")).getByText("19 Dec 2026, 13:50")).toBeInTheDocument();
    expect(within(row("Photo.png")).getByText("3 MB")).toBeInTheDocument();
  });

  it("says when nothing is attached", () => {
    show([]);
    expect(screen.getByText("No files attached.")).toBeInTheDocument();
  });

  it("offers View for PDF and images and Download for the rest", () => {
    show();
    expect(within(row("Policy.pdf")).getByRole("button", { name: "View Policy.pdf" })).toBeInTheDocument();
    expect(within(row("Photo.png")).getByRole("button", { name: "View Photo.png" })).toBeInTheDocument();
    expect(within(row("Guide.docx")).getByRole("button", { name: "Download Guide.docx" })).toBeInTheDocument();
    expect(within(row("Sheet.xlsx")).getByRole("button", { name: "Download Sheet.xlsx" })).toBeInTheDocument();
    expect(within(row("Guide.docx")).queryByRole("button", { name: /^View/ })).not.toBeInTheDocument();
  });

  it("opens a PDF in the viewer, loading it from the template's file URL", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "View Policy.pdf" }));
    const viewer = screen.getByRole("dialog", { name: "Viewer" });
    await userEvent.click(within(viewer).getByRole("button", { name: "Load it" }));
    await waitFor(() =>
      expect(helpers.fetchDocumentPreview).toHaveBeenCalledWith(
        peopleServiceUrls.onboardingEmailTemplateFile(5, "Policy.pdf"),
        "tok",
      ),
    );
    await userEvent.click(within(viewer).getByRole("button", { name: "Close viewer" }));
    expect(screen.queryByRole("dialog", { name: "Viewer" })).not.toBeInTheDocument();
  });

  it("downloads a DOCX under its own name", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Download Guide.docx" }));
    await waitFor(() =>
      expect(helpers.downloadDocumentFile).toHaveBeenCalledWith(
        peopleServiceUrls.onboardingEmailTemplateFile(5, "Guide.docx"),
        "tok",
        "Guide.docx",
      ),
    );
  });
});

describe("deleting", () => {
  it("asks first, and deletes only once confirmed", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Delete Policy.pdf" }));
    const asked = screen.getByRole("dialog");
    expect(within(asked).getByText("Delete Policy.pdf?")).toBeInTheDocument();
    expect(asked).toHaveTextContent("This can't be undone.");
    expect(mutations.remove.mutateAsync).not.toHaveBeenCalled();
    await userEvent.click(within(asked).getByRole("button", { name: "Delete" }));
    expect(mutations.remove.mutateAsync).toHaveBeenCalledWith("Policy.pdf");
  });

  it("keeps the file when cancelled", async () => {
    show();
    await userEvent.click(screen.getByRole("button", { name: "Delete Policy.pdf" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(mutations.remove.mutateAsync).not.toHaveBeenCalled();
  });

  it("shows the server's message when the delete fails", async () => {
    mutations.remove.mutateAsync.mockRejectedValue(
      new HttpError("https://people.test/f", 500, JSON.stringify({ message: "Storage is down." })),
    );
    show();
    await userEvent.click(screen.getByRole("button", { name: "Delete Policy.pdf" }));
    await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText(/Storage is down\./)).toBeInTheDocument();
  });
});

describe("uploading", () => {
  it("sends two files one at a time, the second after the first is done", async () => {
    const order: string[] = [];
    let finishFirst: (files: TemplateFile[]) => void = () => {};
    mutations.upload.mutateAsync.mockImplementation(({ file }: { file: File }) => {
      order.push(`start ${file.name}`);
      if (file.name === "one.pdf") {
        return new Promise<TemplateFile[]>((resolve) => {
          finishFirst = (files) => {
            order.push("end one.pdf");
            resolve(files);
          };
        });
      }
      return Promise.resolve(FILES);
    });
    show();
    await pick(named("one.pdf"), named("two.png"));
    await waitFor(() => expect(order).toEqual(["start one.pdf"]));
    finishFirst(FILES);
    await waitFor(() => expect(order).toEqual(["start one.pdf", "end one.pdf", "start two.png"]));
    expect(mutations.upload.mutateAsync.mock.calls.map(([arg]) => arg.replace)).toEqual([false, false]);
  });

  it("asks before replacing a name that is already listed, then uploads with replace", async () => {
    show();
    await pick(named("Policy.pdf"));
    const asked = await screen.findByRole("dialog");
    expect(within(asked).getByText("Replace Policy.pdf?")).toBeInTheDocument();
    expect(mutations.upload.mutateAsync).not.toHaveBeenCalled();
    await userEvent.click(within(asked).getByRole("button", { name: "Replace" }));
    await waitFor(() => expect(mutations.upload.mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutations.upload.mutateAsync.mock.calls[0]?.[0]).toMatchObject({ replace: true });
    expect(mutations.upload.mutateAsync.mock.calls[0]?.[0].file.name).toBe("Policy.pdf");
  });

  it("skips only the file whose replacement is cancelled", async () => {
    show();
    await pick(named("Policy.pdf"), named("New.pdf"));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(mutations.upload.mutateAsync).toHaveBeenCalledTimes(1));
    const sent = mutations.upload.mutateAsync.mock.calls[0]?.[0];
    expect(sent.file.name).toBe("New.pdf");
    expect(sent.replace).toBe(false);
  });

  it("doesn't send a file that fails the checks, and says why", async () => {
    show();
    await pick(named("notes.txt"), named("Fine.pdf"));
    expect(await screen.findByText(/notes\.txt: Upload a PDF, JPG, PNG, DOCX or XLSX file/)).toBeInTheDocument();
    expect(mutations.upload.mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutations.upload.mutateAsync.mock.calls[0]?.[0].file.name).toBe("Fine.pdf");
  });

  it("refuses a file over 10 MB", async () => {
    show();
    await pick(named("Big.pdf", 10 * 1024 * 1024 + 1));
    expect(await screen.findByText(/Big\.pdf: Each file can be up to 10 MB/)).toBeInTheDocument();
    expect(mutations.upload.mutateAsync).not.toHaveBeenCalled();
  });

  it("asks to replace after a 409 from a stale list, and retries that file with replace", async () => {
    mutations.upload.mutateAsync.mockRejectedValueOnce(conflict()).mockResolvedValueOnce(FILES);
    show([]);
    await pick(named("a.pdf"));
    const asked = await screen.findByRole("dialog");
    expect(within(asked).getByText("Replace a.pdf?")).toBeInTheDocument();
    await userEvent.click(within(asked).getByRole("button", { name: "Replace" }));
    await waitFor(() => expect(mutations.upload.mutateAsync).toHaveBeenCalledTimes(2));
    expect(mutations.upload.mutateAsync.mock.calls.map(([arg]) => arg.replace)).toEqual([false, true]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("skips the file with no error when the replace after a 409 is cancelled", async () => {
    mutations.upload.mutateAsync.mockRejectedValueOnce(conflict());
    show([]);
    await pick(named("a.pdf"));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Upload files" })).toBeEnabled());
    expect(mutations.upload.mutateAsync).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sends nothing more when the page is left with a replace question open", async () => {
    const { unmount } = show();
    await pick(named("Policy.pdf"), named("Next.pdf"));
    await screen.findByRole("dialog");
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mutations.upload.mutateAsync).not.toHaveBeenCalled();
  });

  it("shows the server's message when an upload fails, and goes on with the next file", async () => {
    mutations.upload.mutateAsync.mockImplementation(({ file }: { file: File }) =>
      file.name === "one.pdf"
        ? Promise.reject(new HttpError("https://people.test/f", 400, JSON.stringify({ message: "That PDF is damaged." })))
        : Promise.resolve(FILES),
    );
    show();
    await pick(named("one.pdf"), named("two.pdf"));
    expect(await screen.findByText(/one\.pdf: That PDF is damaged\./)).toBeInTheDocument();
    expect(mutations.upload.mutateAsync).toHaveBeenCalledTimes(2);
  });
});

describe("upload progress", () => {
  type Send = { progress: (share: number) => void; finish: (files?: TemplateFile[]) => void };
  // Uploads that wait to be told how far they are and when they're done.
  function heldUploads() {
    const sends = new Map<string, Send>();
    mutations.upload.mutateAsync.mockImplementation(
      ({ file, onProgress }: { file: File; onProgress?: (share: number) => void }) =>
        new Promise<TemplateFile[]>((resolve) => {
          sends.set(file.name, { progress: (share) => onProgress?.(share), finish: (files = FILES) => resolve(files) });
        }),
    );
    return {
      async next(name: string): Promise<Send> {
        await waitFor(() => expect(sends.has(name)).toBe(true));
        return sends.get(name)!;
      },
    };
  }
  const uploadButton = () => screen.getByRole("button", { name: /^Upload/ });

  it("lists every picked file as Waiting, and shows how far the one being sent is", async () => {
    const held = heldUploads();
    show();
    await pick(named("one.pdf"), named("two.png"));
    const one = await held.next("one.pdf");
    expect(within(row("two.png")).getByText("Waiting")).toBeInTheDocument();
    act(() => one.progress(0.42));
    expect(within(row("one.pdf")).getByText("42%")).toBeInTheDocument();
    expect(within(row("one.pdf")).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "42");
  });

  it("says Saving once the whole file has reached the People App", async () => {
    const held = heldUploads();
    show();
    await pick(named("one.pdf"));
    const one = await held.next("one.pdf");
    act(() => one.progress(1));
    expect(within(row("one.pdf")).getByText("Saving…")).toBeInTheDocument();
    expect(within(row("one.pdf")).getByRole("progressbar")).not.toHaveAttribute("aria-valuenow");
  });

  it("drops a file's row once it is saved and moves on to the next", async () => {
    const held = heldUploads();
    show();
    await pick(named("one.pdf"), named("two.png"));
    (await held.next("one.pdf")).finish();
    await held.next("two.png");
    expect(screen.queryByRole("listitem", { name: "one.pdf" })).not.toBeInTheDocument();
    expect(within(row("two.png")).getByText("0%")).toBeInTheDocument();
  });

  it("shows a replacement's progress on the file it replaces", async () => {
    const held = heldUploads();
    show();
    await pick(named("Policy.pdf"));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Replace" }));
    const policy = await held.next("Policy.pdf");
    act(() => policy.progress(0.5));
    expect(screen.getAllByRole("listitem", { name: "Policy.pdf" })).toHaveLength(1);
    expect(within(row("Policy.pdf")).getByText("50%")).toBeInTheDocument();
    expect(within(row("Policy.pdf")).getByText("2 KB")).toBeInTheDocument();
  });

  it("counts the files on the button while several upload", async () => {
    const held = heldUploads();
    show();
    await pick(named("one.pdf"), named("two.png"));
    await held.next("one.pdf");
    expect(uploadButton()).toHaveTextContent("Uploading 1 of 2…");
    expect(uploadButton()).toBeDisabled();
    (await held.next("one.pdf")).finish();
    await held.next("two.png");
    expect(uploadButton()).toHaveTextContent("Uploading 2 of 2…");
    (await held.next("two.png")).finish();
    await waitFor(() => expect(uploadButton()).toHaveTextContent("Upload files"));
    expect(uploadButton()).toBeEnabled();
  });

  it("says only Uploading for a single file", async () => {
    const held = heldUploads();
    show();
    await pick(named("one.pdf"));
    await held.next("one.pdf");
    expect(uploadButton()).toHaveTextContent("Uploading…");
  });

  it("takes a file that fails its checks off the rows and says why at once", async () => {
    const held = heldUploads();
    show();
    await pick(named("bad.exe"), named("good.pdf"));
    await held.next("good.pdf");
    expect(screen.queryByRole("listitem", { name: "bad.exe" })).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("bad.exe:");
  });

  it("takes a file off the rows when its replacement is cancelled", async () => {
    const held = heldUploads();
    show();
    await pick(named("Policy.pdf"), named("New.pdf"));
    await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await held.next("New.pdf");
    expect(within(row("Policy.pdf")).queryByText("Waiting")).not.toBeInTheDocument();
    expect(within(row("Policy.pdf")).queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
