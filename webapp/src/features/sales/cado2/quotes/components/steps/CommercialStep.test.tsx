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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormProvider, useForm } from "react-hook-form";
import {
  emptyDraftForm,
  type DraftFormValues,
  type LineValue,
} from "@features/sales/cado2/quotes/form/draftForm";
import CommercialStep from "./CommercialStep";

// The opportunity as Salesforce has it: its legal names (D189, D192).
const salesforce: { opportunities: unknown[] } = { opportunities: [] };

vi.mock("@features/sales/cado2/quotes/api/useQuoteApi", () => ({
  useAccountOpportunities: () => ({ data: salesforce.opportunities, isPending: false, error: null }),
  useOpportunityContacts: () => ({
    data: [],
    isPending: false,
    isFetching: false,
    error: null,
  }),
}));

const line = (discount: string): LineValue => ({
  lineId: null,
  pricebookEntryId: "01uA",
  productName: "API Control Plane",
  productCode: "APIM-CP",
  productDescription: "",
  pricebookId: "01sA",
  pricebookName: "FY26 USD",
  unitPrice: "1000",
  category: "SUBSCRIPTION",
  recurring: true,
  classification: "PS",
  unitOfMeasure: "Gateways",
  quantity: "1",
  discount,
  yearNumber: 1,
  startDate: "",
  endDate: "",
  salesPrice: "",
  key: `k-${Math.random()}`,
});

function Harness({ lines, values = {} }: { lines: LineValue[]; values?: Partial<DraftFormValues> }) {
  const form = useForm<DraftFormValues>({
    defaultValues: { ...emptyDraftForm(), lines, ...values },
  });
  return (
    <FormProvider {...form}>
      <CommercialStep />
    </FormProvider>
  );
}

// D141: the justification moved to Review, just above Submit.
describe("CommercialStep — justification", () => {
  it("is no longer on Commercials", () => {
    render(<Harness lines={[line("18")]} />);
    expect(screen.queryByRole("textbox", { name: /^Justification/ })).toBeNull();
  });
});

