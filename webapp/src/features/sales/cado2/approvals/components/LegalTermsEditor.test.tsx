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

import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LegalView } from "@features/sales/cado2/quotes/api/quoteTypes";
import LegalTermsEditor from "./LegalTermsEditor";

const write = { mutate: vi.fn(), isPending: false, error: null as unknown };
vi.mock("@features/sales/cado2/quotes/api/useQuoteApi", () => ({ useWriteLegalTerms: () => write }));
// The rich-text editor as a plain text box, so the test can type into it.
vi.mock("@features/sales/cado2/components/legal-rich-text/LegalRichTextField", () => ({
  default: ({ label, value, onChange, helperText }: { label: string; value: string; onChange: (v: string) => void; helperText?: string }) => (
    <>
      <textarea aria-label={label} defaultValue={value} onChange={(e) => onChange(e.target.value)} />
      {helperText ? <p>{helperText}</p> : null}
    </>
  ),
}));

const legal: LegalView = {
  onPrem: true, saas: true, onPremNonStandard: false, saasNonStandard: true,
  contractName: "Value Added Reseller", partnerName: "Acme Reseller", contractDate: "2024-03-12",
  sections: {
    blocks: [{ kind: "ONPREM", nonStandard: false, text: "Standard." }, { kind: "SAAS", nonStandard: true, text: "" }],
    notices: [], contractName: "Value Added Reseller",
  },
  specialTerms: "AM's wording", specialTermsByLegal: false, amSpecialTerms: "AM's wording", frozen: true,
};

