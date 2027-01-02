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

// The Documents dialog: a new joiner's personal details and uploaded files as
// People Ops read them, and Mark as verified / Undo verification. The People
// App's hooks and the file helpers are faked; everything else is real.

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@api/http";
import type { CandidatePersonalDetails, NewJoiner, NewJoinerDocuments } from "../api/peopleOpsTypes";

const state = vi.hoisted(() => ({
  data: undefined as unknown,
  isPending: false,
  isError: false,
  error: null as unknown,
  refetch: vi.fn(),
  asked: [] as unknown[],
}));
const mutations = vi.hoisted(() => ({
  verify: { mutateAsync: vi.fn(), isPending: false },
  undo: { mutateAsync: vi.fn(), isPending: false },
}));
vi.mock("../api/useNewJoinerDocuments", () => ({
  useNewJoinerDocuments: (id: unknown) => {
    state.asked.push(id);
    return state;
  },
  useVerifyDocuments: () => mutations.verify,
  useUndoVerification: () => mutations.undo,
}));
const files = vi.hoisted(() => ({
  fetchDocumentPreview: vi.fn(),
  downloadDocumentFile: vi.fn(),
}));
vi.mock("./documentFiles", () => files);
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
const { default: NewJoinerDocumentsDialog } = await import("./NewJoinerDocumentsDialog");

const JOINER = {
  offerId: 7,
  candidateVacancyId: 42,
  firstName: "Jane",
  lastName: "Doe",
  personalEmail: "jane@example.com",
  position: "Software Engineer",
  offerType: "General",
  employmentType: "Permanent",
  offerCountry: "LK",
  offerLocation: "Colombo",
  startDate: "2027-01-05",
  acceptedOn: "2026-12-10",
  onboardingEmailStatus: "SENT",
  documentsStatus: "READY",
} satisfies NewJoiner;

const DETAILS: CandidatePersonalDetails = {
  title: "Ms",
  firstName: "Jane",
  lastName: "Doe",
  fullName: "Jane Marie Doe",
  nicOrPassport: "N1234567",
  dob: "1998-03-09",
  gender: "Female",
  nationality: "Sri Lankan",
  personalPhone: "+94 77 000 0000",
  residentNumber: null,
  addressLine1: "1 Example Road",
  addressLine2: null,
  city: "Colombo",
  stateOrProvince: null,
  postalCode: "00100",
  country: "Sri Lanka",
};

const DOCUMENTS: NewJoinerDocuments = {
  status: "READY",
  personalDetails: DETAILS,
  documents: [
    { name: "NIC", file: { name: "NIC.pdf", size: 2048, uploadedOn: "2026-12-19 21:50:34" } },
    { name: "Photo", file: { name: "Photo.png", size: 3 * 1024 * 1024, uploadedOn: "2026-12-19 21:51:00" } },
    { name: "Form", file: { name: "Form.docx", size: 979, uploadedOn: "2026-12-19 21:52:00" } },
    { name: "Sheet", file: { name: "Sheet.xlsx", size: 1637, uploadedOn: "2026-12-19 21:53:00" } },
    { name: "Birth certificate", file: null },
  ],
  verifiedBy: null,
  verifiedOn: null,
  recruiter: "recruiter@example.com",
};
const VERIFIED: NewJoinerDocuments = {
  ...DOCUMENTS,
  status: "VERIFIED",
  verifiedBy: "hr@example.com",
  verifiedOn: "2026-12-20 09:05:00",
};

const dialog = () => screen.getByRole("dialog", { name: /Documents/ });
const button = (name: string) => within(dialog()).getByRole("button", { name });
// A document's row, by the document's name.
const row = (name: string) => within(dialog()).getByRole("listitem", { name });

function open(documents: NewJoinerDocuments = DOCUMENTS, onClose = vi.fn()) {
  state.data = documents;
  render(<NewJoinerDocumentsDialog joiner={JOINER} onClose={onClose} />);
  return onClose;
}

