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
import { render, screen, within } from "@testing-library/react";
import { FormProvider, useForm } from "react-hook-form";
import {
  emptyDraftForm,
  type DraftFormValues,
  type LineValue,
} from "@features/sales/cado2/quotes/form/draftForm";
import CommercialStep from "./CommercialStep";

vi.mock("@features/sales/cado2/quotes/api/useQuoteApi", () => ({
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

// D186: the legal entity is Salesforce's Invoiced to Legal Name, locked.
describe("CommercialStep — legal entity", () => {
  it("shows the bill-to legal entity read-only, from Salesforce", () => {
    const billTo = { ...emptyDraftForm().billTo, companyName: "Northwind Logistics, Inc." };
    render(<Harness lines={[line("0")]} values={{ dealType: "DIRECT", billTo }} />);
    const field = within(screen.getByRole("region", { name: "Bill To" })).getByRole("textbox", { name: /^Legal entity/ });
    expect(field).toHaveValue("Northwind Logistics, Inc.");
    expect(field).toHaveAttribute("readonly");
    expect(screen.getByText("From Salesforce (Invoiced to Legal Name)")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Company name/ })).toBeNull();
  });

  it("names the account to fix when Salesforce has no legal entity", () => {
    const partner = { id: "001P", name: "Northbridge Solutions", role: "Reseller", billingAddress: null };
    render(<Harness lines={[line("0")]} values={{ dealType: "PARTNER", accountName: "Contoso Pharmaceuticals", partner }} />);
    const billTo = within(screen.getByRole("region", { name: "Bill To" }));
    expect(billTo.getByRole("textbox", { name: /^Legal entity/ })).toHaveValue("Not set in Salesforce");
    expect(
      billTo.getByText(
        'Set "Invoiced to Legal Name" on Northbridge Solutions, the partner, in Salesforce. Then save the draft and use Actions → Refresh from Salesforce',
      ),
    ).toBeInTheDocument();
    const shipTo = within(screen.getByRole("region", { name: "Ship To" }));
    expect(shipTo.getByText(/on Contoso Pharmaceuticals, the customer, in Salesforce/)).toBeInTheDocument();
  });
});