// D86: Commercials opens with billing and payment terms, billing right above Terms.
describe("CommercialStep — Commercials", () => {
  // The terms moved to the Legal step.
  it("orders billing, payment terms, then bill to with the PO number", () => {
    render(<Harness lines={[line("0")]} />);
    const regions = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"));
    expect(regions.slice(0, 3)).toEqual(["Billing Frequency", "Payment Terms", "Bill To"]);
    expect(regions).not.toContain("Terms");
    expect(screen.queryByRole("region", { name: "Payment" })).toBeNull();
    const billTo = within(screen.getByRole("region", { name: "Bill To" }));
    expect(billTo.getByRole("textbox", { name: "PO number (optional)" })).toBeInTheDocument();
  });

  // D165: an optional legal contact, under the security contact on Ship To.
  it("offers a legal contact under the security contact", () => {
    render(<Harness lines={[line("0")]} />);
    const shipTo = within(screen.getByRole("region", { name: "Ship To" }));
    const text = shipTo.getByText("Security contact (optional)").compareDocumentPosition(shipTo.getByText("Legal contact (optional)"));
    expect(text & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(shipTo.getByText(/Receives legal notices/)).toBeInTheDocument();
  });

  // D88: services-only quotes choose their billing too. The special-terms
  // to-do now sits on the Legal step, with the switch.
  it("asks for the billing frequency when no product recurs", () => {
    render(<Harness lines={[{ ...line("0"), recurring: false }]} values={{ billingFrequency: "SPECIAL_TERMS" }} />);
    expect(screen.getByRole("region", { name: "Billing Frequency" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Payment Terms" })).toBeInTheDocument();
    expect(screen.queryByText(/Billing says See Special Terms/)).toBeNull();
  });
});

// D189, D192: the legal entity is pre-filled from Salesforce's Invoiced to
// Legal Name, and the AM can change it.
describe("CommercialStep — legal entity", () => {
  const NO_LEGAL_NAME = "Legal name isn't set in Salesforce.";
  const partner = { id: "001P", name: "Northbridge Solutions", role: "Reseller", recordType: null, billingAddress: null };
  const opportunity = (customerLegalName: string, partnerLegalName: string) => ({
    id: "006A",
    dealType: "PARTNER",
    customerLegalName,
    partner: { ...partner, legalName: partnerLegalName },
  });
  const deal = { accountId: "001A", opportunityId: "006A", dealType: "PARTNER" as const, partner };
  const billToRegion = () => within(screen.getByRole("region", { name: "Bill To" }));
  const shipToRegion = () => within(screen.getByRole("region", { name: "Ship To" }));
  beforeEach(() => {
    salesforce.opportunities = [opportunity("Contoso Pharmaceuticals Inc.", "Northbridge Solutions Ltd")];
  });

  it("pre-fills the legal entity from Salesforce, editable", async () => {
    const billTo = { ...emptyDraftForm().billTo, companyName: "Northbridge Solutions Ltd" };
    render(<Harness lines={[line("0")]} values={{ ...deal, billTo }} />);
    const field = billToRegion().getByRole("textbox", { name: /^Legal entity/ });
    expect(field).toHaveValue("Northbridge Solutions Ltd");
    expect(field).not.toHaveAttribute("readonly");
    expect(billToRegion().queryByText(NO_LEGAL_NAME)).toBeNull();

    const user = userEvent.setup();
    await user.clear(field);
    await user.type(field, "Northbridge Solutions (EMEA) Ltd");
    expect(field).toHaveValue("Northbridge Solutions (EMEA) Ltd");
  });

  it("warns while Salesforce has none, until the AM types it", async () => {
    salesforce.opportunities = [opportunity("", "  ")];
    render(<Harness lines={[line("0")]} values={deal} />);
    const field = billToRegion().getByRole("textbox", { name: /^Legal entity/ });
    expect(field).toHaveValue("");
    expect(billToRegion().getByText(NO_LEGAL_NAME)).toBeInTheDocument();
    expect(shipToRegion().getByText(NO_LEGAL_NAME)).toBeInTheDocument();

    await userEvent.setup().type(field, "Northbridge Solutions Ltd");
    expect(billToRegion().queryByText(NO_LEGAL_NAME)).toBeNull();
  });

  // One the AM emptied is just required, like the other fields.
  it("says nothing about Salesforce when the AM empties one it has", async () => {
    const billTo = { ...emptyDraftForm().billTo, companyName: "Northbridge Solutions Ltd" };
    render(<Harness lines={[line("0")]} values={{ ...deal, billTo }} />);
    await userEvent.setup().clear(billToRegion().getByRole("textbox", { name: /^Legal entity/ }));
    expect(billToRegion().queryByText(NO_LEGAL_NAME)).toBeNull();
  });

  it("says nothing about Salesforce while the opportunity isn't known", () => {
    salesforce.opportunities = [];
    render(<Harness lines={[line("0")]} values={deal} />);
    expect(screen.queryByText(NO_LEGAL_NAME)).toBeNull();
  });
});

// D205: the bill-to signs unless the AM names another company.
describe("CommercialStep — signing party", () => {
  it("is the bill-to by default, and asks for a name once unticked", async () => {
    const user = userEvent.setup();
    render(<Harness lines={[line("0")]} values={{ billTo: { ...emptyDraftForm().billTo, companyName: "Acme Inc" } }} />);

    const same = screen.getByRole("checkbox", { name: "Same as bill to (Acme Inc)" });
    expect(same).toBeChecked();
    expect(screen.queryByRole("textbox", { name: "Signing party" })).toBeNull();

    await user.click(same);
    await user.type(screen.getByRole("textbox", { name: "Signing party" }), "Acme Marketplace");
    expect(screen.getByRole("textbox", { name: "Signing party" })).toHaveValue("Acme Marketplace");
  });

  it("opens with the name when the saved quote has one", () => {
    render(
      <Harness
        lines={[line("0")]}
        values={{ billTo: { ...emptyDraftForm().billTo, companyName: "Acme Inc" }, signatorySameAsBillTo: false, signatoryName: "Acme Marketplace" }}
      />,
    );
    expect(screen.getByRole("checkbox", { name: "Same as bill to (Acme Inc)" })).not.toBeChecked();
    expect(screen.getByRole("textbox", { name: "Signing party" })).toHaveValue("Acme Marketplace");
  });
});