beforeEach(() => {
  Object.assign(state, { data: undefined, isPending: false, isError: false, error: null, refetch: vi.fn(), asked: [] });
  for (const mutation of Object.values(mutations)) {
    mutation.mutateAsync.mockReset();
    mutation.mutateAsync.mockResolvedValue(undefined);
    mutation.isPending = false;
  }
  files.fetchDocumentPreview.mockReset();
  files.downloadDocumentFile.mockReset();
  files.downloadDocumentFile.mockResolvedValue(undefined);
});

describe("the header", () => {
  it("asks for the joiner's documents and names them, with the status and the recruiter", () => {
    open();
    expect(state.asked).toContain(42);
    expect(within(dialog()).getByRole("heading", { name: /Documents/ })).toBeInTheDocument();
    expect(within(dialog()).getByText("Jane Doe")).toBeInTheDocument();
    expect(within(dialog()).getByText("Ready to verify")).toBeInTheDocument();
    expect(within(dialog()).getByText("recruiter@example.com")).toBeInTheDocument();
  });

  it("says when the template has no recruiter", () => {
    open({ ...DOCUMENTS, recruiter: null });
    expect(within(dialog()).getByText("No recruiter")).toBeInTheDocument();
  });

  it("is closed while no joiner is picked", () => {
    render(<NewJoinerDocumentsDialog joiner={null} onClose={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(state.asked.every((id) => id === null)).toBe(true);
  });

  it("shows that it is loading, and offers a retry when loading fails", async () => {
    state.isPending = true;
    const { unmount } = render(<NewJoinerDocumentsDialog joiner={JOINER} onClose={vi.fn()} />);
    expect(within(dialog()).getByLabelText("Loading the documents")).toBeInTheDocument();
    unmount();
    Object.assign(state, {
      isPending: false,
      isError: true,
      error: new HttpError("https://people.test/x", 500, JSON.stringify({ message: "Boom" })),
    });
    render(<NewJoinerDocumentsDialog joiner={JOINER} onClose={vi.fn()} />);
    expect(within(dialog()).getByText(/Couldn't load the documents\./)).toBeInTheDocument();
    await userEvent.click(button("Retry"));
    expect(state.refetch).toHaveBeenCalled();
  });
});

describe("closing and reopening", () => {
  it("asks for nothing while closed, and again on each opening, with no old error", async () => {
    mutations.verify.mutateAsync.mockRejectedValue(
      new HttpError("https://people.test/v", 409, JSON.stringify({ message: "The documents aren't ready to verify." })),
    );
    state.data = DOCUMENTS;
    const { rerender } = render(<NewJoinerDocumentsDialog joiner={JOINER} onClose={vi.fn()} />);
    await userEvent.click(button("Mark as verified"));
    expect(await within(dialog()).findByRole("alert")).toBeInTheDocument();

    state.asked = [];
    rerender(<NewJoinerDocumentsDialog joiner={null} onClose={vi.fn()} />);
    expect(state.asked.length).toBeGreaterThan(0);
    expect(state.asked.every((id) => id === null)).toBe(true);

    state.asked = [];
    rerender(<NewJoinerDocumentsDialog joiner={JOINER} onClose={vi.fn()} />);
    expect(state.asked).toContain(42);
    expect(within(dialog()).queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("a step that isn't open", () => {
  it("says the onboarding email hasn't been sent, with nothing to verify", () => {
    open({ ...DOCUMENTS, status: "NOT_OPEN", personalDetails: null, documents: [], recruiter: null });
    expect(within(dialog()).getByText("The onboarding email hasn't been sent yet")).toBeInTheDocument();
    expect(within(dialog()).queryByRole("button", { name: "Mark as verified" })).not.toBeInTheDocument();
    expect(within(dialog()).queryByRole("button", { name: "Undo verification" })).not.toBeInTheDocument();
  });
});

describe("personal details", () => {
  it("shows the four groups, with — for a blank", () => {
    open();
    for (const group of ["Name", "Identity", "Contact", "Address"]) {
      expect(within(dialog()).getByRole("heading", { name: group })).toBeInTheDocument();
    }
    expect(within(dialog()).getByText("Jane Marie Doe")).toBeInTheDocument();
    expect(within(dialog()).getByText("9 Mar 1998")).toBeInTheDocument();
    expect(within(dialog()).getByText("N1234567")).toBeInTheDocument();
    expect(within(dialog()).queryByText("Emergency contacts")).toBeNull();
    // resident number, address line 2, state / province
    expect(within(dialog()).getAllByText("—")).toHaveLength(3);
  });

  it("says so when nothing is saved yet", () => {
    open({ ...DOCUMENTS, status: "NOT_STARTED", personalDetails: null, documents: [{ name: "NIC", file: null }] });
    expect(within(dialog()).getByText("No personal details saved yet.")).toBeInTheDocument();
    expect(within(dialog()).getByText("0 of 1 uploaded")).toBeInTheDocument();
    expect(row("NIC")).toHaveTextContent("Not uploaded");
  });
});

describe("documents", () => {
  it("lists each document in order, with how many have a file", () => {
    open();
    expect(within(dialog()).getByText("4 of 5 uploaded")).toBeInTheDocument();
    const names = within(within(dialog()).getByRole("list", { name: "Documents" }))
      .getAllByRole("listitem")
      .map((item) => item.getAttribute("aria-label"));
    expect(names).toEqual(["NIC", "Photo", "Form", "Sheet", "Birth certificate"]);
  });

  it("shows a document's file with its size and upload date", () => {
    open();
    expect(row("NIC")).toHaveTextContent("NIC.pdf");
    expect(row("NIC")).toHaveTextContent("2 KB");
    expect(row("NIC")).toHaveTextContent("19 Dec 2026, 13:50");
    expect(row("Photo")).toHaveTextContent("3 MB");
  });

  it("says Not uploaded for a document with no file, with nothing to open", () => {
    open();
    expect(row("Birth certificate")).toHaveTextContent("Not uploaded");
    expect(within(row("Birth certificate")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("says when no documents were asked for", () => {
    open({ ...DOCUMENTS, documents: [] });
    expect(within(dialog()).getByText("No documents were asked for.")).toBeInTheDocument();
    expect(within(dialog()).queryByText(/of 0 uploaded/)).not.toBeInTheDocument();
  });

  it("offers View for PDFs and images, and Download for the rest", () => {
    open();
    expect(within(row("NIC")).getByRole("button", { name: "View NIC.pdf" })).toBeInTheDocument();
    expect(within(row("Photo")).getByRole("button", { name: "View Photo.png" })).toBeInTheDocument();
    expect(within(row("Form")).queryByRole("button", { name: /View/ })).not.toBeInTheDocument();
    expect(within(row("Form")).getByRole("button", { name: "Download Form.docx" })).toBeInTheDocument();
    expect(within(row("Sheet")).getByRole("button", { name: "Download Sheet.xlsx" })).toBeInTheDocument();
  });

  it("opens a PDF in the viewer, fetched from its own address", async () => {
    open();
    await userEvent.click(within(row("NIC")).getByRole("button", { name: "View NIC.pdf" }));
    // The stand-in isn't in a portal, so the open dialog hides it from the role queries.
    const viewer = screen.getByRole("dialog", { name: "Viewer", hidden: true });
    expect(viewer).toHaveTextContent("NIC.pdf");
    await userEvent.click(within(viewer).getByRole("button", { name: "Load it", hidden: true }));
    await waitFor(() =>
      expect(files.fetchDocumentPreview).toHaveBeenCalledWith(expect.stringContaining("/new-joiners/42/documents/files/NIC.pdf"), "tok"),
    );
    await userEvent.click(within(viewer).getByRole("button", { name: "Close viewer", hidden: true }));
    expect(screen.queryByRole("dialog", { name: "Viewer", hidden: true })).not.toBeInTheDocument();
  });

  it("encodes an awkward file name in the address, and downloads it under the raw name", async () => {
    const awkward = "My ID #1 100% é.pdf";
    open({ ...DOCUMENTS, documents: [{ name: "ID", file: { name: awkward, size: 10, uploadedOn: "2026-12-19 21:50:34" } }] });
    const encoded = "My%20ID%20%231%20100%25%20%C3%A9.pdf";
    await userEvent.click(within(row("ID")).getByRole("button", { name: `View ${awkward}` }));
    await userEvent.click(within(screen.getByRole("dialog", { name: "Viewer", hidden: true })).getByRole("button", { name: "Load it", hidden: true }));
    await waitFor(() => expect(files.fetchDocumentPreview).toHaveBeenCalled());
    expect(files.fetchDocumentPreview.mock.calls[0]![0]).toBe(peopleServiceUrls.newJoinerDocumentFile(42, awkward));
    expect(files.fetchDocumentPreview.mock.calls[0]![0]).toMatch(new RegExp(`/new-joiners/42/documents/files/${encoded}$`));
    files.fetchDocumentPreview.mockReset();
  });

  it("downloads an awkward file name from its encoded address, saved under the raw name", async () => {
    const awkward = "My ID #1 100% é.docx";
    open({ ...DOCUMENTS, documents: [{ name: "ID", file: { name: awkward, size: 10, uploadedOn: "2026-12-19 21:50:34" } }] });
    await userEvent.click(within(row("ID")).getByRole("button", { name: `Download ${awkward}` }));
    await waitFor(() => expect(files.downloadDocumentFile).toHaveBeenCalled());
    const [url, token, name] = files.downloadDocumentFile.mock.calls[0]!;
    expect(url).toBe(peopleServiceUrls.newJoinerDocumentFile(42, awkward));
    expect(url).toMatch(/\/files\/My%20ID%20%231%20100%25%20%C3%A9\.docx$/);
    expect([token, name]).toEqual(["tok", awkward]);
  });

  it("downloads a DOCX under its own name", async () => {
    open();
    await userEvent.click(within(row("Form")).getByRole("button", { name: "Download Form.docx" }));
    await waitFor(() =>
      expect(files.downloadDocumentFile).toHaveBeenCalledWith(
        expect.stringContaining("/new-joiners/42/documents/files/Form.docx"),
        "tok",
        "Form.docx",
      ),
    );
  });

  it("says why a download failed", async () => {
    files.downloadDocumentFile.mockRejectedValue(new HttpError("https://people.test/f", 404, JSON.stringify({ message: "No such file" })));
    open();
    await userEvent.click(within(row("Form")).getByRole("button", { name: "Download Form.docx" }));
    expect(await within(dialog()).findByText(/No such file/)).toBeInTheDocument();
  });
});

describe("verifying", () => {
  it("shows Mark as verified only for READY, and calls verify", async () => {
    open();
    expect(within(dialog()).queryByRole("button", { name: "Undo verification" })).not.toBeInTheDocument();
    await userEvent.click(button("Mark as verified"));
    expect(mutations.verify.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("offers neither while the joiner is still filling it in", () => {
    open({ ...DOCUMENTS, status: "IN_PROGRESS" });
    expect(within(dialog()).queryByRole("button", { name: "Mark as verified" })).not.toBeInTheDocument();
    expect(within(dialog()).queryByRole("button", { name: "Undo verification" })).not.toBeInTheDocument();
  });

  it("is off while the request is on its way, so a double-click can't send two", () => {
    mutations.verify.isPending = true;
    open();
    expect(button("Mark as verified")).toBeDisabled();
  });

  it("shows the server's message, such as a 409", async () => {
    mutations.verify.mutateAsync.mockRejectedValue(
      new HttpError("https://people.test/v", 409, JSON.stringify({ message: "The documents aren't ready to verify." })),
    );
    open();
    await userEvent.click(button("Mark as verified"));
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("The documents aren't ready to verify.");
  });
});

describe("undoing a verification", () => {
  it("shows who verified and when, and Undo only for VERIFIED", () => {
    open(VERIFIED);
    expect(within(dialog()).getByText("Verified by hr@example.com on 20 Dec 2026, 01:05")).toBeInTheDocument();
    expect(within(dialog()).queryByRole("button", { name: "Mark as verified" })).not.toBeInTheDocument();
  });

  it("asks first, then calls undo", async () => {
    open(VERIFIED);
    await userEvent.click(button("Undo verification"));
    expect(mutations.undo.mutateAsync).not.toHaveBeenCalled();
    const asked = screen.getByRole("dialog", { name: "Undo the verification?" });
    await userEvent.click(within(asked).getByRole("button", { name: "Undo verification" }));
    expect(mutations.undo.mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("is off while the request is on its way", () => {
    mutations.undo.isPending = true;
    open(VERIFIED);
    expect(button("Undo verification")).toBeDisabled();
  });
});