// Legal writes the governing terms and the special terms (D139, D204).
describe("LegalTermsEditor", () => {
  it("lets Legal write the non-standard terms and reword the special terms, then saves them", async () => {
    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={legal} />);
    const user = userEvent.setup();
    expect(screen.getByText(/Value Added Reseller · Acme Reseller · 2024-03-12/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /On-premises products/ })).toBeNull(); // standard: nothing to write
    const saveButton = screen.getByRole("button", { name: "Save terms" });
    expect(saveButton).toBeDisabled();

    await user.type(screen.getByRole("textbox", { name: /SaaS products: governing terms/ }), "Bespoke SaaS terms.");
    const special = screen.getByRole("textbox", { name: "Special terms" });
    await user.clear(special);
    await user.type(special, "Legal's wording");
    await user.click(saveButton);
    expect(write.mutate).toHaveBeenCalledWith(
      { onPremTerms: undefined, saasTerms: "Bespoke SaaS terms.", specialTerms: "Legal's wording" },
      expect.anything(),
    );
  });

  // D204: a standard block shows its text; Edit starts Legal's wording from it.
  it("lets Legal edit a standard block, starting from the standard text", async () => {
    const user = userEvent.setup();
    write.mutate.mockClear();
    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={legal} part="governing" />);
    expect(screen.getByText("Standard.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const onPrem = screen.getByRole("textbox", { name: /On-premises products: governing terms/ });
    expect(onPrem).toHaveValue("Standard.");
    expect(screen.getByText("Your wording replaces the standard terms on the order form.")).toBeInTheDocument();
    await user.type(onPrem, " Amended.");
    await user.click(screen.getByRole("button", { name: "Save governing terms" }));
    expect(write.mutate).toHaveBeenLastCalledWith(
      { onPremNonStandard: true, onPremTerms: "Standard. Amended.", saasTerms: "" },
      expect.anything(),
    );
  });

  // D204: Legal puts the standard text back, also on a block the AM marked non-standard.
  it("puts the standard text back on a non-standard block", async () => {
    const user = userEvent.setup();
    write.mutate.mockClear();
    const withStandard: LegalView = {
      ...legal,
      sections: { ...legal.sections, blocks: [legal.sections.blocks[0], { kind: "SAAS", nonStandard: true, text: "", standard: "SaaS standard." }] },
    };
    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={withStandard} part="governing" />);
    const save = screen.getByRole("button", { name: "Save governing terms" });
    expect(save).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Use standard text" }));
    expect(screen.queryByRole("textbox", { name: /SaaS products/ })).toBeNull();
    expect(screen.getByText("SaaS standard.")).toBeInTheDocument();
    await user.click(save);
    expect(write.mutate).toHaveBeenLastCalledWith({ saasNonStandard: false }, expect.anything());
  });

  // An unsaved draft survives switching a block back to standard and on again.
  it("keeps an unsaved draft through Use standard text and Edit", async () => {
    const user = userEvent.setup();
    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={legal} part="governing" />);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.type(screen.getByRole("textbox", { name: /On-premises products/ }), " Draft.");
    await user.click(screen.getAllByRole("button", { name: "Use standard text" })[0]);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("textbox", { name: /On-premises products/ })).toHaveValue("Standard. Draft.");
  });

  // D204: special terms the AM didn't add; they need words to save.
  it("lets Legal add special terms when the AM had none", async () => {
    const user = userEvent.setup();
    write.mutate.mockClear();
    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={{ ...legal, specialTerms: null, amSpecialTerms: null }} part="special" />);
    expect(screen.getByText("No special terms.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add special terms" }));
    const save = screen.getByRole("button", { name: "Save special terms" });
    expect(save).toBeDisabled(); // no words yet
    await user.type(screen.getByRole("textbox", { name: "Special terms" }), "Added by Legal.");
    await user.click(save);
    expect(write.mutate).toHaveBeenLastCalledWith({ specialTermsOn: true, specialTerms: "Added by Legal." }, expect.anything());
  });

  // D204: Legal removes only the special terms they added.
  it("removes special terms Legal added, but not the AM's", async () => {
    const user = userEvent.setup();
    write.mutate.mockClear();
    const { unmount } = render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={legal} part="special" />);
    expect(screen.queryByRole("button", { name: "Remove special terms" })).toBeNull();
    unmount();

    const added: LegalView = { ...legal, specialTerms: "Added by Legal.", amSpecialTerms: null, specialTermsAddedByLegal: true, specialTermsByLegal: true };
    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={added} part="special" />);
    await user.click(screen.getByRole("button", { name: "Remove special terms" }));
    expect(screen.getByText("The special terms will be removed when you save.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save special terms" }));
    expect(write.mutate).toHaveBeenLastCalledWith({ specialTermsOn: false }, expect.anything());
  });

  // D129: under Legal's lens each is written in its own place and saved on its own.
  it("writes only the governing terms, or only the special terms, under the lens", async () => {
    const user = userEvent.setup();
    write.mutate.mockClear();
    const { unmount } = render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={legal} part="governing" />);
    expect(screen.queryByRole("textbox", { name: "Special terms" })).toBeNull();
    await user.type(screen.getByRole("textbox", { name: /SaaS products: governing terms/ }), "Bespoke SaaS terms.");
    await user.click(screen.getByRole("button", { name: "Save governing terms" }));
    expect(write.mutate).toHaveBeenLastCalledWith({ onPremTerms: undefined, saasTerms: "Bespoke SaaS terms.", specialTerms: undefined }, expect.anything());
    unmount();

    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={legal} part="special" />);
    expect(screen.queryByRole("textbox", { name: /governing terms/ })).toBeNull();
    expect(screen.queryByText(/Value Added Reseller · Acme Reseller/)).toBeNull();
    const special = screen.getByRole("textbox", { name: "Special terms" });
    await user.clear(special);
    await user.type(special, "Legal's wording");
    await user.click(screen.getByRole("button", { name: "Save special terms" }));
    expect(write.mutate).toHaveBeenLastCalledWith({ onPremTerms: undefined, saasTerms: undefined, specialTerms: "Legal's wording" }, expect.anything());
  });

  it("says Saved after a save, until the next change", async () => {
    const user = userEvent.setup();
    write.mutate.mockImplementation((_body: unknown, opts?: { onSuccess?: () => void }) => opts?.onSuccess?.());
    render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={legal} part="special" />);
    const special = screen.getByRole("textbox", { name: "Special terms" });
    await user.type(special, " more");
    await user.click(screen.getByRole("button", { name: "Save special terms" }));
    expect(screen.getByRole("status")).toHaveTextContent("Saved on this version");
    expect(screen.getByRole("button", { name: "Save special terms" })).toBeDisabled();
    await user.type(special, "!");
    expect(screen.queryByRole("status")).toBeNull();
    write.mutate.mockReset();
  });

  // D166: written by Legal in an earlier version, and not changed since.
  it("says Legal wrote the terms in an earlier version, until they're changed", async () => {
    const carried: LegalView = {
      ...legal,
      sections: { ...legal.sections, blocks: [legal.sections.blocks[0], { kind: "SAAS", nonStandard: true, text: "Bespoke SaaS terms." }] },
      saasTermsFromVersion: 1,
      specialTerms: "Legal's wording",
      amSpecialTerms: "Legal's wording",
      specialTermsFromVersion: 1,
    };
    render(<LegalTermsEditor quoteId={7} versionNumber={2} legal={carried} />);
    expect(screen.getByText("Written by Legal in version 1.")).toBeInTheDocument();
    expect(screen.getByText("Written by Legal in version 1. Change the wording only if it needs it.")).toBeInTheDocument();

    await userEvent.setup().type(screen.getByRole("textbox", { name: /SaaS products: governing terms/ }), " Changed.");
    expect(screen.queryByText("Written by Legal in version 1.")).toBeNull();
  });

  it("says so for the on-premises terms too, each block on its own", () => {
    const both: LegalView = {
      ...legal,
      onPremNonStandard: true,
      sections: {
        ...legal.sections,
        blocks: [
          { kind: "ONPREM", nonStandard: true, text: "Bespoke on-prem terms." },
          { kind: "SAAS", nonStandard: true, text: "New SaaS terms." },
        ],
      },
      onPremTermsFromVersion: 1,
      saasTermsFromVersion: null,
      specialTerms: null,
    };
    render(<LegalTermsEditor quoteId={7} versionNumber={2} legal={both} />);
    expect(screen.getAllByText("Written by Legal in version 1.")).toHaveLength(1); // on-premises only
    expect(screen.getByText("The AM marked these non-standard: write the terms that apply to this customer.")).toBeInTheDocument(); // SaaS
  });

  // Review of the change: only what Legal clicked or typed counts.
  describe("only real changes", () => {
    const written: LegalView = {
      ...legal,
      sections: { ...legal.sections, blocks: [legal.sections.blocks[0], { kind: "SAAS", nonStandard: true, text: "Bespoke.", standard: "SaaS standard." }] },
    };

    it("doesn't count opening Edit to read a standard block", async () => {
      const user = userEvent.setup();
      write.mutate.mockClear();
      render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={written} part="governing" />);
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByRole("button", { name: "Save governing terms" })).toBeDisabled();
      await user.type(screen.getByRole("textbox", { name: /SaaS products/ }), " More.");
      await user.click(screen.getByRole("button", { name: "Save governing terms" }));
      expect(write.mutate).toHaveBeenLastCalledWith({ onPremTerms: undefined, saasTerms: "Bespoke. More." }, expect.anything());
    });

    it("doesn't save a block Legal emptied", async () => {
      const user = userEvent.setup();
      render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={written} part="governing" />);
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.clear(screen.getByRole("textbox", { name: /On-premises products/ }));
      expect(screen.getByRole("button", { name: "Save governing terms" })).toBeDisabled();
      await user.clear(screen.getByRole("textbox", { name: /SaaS products/ }));
      expect(screen.getByRole("button", { name: "Save governing terms" })).toBeDisabled();
    });

    it("keeps an emptied draft through Use standard text and Edit", async () => {
      const user = userEvent.setup();
      render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={written} part="governing" />);
      await user.click(screen.getByRole("button", { name: "Edit" }));
      await user.clear(screen.getByRole("textbox", { name: /On-premises products/ }));
      await user.click(screen.getAllByRole("button", { name: "Use standard text" })[0]);
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByRole("textbox", { name: /On-premises products/ })).toHaveValue("");
    });

    it("keeps edits made while a save was running", async () => {
      const user = userEvent.setup();
      let finish = () => {};
      write.mutate.mockImplementationOnce((_body: unknown, opts: { onSuccess: () => void }) => {
        finish = opts.onSuccess;
      });
      const added: LegalView = { ...legal, specialTerms: "Added by Legal.", amSpecialTerms: null, specialTermsAddedByLegal: true, specialTermsByLegal: true };
      render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={added} part="special" />);
      await user.click(screen.getByRole("button", { name: "Remove special terms" }));
      await user.click(screen.getByRole("button", { name: "Save special terms" }));
      await user.click(screen.getByRole("button", { name: "Keep them" }));
      await user.type(screen.getByRole("textbox", { name: "Special terms" }), " Reworded.");
      act(() => finish());
      expect(screen.queryByText("Saved on this version")).toBeNull();
      expect(screen.getByRole("button", { name: "Save special terms" })).toBeEnabled();
      expect(screen.getByRole("textbox", { name: "Special terms" })).toHaveValue("Added by Legal. Reworded.");
    });

    it("keeps a governing draft started while Use standard text was saving", async () => {
      const user = userEvent.setup();
      let finish = () => {};
      write.mutate.mockImplementationOnce((_body: unknown, opts: { onSuccess: () => void }) => {
        finish = opts.onSuccess;
      });
      render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={written} part="governing" />);
      await user.click(screen.getByRole("button", { name: "Use standard text" }));
      await user.click(screen.getByRole("button", { name: "Save governing terms" }));
      expect(write.mutate).toHaveBeenLastCalledWith({ saasNonStandard: false, onPremTerms: undefined, saasTerms: undefined }, expect.anything());
      await user.click(screen.getAllByRole("button", { name: "Edit" })[1]);
      await user.type(screen.getByRole("textbox", { name: /SaaS products/ }), " Again.");
      act(() => finish());
      expect(screen.queryByText("Saved on this version")).toBeNull();
      expect(screen.getByRole("textbox", { name: /SaaS products/ })).toHaveValue("Bespoke. Again.");
      expect(screen.getByRole("button", { name: "Save governing terms" })).toBeEnabled();
    });

    it("follows special terms another session saved meanwhile", () => {
      const none: LegalView = { ...legal, specialTerms: null, amSpecialTerms: null };
      const { rerender } = render(<LegalTermsEditor quoteId={7} versionNumber={1} legal={none} part="special" />);
      expect(screen.getByText("No special terms.")).toBeInTheDocument();
      rerender(
        <LegalTermsEditor
          quoteId={7}
          versionNumber={1}
          legal={{ ...none, specialTerms: "From the other session.", specialTermsAddedByLegal: true, specialTermsByLegal: true }}
          part="special"
        />,
      );
      expect(screen.queryByText("The special terms will be removed when you save.")).toBeNull();
      expect(screen.getByRole("textbox", { name: "Special terms" })).toHaveValue("From the other session.");
      expect(screen.getByRole("button", { name: "Save special terms" })).toBeDisabled();
    });
  });
});
