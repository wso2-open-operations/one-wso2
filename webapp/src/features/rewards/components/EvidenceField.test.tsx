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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const http = vi.hoisted(() => ({ authedPostForm: vi.fn(), authedDelete: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sam" }, retry: () => {} }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedPostForm: http.authedPostForm,
  authedDelete: http.authedDelete,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import { useEvidenceUpload } from "../api/useEvidenceUpload";
import { evidenceUpload } from "../testing/fixtures";
import EvidenceField from "./EvidenceField";

const MAX_BYTES = 5_242_880;

/** A file of the given kind. `size` is set directly, so a test needs no 5 MB of memory. */
function file(name: string, type: string, size = 1_024): File {
  const made = new File(["x"], name, { type });
  Object.defineProperty(made, "size", { value: size });
  return made;
}
const pdf = (name = "certificate.pdf", size?: number) => file(name, "application/pdf", size);

/** What the New claim page does with the hook: it owns it, hands it to the field and reads the three counts. */
function Harness({ error, disabled }: { error?: string; disabled?: boolean }) {
  const uploads = useEvidenceUpload();
  return (
    <>
      <EvidenceField uploads={uploads} error={error} disabled={disabled} />
      <output data-testid="done">{JSON.stringify(uploads.doneIds)}</output>
      <output data-testid="counts">{`${uploads.pending}/${uploads.failed}`}</output>
    </>
  );
}

const doneIds = () => JSON.parse(screen.getByTestId("done").textContent ?? "[]") as string[];
const counts = () => screen.getByTestId("counts").textContent;
const picker = () => screen.getByLabelText("Choose evidence files") as HTMLInputElement;
/** The file input would drop a file its `accept` list names no kind of; a drag does not, so the tests skip it. */
const user = () => userEvent.setup({ applyAccept: false });
const failure = (status: number, body: unknown) =>
  new HttpError("https://rewards.example/evidence", status, typeof body === "string" ? body : JSON.stringify(body));
/** The backend's 503 when the file store refuses an upload. */
const storeDown = () => failure(503, { message: "storage", errorCode: "evidence_unavailable" });

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let stored = 0;
beforeEach(() => {
  stored = 0;
  http.authedPostForm.mockReset().mockImplementation(async (_url: string, _token: string, form: FormData) => {
    const sent = form.get("file") as File;
    stored += 1;
    return evidenceUpload({ id: `upload-${stored}`, fileName: sent.name });
  });
  http.authedDelete.mockReset().mockResolvedValue(undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("EvidenceField", () => {
  it("says what it takes: PDF, JPG or PNG, up to 5 MB each, up to 3 files", () => {
    render(<Harness />);
    expect(screen.getByText(/PDF, JPG or PNG · up to 5 MB each · up to 3 files/)).toBeInTheDocument();
    expect(picker()).toHaveAttribute("accept", ".pdf,.jpg,.jpeg,.png");
    expect(picker()).toHaveAttribute("multiple");
  });

  it("uploads a picked file at once, one multipart request with one file part, and lists it as done", async () => {
    render(<Harness />);
    await user().upload(picker(), pdf("certificate.pdf", 312_000));
    const row = await screen.findByRole("listitem");
    await waitFor(() => expect(doneIds()).toEqual(["upload-1"]));
    expect(within(row).getByText("certificate.pdf")).toBeInTheDocument();
    expect(within(row).getByText("305 KB")).toBeInTheDocument();
    expect(http.authedPostForm).toHaveBeenCalledTimes(1);
    const [url, token, form] = http.authedPostForm.mock.calls[0] as [string, string, FormData];
    expect(url).toBe(rewardsServiceUrls.evidence);
    expect(token).toBe("token");
    expect([...form.keys()]).toEqual(["file"]);
    expect((form.get("file") as File).name).toBe("certificate.pdf");
    expect(counts()).toBe("0/0");
  });

  it("starts every file at once, in parallel, and counts the unfinished ones as pending", async () => {
    const first = deferred<ReturnType<typeof evidenceUpload>>();
    const second = deferred<ReturnType<typeof evidenceUpload>>();
    http.authedPostForm.mockReset().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    render(<Harness />);
    await user().upload(picker(), [pdf("a.pdf"), pdf("b.pdf")]);
    await waitFor(() => expect(http.authedPostForm).toHaveBeenCalledTimes(2));
    expect(counts()).toBe("2/0");
    expect(doneIds()).toEqual([]);
    first.resolve(evidenceUpload({ id: "id-a" }));
    await waitFor(() => expect(counts()).toBe("1/0"));
    second.resolve(evidenceUpload({ id: "id-b" }));
    await waitFor(() => expect(counts()).toBe("0/0"));
    expect(doneIds()).toEqual(["id-a", "id-b"]);
  });

  it.each([
    ["a GIF", file("funny.gif", "image/gif")],
    ["a text file", file("notes.txt", "text/plain")],
    ["a Word file", file("cv.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")],
  ])("refuses %s before any request, with the unsupported file copy", async (_what, bad) => {
    render(<Harness />);
    await user().upload(picker(), bad);
    expect(await screen.findByText(/Use a PDF, JPG or PNG\./)).toBeInTheDocument();
    expect(screen.getByText(bad.name)).toBeInTheDocument();
    expect(http.authedPostForm).not.toHaveBeenCalled();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
    expect(counts()).toBe("0/0");
  });

  it.each([
    ["a PDF", pdf("certificate.PDF")],
    ["a JPG", file("badge.jpg", "image/jpeg")],
    ["a JPEG", file("badge.jpeg", "image/jpeg")],
    ["a PNG", file("scan.png", "image/png")],
    ["a file whose kind the browser could not name, by its extension", file("scan.png", "")],
    ["a file with no extension, by its kind", file("scan", "image/png")],
  ])("takes %s", async (_what, good) => {
    render(<Harness />);
    await user().upload(picker(), good);
    await waitFor(() => expect(doneIds()).toHaveLength(1));
    expect(screen.queryByText(/Use a PDF, JPG or PNG\./)).not.toBeInTheDocument();
  });

  it("refuses a 5,242,881-byte PDF before any request, and takes one of exactly 5,242,880", async () => {
    render(<Harness />);
    await user().upload(picker(), pdf("big.pdf", MAX_BYTES + 1));
    expect(await screen.findByText(/over 5 MB/)).toBeInTheDocument();
    expect(http.authedPostForm).not.toHaveBeenCalled();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();

    await user().upload(picker(), pdf("limit.pdf", MAX_BYTES));
    await waitFor(() => expect(doneIds()).toHaveLength(1));
    expect(http.authedPostForm).toHaveBeenCalledTimes(1);
  });

  it("refuses a 4th file before any request, with the upload limit copy", async () => {
    render(<Harness />);
    await user().upload(picker(), [pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf")]);
    await waitFor(() => expect(doneIds()).toHaveLength(3));
    http.authedPostForm.mockClear();

    await user().upload(picker(), pdf("d.pdf"));
    expect(await screen.findByText(/Remove a file you no longer need, then try again\./)).toBeInTheDocument();
    expect(http.authedPostForm).not.toHaveBeenCalled();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByText("d.pdf", { selector: "li *" })).not.toBeInTheDocument();
  });

  it("takes the files that fit when more than three come at once, and refuses the rest", async () => {
    render(<Harness />);
    await user().upload(picker(), [pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf"), pdf("d.pdf")]);
    await waitFor(() => expect(doneIds()).toHaveLength(3));
    expect(http.authedPostForm).toHaveBeenCalledTimes(3);
    expect(screen.getByText(/Remove a file you no longer need/)).toBeInTheDocument();
    expect(screen.getByText("d.pdf")).toBeInTheDocument();
  });

  it("counts a file that failed as one of the three, until it is removed", async () => {
    http.authedPostForm.mockReset().mockRejectedValue(storeDown());
    render(<Harness />);
    await user().upload(picker(), [pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf")]);
    await waitFor(() => expect(counts()).toBe("0/3"));
    http.authedPostForm.mockClear();
    await user().upload(picker(), pdf("d.pdf"));
    expect(await screen.findByText(/Remove a file you no longer need/)).toBeInTheDocument();
    expect(http.authedPostForm).not.toHaveBeenCalled();
  });

  it("clears the refusals when the next pick is all taken, and when a file is removed", async () => {
    render(<Harness />);
    await user().upload(picker(), file("funny.gif", "image/gif"));
    expect(await screen.findByText(/Use a PDF, JPG or PNG\./)).toBeInTheDocument();
    await user().upload(picker(), pdf("a.pdf"));
    await waitFor(() => expect(doneIds()).toHaveLength(1));
    expect(screen.queryByText(/Use a PDF, JPG or PNG\./)).not.toBeInTheDocument();

    await user().upload(picker(), file("notes.txt", "text/plain"));
    expect(await screen.findByText(/Use a PDF, JPG or PNG\./)).toBeInTheDocument();
    await user().click(screen.getByRole("button", { name: "Remove a.pdf" }));
    expect(screen.queryByText(/Use a PDF, JPG or PNG\./)).not.toBeInTheDocument();
  });

  it("takes files dropped on the zone", async () => {
    render(<Harness />);
    const zone = screen.getByText(/Drop files here or/).closest("div") as HTMLElement;
    fireEvent.drop(zone, { dataTransfer: { files: [pdf("dropped.pdf")] } });
    await waitFor(() => expect(doneIds()).toHaveLength(1));
    expect(screen.getByText("dropped.pdf")).toBeInTheDocument();
  });

  it("opens the file chooser from the Browse button", async () => {
    render(<Harness />);
    const click = vi.spyOn(picker(), "click");
    await user().click(screen.getByRole("button", { name: "Browse for files" }));
    expect(click).toHaveBeenCalled();
  });

  it("failed upload is not sent: it leaves doneIds, shows its error with Retry and Remove, and counts", async () => {
    http.authedPostForm
      .mockReset()
      .mockResolvedValueOnce(evidenceUpload({ id: "id-a" }))
      .mockRejectedValueOnce(storeDown());
    render(<Harness />);
    await user().upload(picker(), [pdf("a.pdf"), pdf("broken.pdf")]);
    await waitFor(() => expect(counts()).toBe("0/1"));
    expect(doneIds()).toEqual(["id-a"]);
    const row = screen.getByText("broken.pdf").closest("li") as HTMLElement;
    const message = "File uploads aren't working right now. You can add a link instead.";
    expect(within(row).getByText(message)).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Retry broken.pdf" })).toBeInTheDocument();
    expect(within(row).getByRole("button", { name: "Remove broken.pdf" })).toBeInTheDocument();
    // The one that worked has Remove only.
    const ok = screen.getByText("a.pdf").closest("li") as HTMLElement;
    expect(within(ok).queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
  });

  it("Retry sends the same file again and, once it lands, adds its id to doneIds", async () => {
    http.authedPostForm
      .mockReset()
      .mockRejectedValueOnce(storeDown())
      .mockResolvedValueOnce(evidenceUpload({ id: "id-retried" }));
    render(<Harness />);
    await user().upload(picker(), pdf("broken.pdf"));
    await user().click(await screen.findByRole("button", { name: "Retry broken.pdf" }));
    await waitFor(() => expect(doneIds()).toEqual(["id-retried"]));
    expect(counts()).toBe("0/0");
    expect(http.authedPostForm).toHaveBeenCalledTimes(2);
    const retried = http.authedPostForm.mock.calls[1][2] as FormData;
    expect((retried.get("file") as File).name).toBe("broken.pdf");
    expect(screen.queryByRole("button", { name: /Retry/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/File uploads aren't working/)).not.toBeInTheDocument();
  });

  it("shows the mapped message of a failed upload, never the raw body", async () => {
    http.authedPostForm.mockReset().mockRejectedValue(failure(500, "<html>stack trace at line 42</html>"));
    render(<Harness />);
    await user().upload(picker(), pdf("a.pdf"));
    expect(await screen.findByText("Something went wrong (HTTP 500).")).toBeInTheDocument();
    expect(screen.queryByText(/stack trace/)).not.toBeInTheDocument();
  });

  it("explains a 413, which carries no error code, as a file that is too big", async () => {
    http.authedPostForm.mockReset().mockRejectedValue(failure(413, { message: "request entity too large" }));
    render(<Harness />);
    await user().upload(picker(), pdf("a.pdf"));
    expect(await screen.findByText(/over 5 MB/)).toBeInTheDocument();
  });

  it("maps the backend's own upload limit (10 waiting uploads) to the same copy as the 4th file", async () => {
    http.authedPostForm.mockReset().mockRejectedValue(failure(409, { message: "too many", errorCode: "upload_limit" }));
    render(<Harness />);
    await user().upload(picker(), pdf("a.pdf"));
    expect(await screen.findByText("Remove a file you no longer need, then try again.")).toBeInTheDocument();
  });

  it("Remove on a done item calls DELETE /evidence/{id} and takes the row out of doneIds", async () => {
    render(<Harness />);
    await user().upload(picker(), [pdf("a.pdf"), pdf("b.pdf")]);
    await waitFor(() => expect(doneIds()).toEqual(["upload-1", "upload-2"]));
    await user().click(screen.getByRole("button", { name: "Remove a.pdf" }));
    expect(http.authedDelete).toHaveBeenCalledTimes(1);
    expect(http.authedDelete).toHaveBeenCalledWith(rewardsServiceUrls.evidenceFile("upload-1"), "token");
    expect(screen.queryByText("a.pdf")).not.toBeInTheDocument();
    expect(doneIds()).toEqual(["upload-2"]);
  });

  it("Remove on a failed item makes no request: nothing was stored", async () => {
    http.authedPostForm.mockReset().mockRejectedValue(storeDown());
    render(<Harness />);
    await user().upload(picker(), pdf("broken.pdf"));
    await user().click(await screen.findByRole("button", { name: "Remove broken.pdf" }));
    expect(http.authedDelete).not.toHaveBeenCalled();
    expect(screen.queryByText("broken.pdf")).not.toBeInTheDocument();
    expect(counts()).toBe("0/0");
  });

  it("Remove on an upload still running drops the row, and deletes the file if it lands anyway", async () => {
    const pending = deferred<ReturnType<typeof evidenceUpload>>();
    http.authedPostForm.mockReset().mockReturnValueOnce(pending.promise);
    render(<Harness />);
    await user().upload(picker(), pdf("slow.pdf"));
    await user().click(await screen.findByRole("button", { name: "Remove slow.pdf" }));
    expect(screen.queryByText("slow.pdf")).not.toBeInTheDocument();
    expect(counts()).toBe("0/0");
    expect(http.authedDelete).not.toHaveBeenCalled();

    pending.resolve(evidenceUpload({ id: "id-late" }));
    const lateFile = rewardsServiceUrls.evidenceFile("id-late");
    await waitFor(() => expect(http.authedDelete).toHaveBeenCalledWith(lateFile, "token"));
    expect(doneIds()).toEqual([]);
    expect(screen.queryByText("slow.pdf")).not.toBeInTheDocument();
  });

  it("does not let a failed removal bring the row back or stop the form", async () => {
    http.authedDelete.mockReset().mockRejectedValue(storeDown());
    render(<Harness />);
    await user().upload(picker(), pdf("a.pdf"));
    await waitFor(() => expect(doneIds()).toHaveLength(1));
    await user().click(screen.getByRole("button", { name: "Remove a.pdf" }));
    await waitFor(() => expect(http.authedDelete).toHaveBeenCalled());
    expect(screen.queryByText("a.pdf")).not.toBeInTheDocument();
    expect(doneIds()).toEqual([]);
  });

  it("deletes nothing on unmount: the backend clears uploads that were never sent", async () => {
    const { unmount } = render(<Harness />);
    await user().upload(picker(), pdf("a.pdf"));
    await waitFor(() => expect(doneIds()).toHaveLength(1));
    unmount();
    expect(http.authedDelete).not.toHaveBeenCalled();
  });

  it("shows the form's evidence message under the zone", () => {
    render(<Harness error="Add at least one file or link." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Add at least one file or link.");
  });

  it("names a long file as text, never as markup", async () => {
    render(<Harness />);
    await user().upload(picker(), pdf("<img src=x onerror=alert(1)>.pdf"));
    expect(await screen.findByText("<img src=x onerror=alert(1)>.pdf")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  describe("status announcements", () => {
    it("gives each row one status element: Uploading… becomes Uploaded in the same node", async () => {
      const slow = deferred<ReturnType<typeof evidenceUpload>>();
      http.authedPostForm.mockReset().mockReturnValueOnce(slow.promise);
      render(<Harness />);
      await user().upload(picker(), pdf("slow.pdf"));
      const row = await screen.findByRole("listitem");
      const status = within(row).getByRole("status");
      expect(status).toHaveTextContent("Uploading…");

      slow.resolve(evidenceUpload({ id: "id-slow" }));
      await waitFor(() => expect(status).toHaveTextContent("Uploaded"));
      expect(status).not.toHaveTextContent("Uploading");
      // A live region is announced when its text changes, not when it is inserted: the node must not be replaced.
      expect(within(row).getByRole("status")).toBe(status);
    });

    it("keeps the status element on a failed row, empty, as the failure is announced by its own alert", async () => {
      http.authedPostForm.mockReset().mockRejectedValue(storeDown());
      render(<Harness />);
      await user().upload(picker(), pdf("broken.pdf"));
      const row = (await screen.findByText("broken.pdf")).closest("li") as HTMLElement;
      await waitFor(() => expect(counts()).toBe("0/1"));
      expect(within(row).getByRole("status")).toBeEmptyDOMElement();
      expect(within(row).getByRole("alert")).toBeInTheDocument();
    });
  });

  describe("focus after Remove", () => {
    /** Three finished files a.pdf, b.pdf and c.pdf. */
    async function withThree() {
      render(<Harness />);
      await user().upload(picker(), [pdf("a.pdf"), pdf("b.pdf"), pdf("c.pdf")]);
      await waitFor(() => expect(doneIds()).toHaveLength(3));
    }

    it("moves to the next row's Remove button", async () => {
      await withThree();
      await user().click(screen.getByRole("button", { name: "Remove a.pdf" }));
      expect(screen.getByRole("button", { name: "Remove b.pdf" })).toHaveFocus();
      await user().click(screen.getByRole("button", { name: "Remove b.pdf" }));
      expect(screen.getByRole("button", { name: "Remove c.pdf" })).toHaveFocus();
    });

    it("moves to Browse when the removed row was the last one", async () => {
      await withThree();
      await user().click(screen.getByRole("button", { name: "Remove c.pdf" }));
      expect(screen.getByRole("button", { name: "Browse for files" })).toHaveFocus();
    });

    it("moves to Browse when the only file is removed", async () => {
      render(<Harness />);
      await user().upload(picker(), pdf("only.pdf"));
      await waitFor(() => expect(doneIds()).toHaveLength(1));
      await user().click(screen.getByRole("button", { name: "Remove only.pdf" }));
      expect(screen.queryByText("only.pdf")).not.toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Browse for files" })).toHaveFocus();
    });
  });

  describe("while disabled, as the claim is being sent", () => {
    /** The field with files in it: one that finished and one that failed, so Remove and Retry both show. */
    async function withFiles(disabled: boolean) {
      http.authedPostForm
        .mockReset()
        .mockResolvedValueOnce(evidenceUpload({ id: "id-a" }))
        .mockRejectedValueOnce(storeDown());
      const view = render(<Harness disabled={false} />);
      await user().upload(picker(), [pdf("a.pdf"), pdf("broken.pdf")]);
      await waitFor(() => expect(counts()).toBe("0/1"));
      view.rerender(<Harness disabled={disabled} />);
      return view;
    }

    it("disables Browse, the file chooser, and Remove and Retry on every row", async () => {
      await withFiles(true);
      expect(screen.getByRole("button", { name: "Browse for files" })).toBeDisabled();
      expect(picker()).toBeDisabled();
      expect(screen.getByRole("button", { name: "Remove a.pdf" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Remove broken.pdf" })).toBeDisabled();
      expect(screen.getByRole("button", { name: "Retry broken.pdf" })).toBeDisabled();
    });

    it("takes no files dropped on the zone", async () => {
      render(<Harness disabled />);
      const zone = screen.getByText(/Drop files here or/).closest("div") as HTMLElement;
      fireEvent.drop(zone, { dataTransfer: { files: [pdf("dropped.pdf")] } });
      expect(http.authedPostForm).not.toHaveBeenCalled();
      expect(screen.queryByText("dropped.pdf")).not.toBeInTheDocument();
    });

    it("is not disabled unless told to be", async () => {
      await withFiles(false);
      expect(screen.getByRole("button", { name: "Browse for files" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Remove a.pdf" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Retry broken.pdf" })).toBeEnabled();
    });
  });
});
