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

// The read-only quote sheet (2026-09-25): one shape for everything a
// quote says, built either from a saved version (the quote page) or from the
// unsaved wizard form plus the live preview (the Review step), so both show
// exactly the same thing. Pure functions only, so the mapping is unit-tested.
//
//   saved version ──sheetFromVersion──┐
//                                     ├──► QuoteSheet ──► sheet components
//   form + preview ──sheetFromForm────┘

import { descriptionAfterName } from "@features/sales/cado2/utils/productDescription";
import type {
  BillingFrequency,
  LegalBlockKind,
  LegalConfig,
  LegalSections,
  DealType,
  DiscountApproval,
  DraftResponse,
  LineCategory,
  LineFormula,
  PricingPreview,
  PricingYear,
  ScheduleRow,
  Totals,
} from "@features/sales/cado2/quotes/api/quoteTypes";
import { sumMoney } from "@features/sales/cado2/utils/money";
import { legalMix, resolveLegal } from "@features/sales/cado2/quotes/form/legalModel";
import { versionLabel } from "@features/sales/cado2/utils/pricingFormula";
import {
  agreementParty,
  commissionProblem,
  contractEnd,
  durationText,
  formYears,
  hasRecurring,
  isPartnerLed,
  lineDates,
  shipToIsBillTo,
  storedPricing,
  type AddressValue,
  type ContactValue,
  type DraftFormValues,
  commissionByYearInput,
} from "@features/sales/cado2/quotes/form/draftForm";

export type ContactRole = "BILLING" | "SECURITY" | "LEGAL";

export interface SheetContact {
  readonly role: ContactRole;
  readonly name: string;
  readonly title: string | null;
  readonly email: string | null;
  readonly source: "SALESFORCE" | "MANUAL";
}

export interface SheetAddress {
  readonly companyName: string;
  /** Street, city line and country, each non-empty. */
  readonly lines: readonly string[];
  readonly taxId: string | null;
}

export interface SheetLine {
  readonly number: number;
  readonly productName: string;
  readonly productCode: string | null;
  /** The product's description, without the name if it repeats it. */
  readonly productDescription: string | null;
  readonly pricebookName: string;
  /** Its group, from its classification (D152); "" = not set up: listed under "Not set up". */
  readonly category: LineCategory | "";
  /** Charged every year of the term, from its product's Salesforce classification (D152). */
  readonly recurring: boolean;
  readonly quantity: string;
  readonly unitOfMeasure: string | null;
  /** The unit price charged: the sales price, which is the list price unless raised. */
  readonly unitPrice: string;
  /** e.g. "10" for 10%; "0" when none. A formula line's is off its formula price (D149). */
  readonly discountPercent: string;
  /**
   * D169: the line's volume discount ceiling, e.g. "4.17"; null when it has
   * none or it isn't known yet (the wizard, before pricing).
   */
  readonly volumeCeilingPercent: string | null;
  /** D169: the part of the discount above the ceiling, which approvals measure; null when not known. */
  readonly discretionaryPercent: string | null;
  /** D181: the AM's limit and whether the discount stays within it; null or absent when not known. */
  readonly discountApproval?: DiscountApproval | null;
  /**
   * A formula line's version and how it worked the unit price out (D81, D82):
   * "v3 · 15 Oct 2026" and "max(25,000, 10% × 320,000)"; null on a price-book line.
   */
  readonly formula: { readonly version: string; readonly explanation: string } | null;
  /** The contract year it belongs to; 0 when none yet. */
  readonly yearNumber: number;
  /** Its dates within its year; a one-off is dated on its start. Null until it has a year and a start. */
  readonly startDate: string | null;
  readonly endDate: string | null;
  /** From the pricing, when the quote can be priced. */
  readonly annualList: string | null;
  readonly annualNet: string | null;
  readonly arr: string | null;
  readonly acv: string | null;
  /** What the line costs over the whole term; the order form's amount. */
  readonly tcv: string | null;
  /** The partner commission on this line; null when unpriced. */
  readonly commission: string | null;
  /** Its yearly rows; empty when the quote can't be priced. */
  readonly schedule: readonly ScheduleRow[];
}

export interface QuoteSheet {
  /** Salesforce ids, for links to the records; "" when not chosen yet. */
  readonly accountId: string;
  readonly opportunityId: string;
  readonly accountName: string;
  /** Salesforce sales region, e.g. "APAC"; "" when none. */
  readonly salesRegion: string;
  /** Salesforce sub-region, e.g. "South Asia"; "" when none. */
  readonly subRegion: string;
  readonly opportunityName: string;
  readonly dealType: DealType | null;
  readonly partner: { readonly name: string; readonly role: string | null } | null;
  readonly isRenewal: boolean;
  /** Names when known (saved versions); the form only knows how many. */
  readonly previousOpportunities: readonly string[];
  readonly previousOpportunityCount: number;
  /**
   * A renewal's expected start: the day after the renewed opportunity ends,
   * as saved (frozen at submission). `differs`: the quote starts another day.
   * Null when unknown (no end date in Salesforce, an unsaved form) or not a renewal.
   */
  readonly renewalStart: { readonly date: string; readonly fromName: string; readonly differs: boolean } | null;
  readonly legalEntity: { readonly name: string; readonly address: string | null } | null;
  readonly currency: string;
  /** The quote's price book; null when none was chosen. */
  readonly pricebookName: string | null;
  readonly startDate: string;
  /** The contract's end, the last year's; "" before Year 1. */
  readonly endDate: string;
  /** The contract years, with each one's value and ARR once priced. */
  readonly contractYears: readonly SheetYear[];
  /** Whether any line recurs, i.e. the quote has a subscription term. */
  readonly recurring: boolean;
  readonly billingFrequency: BillingFrequency | null;
  /** e.g. "15" on a partner-led quote with a commission; null otherwise. Year 1's with rates per year. */
  readonly partnerCommissionPercent: string | null;
  /** D151: each year's rate when they differ, e.g. ["15", "10", "10"]; null with one rate. */
  readonly partnerCommissionRates?: readonly string[] | null;
  /** Billing, security, then legal (D165); null when not chosen. */
  readonly contacts: readonly [SheetContact | null, SheetContact | null, SheetContact | null];
  readonly lines: readonly SheetLine[];
  readonly years: readonly PricingYear[];
  readonly totals: Totals | null;
  readonly netTermsDays: number | null;
  /** D186: the payment terms are in the special terms. */
  readonly paymentTermsSpecial: boolean;
  readonly poNumber: string | null;
  /** The text when switched on; null when off. */
  readonly specialTerms: string | null;
  /** The legal sections 04–06; null when the texts aren't known. */
  readonly legal: SheetLegal | null;
  readonly billTo: SheetAddress | null;
  /** null with shipToSameAsBillTo = the bill-to address. */
  readonly shipTo: SheetAddress | null;
  readonly shipToSameAsBillTo: boolean;
  /** D205: the company that signs the order form when not the bill-to; null = the bill-to. */
  readonly signatoryName: string | null;
  readonly justification: string | null;
}

/** The order form's legal sections on the sheet. */
export interface SheetLegal {
  readonly sections: LegalSections;
  /** Partner deals: the agreement and its date (YYYY-MM-DD, or ""). */
  readonly contractName: string;
  readonly contractDate: string;
  readonly partnerName: string;
  /** Section 06 as it prints (D139): Legal's override, else Deal Desk's, else the AM's. */
  readonly specialTerms: string | null;
  /** Whose text it is: AM, DEAL_DESK or LEGAL. */
  readonly specialTermsBy: "AM" | "DEAL_DESK" | "LEGAL";
  readonly specialTermsByLegal: boolean;
  /** What the AM wrote; Deal Desk's override (null when none); who wrote each override. */
  readonly amSpecialTerms: string | null;
  readonly deskSpecialTerms: string | null;
  readonly deskSpecialTermsByEmail: string | null;
  readonly legalSpecialTermsByEmail: string | null;
  readonly frozen: boolean;
  /** D204: what Legal changed during their approval, for the labels. */
  readonly changedByLegal: Readonly<Record<LegalBlockKind, boolean>>;
  readonly specialTermsAddedByLegal: boolean;
}

/** One contract year on the sheet. */
export interface SheetYear {
  readonly number: number;
  readonly start: string;
  readonly end: string;
  /** Null until priced. */
  readonly net: string | null;
  readonly arr: string | null;
}

const ROLES: readonly ContactRole[] = ["BILLING", "SECURITY", "LEGAL"];

/** A formula line's version label and explanation, for the order form. */
function formulaOf(f: LineFormula | null | undefined): SheetLine["formula"] {
  return f ? { version: versionLabel(f.version, f.versionDate), explanation: f.explanation } : null;
}
const blank = (s: string | null | undefined) => (s && s.trim() ? s.trim() : null);

function addressLines(a: {
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  stateProvince?: string | null;
  postalCode?: string | null;
  country?: string | null;
}): string[] {
  const cityLine = [a.city, a.stateProvince, a.postalCode].map(blank).filter(Boolean).join(", ");
  return [a.addressLine1, a.addressLine2, cityLine, a.country].map(blank).filter((x): x is string => x !== null);
}

// ---------------------------------------------------------------------------
// From a saved version
// ---------------------------------------------------------------------------

export function sheetFromVersion(res: DraftResponse): QuoteSheet {
  const v = res.version;
  const pricing = storedPricing(res);
  const contact = (role: ContactRole): SheetContact | null => {
    const c = v.contacts.find((x) => x.role === role);
    return c ? { role, name: c.name, title: blank(c.title), email: blank(c.email), source: c.source } : null;
  };
  const address = (type: "BILL_TO" | "SHIP_TO"): SheetAddress | null => {
    const a = v.addresses.find((x) => x.type === type);
    if (!a || a.source === "SAME_AS_BILL_TO") return null;
    return { companyName: a.companyName, lines: addressLines(a), taxId: blank(a.taxId) };
  };
  const le = v.legalEntity;
  return {
    accountId: res.quote.sfAccountId ?? "",
    opportunityId: res.quote.sfOpportunityId ?? "",
    accountName: v.accountName ?? "",
    salesRegion: v.accountSalesRegion ?? "",
    subRegion: v.accountSubRegion ?? "",
    opportunityName: v.opportunityName ?? "",
    dealType: v.dealType,
    partner: v.partner?.name ? { name: v.partner.name, role: v.partner.role } : null,
    isRenewal: v.isRenewal,
    previousOpportunities: v.previousOpportunities.map((p) => p.name),
    previousOpportunityCount: v.previousOpportunities.length,
    renewalStart: v.renewalStart
      ? { date: v.renewalStart.expectedStartDate, fromName: v.renewalStart.fromOpportunityName, differs: v.renewalStart.differs }
      : null,
    legalEntity: le ? { name: le.name, address: addressLines(le).join(", ") || null } : null,
    currency: v.currencyIsoCode ?? "",
    pricebookName: v.defaultPricebook?.name ?? null,
    startDate: v.subscriptionStartDate ?? "",
    endDate: v.subscriptionEndDate ?? "",
    contractYears: (v.years ?? []).map((y) => ({
      number: y.yearNumber,
      start: y.startDate,
      end: y.endDate,
      net: pricing ? (y.net ?? "0.00") : null,
      arr: pricing ? (y.arr ?? "0.00") : null,
    })),
    recurring: hasRecurring(v.lines),
    billingFrequency: v.billingFrequency,
    partnerCommissionPercent: v.partnerCommissionPercent ? String(Number(v.partnerCommissionPercent)) : null,
    partnerCommissionRates: v.partnerCommissionByYear?.length ? v.partnerCommissionByYear.map((r) => String(Number(r))) : null,
    contacts: [contact("BILLING"), contact("SECURITY"), contact("LEGAL")],
    lines: v.lines.map((l) => ({
      number: l.lineNumber,
      productName: l.productName,
      productCode: blank(l.productCode),
      productDescription: descriptionAfterName(l.productName, l.productDescription),
      pricebookName: l.pricebookName,
      category: l.category,
      recurring: l.recurring,
      quantity: String(l.quantity),
      unitOfMeasure: blank(l.unitOfMeasure),
      unitPrice: l.salesPrice ?? l.unitPrice,
      discountPercent: String(Number(l.discountPercent)),
      volumeCeilingPercent: l.volumeCeilingPercent === null ? null : String(Number(l.volumeCeilingPercent)),
      discretionaryPercent: String(Number(l.discretionaryDiscountPercent)),
      discountApproval: l.discountApproval ?? null,
      formula: l.pricingMethod === "FORMULA" ? formulaOf(l.formula) : null,
      yearNumber: l.yearNumber ?? 0,
      startDate: l.startDate,
      endDate: l.endDate,
      annualList: pricing ? l.annualList : null,
      annualNet: pricing ? l.annualNet : null,
      arr: pricing ? l.arr : null,
      acv: pricing ? l.acv : null,
      tcv: pricing ? l.tcv : null,
      commission: pricing ? (l.commission ?? "0.00") : null,
      schedule: pricing ? l.schedule : [],
    })),
    years: pricing?.years ?? [],
    totals: pricing ? v.totals : null,
    netTermsDays: v.netTermsDays,
    paymentTermsSpecial: v.paymentTermsSpecial,
    poNumber: blank(v.poNumber),
    specialTerms: v.specialTerms.enabled ? blank(v.specialTerms.text) : null,
    legal: v.legal
      ? {
          sections: v.legal.sections,
          contractName: v.legal.contractName,
          contractDate: v.legal.contractDate ?? "",
          partnerName: v.legal.partnerName,
          specialTerms: v.legal.specialTerms,
          specialTermsBy: v.legal.specialTermsBy ?? (v.legal.specialTermsByLegal ? "LEGAL" : "AM"),
          specialTermsByLegal: v.legal.specialTermsByLegal,
          amSpecialTerms: v.legal.amSpecialTerms,
          deskSpecialTerms: v.legal.deskSpecialTerms ?? null,
          deskSpecialTermsByEmail: v.legal.deskSpecialTermsByEmail ?? null,
          legalSpecialTermsByEmail: v.legal.legalSpecialTermsByEmail ?? null,
          frozen: v.legal.frozen,
          changedByLegal: { ONPREM: v.legal.onPremChangedByLegal ?? false, SAAS: v.legal.saasChangedByLegal ?? false },
          specialTermsAddedByLegal: v.legal.specialTermsAddedByLegal ?? false,
        }
      : null,
    billTo: address("BILL_TO"),
    shipTo: address("SHIP_TO"),
    // Never on a partner deal, also one stored that way (D196).
    shipToSameAsBillTo: shipToIsBillTo({
      shipToSameAsBillTo: v.addresses.some((a) => a.type === "SHIP_TO" && a.source === "SAME_AS_BILL_TO"),
      dealType: v.dealType,
    }),
    signatoryName: blank(v.signatoryName ?? null),
    justification: blank(v.justification),
  };
}

// ---------------------------------------------------------------------------
// From the unsaved wizard form (the Review step)
// ---------------------------------------------------------------------------

function formContact(role: ContactRole, c: ContactValue): SheetContact | null {
  if (c.mode === "none" || (!blank(c.name) && !blank(c.email))) return null;
  return { role, name: c.name.trim(), title: blank(c.title), email: blank(c.email), source: c.mode === "manual" ? "MANUAL" : "SALESFORCE" };
}

function formAddress(a: AddressValue): SheetAddress | null {
  const lines = addressLines(a);
  if (!blank(a.companyName) && lines.length === 0) return null;
  return { companyName: a.companyName.trim(), lines, taxId: blank(a.taxId) };
}

/** The form's legal sections, worked out as the backend will. */
function formLegal(v: DraftFormValues, cfg: LegalConfig): SheetLegal {
  // The company the agreement names, as section 07 signs (D207).
  const party = agreementParty(v);
  const sections = resolveLegal(
    cfg,
    {
      ...legalMix(v.lines.map((l) => l.classification)),
      partner: v.dealType === "PARTNER",
      region: v.accountSalesRegion,
      dealKind: v.dealKind,
      partnerName: party,
      contractName: v.partnerContractName,
      contractDate: v.partnerContractDate,
    },
    { onPremNonStandard: v.termsOnPremNonStandard, saasNonStandard: v.termsSaasNonStandard },
  );
  // Governing terms Legal wrote on an earlier version, as the backend keeps them (D109).
  const blocks = sections.blocks.map((b) => (b.nonStandard && v.legalTexts?.[b.kind] ? { ...b, text: v.legalTexts[b.kind] } : b));
  return {
    sections: { ...sections, blocks },
    contractName: sections.contractName,
    contractDate: v.partnerContractDate,
    partnerName: party,
    specialTerms: v.specialTermsEnabled ? blank(v.specialTerms) : null,
    specialTermsBy: "AM",
    specialTermsByLegal: false,
    amSpecialTerms: null,
    deskSpecialTerms: null,
    deskSpecialTermsByEmail: null,
    legalSpecialTermsByEmail: null,
    frozen: false,
    changedByLegal: { ONPREM: false, SAAS: false },
    specialTermsAddedByLegal: false,
  };
}

export function sheetFromForm(
  v: DraftFormValues,
  preview: PricingPreview | null,
  legalEntity: { name: string; country?: string } | null,
  /** The legal texts; without them the sheet has no legal sections. */
  legalConfig: LegalConfig | null = null,
): QuoteSheet {
  const recurring = hasRecurring(v.lines);
  const years = formYears(v);
  const contacts = [v.billingContact, v.securityContact, v.legalContact].map((c, i) => formContact(ROLES[i], c));
  return {
    accountId: v.accountId,
    opportunityId: v.opportunityId,
    accountName: v.accountName,
    salesRegion: v.accountSalesRegion,
    subRegion: v.accountSubRegion,
    opportunityName: v.opportunityName,
    dealType: v.dealType,
    partner: v.dealType === "PARTNER" && v.partner?.name ? { name: v.partner.name, role: v.partner.role ?? null } : null,
    isRenewal: v.isRenewal,
    previousOpportunities: [],
    previousOpportunityCount: v.isRenewal ? v.previousOpportunityIds.length : 0,
    renewalStart: null,
    legalEntity: legalEntity ? { name: legalEntity.name, address: legalEntity.country ?? null } : null,
    currency: v.currencyIsoCode,
    pricebookName: v.defaultPricebookName || null,
    startDate: v.startDate,
    endDate: contractEnd(v),
    contractYears: years.map((y) => {
      const p = preview?.years.find((x) => x.yearNumber === y.number);
      return { ...y, net: p ? p.net : preview ? "0.00" : null, arr: p ? (p.arr ?? "0.00") : preview ? "0.00" : null };
    }),
    recurring,
    billingFrequency: v.billingFrequency || null,
    // With rates per year (D151) the single rate reads as Year 1's.
    partnerCommissionPercent: !isPartnerLed(v)
      ? null
      : v.partnerCommissionByYear.length > 0
        ? commissionByYearInput(v)
          ? String(Number(v.partnerCommissionByYear[0]))
          : null
        : !commissionProblem(v.partnerCommissionPercent)
          ? String(Number(v.partnerCommissionPercent))
          : null,
    partnerCommissionRates: isPartnerLed(v) && commissionByYearInput(v) ? v.partnerCommissionByYear.map((r) => String(Number(r))) : null,
    contacts: [contacts[0], contacts[1], contacts[2]],
    lines: v.lines.map((l, i) => {
      const p = preview?.lines[i];
      // A formula line's price is the preview's: worked out from the rest of the quote (D81).
      const byFormula = p?.pricingMethod === "FORMULA";
      const dates = v.startDate ? lineDates(l, years) : null;
      return {
        number: i + 1,
        productName: l.productName,
        productCode: blank(l.productCode),
        productDescription: descriptionAfterName(l.productName, l.productDescription),
        pricebookName: l.pricebookName,
        category: l.category,
        recurring: l.recurring,
        quantity: l.quantity,
        unitOfMeasure: blank(l.unitOfMeasure),
        unitPrice: byFormula ? (p.unitPrice ?? l.unitPrice) : l.salesPrice || l.unitPrice,
        discountPercent: String(Number(l.discount || "0")),
        // From the preview, when it prices this same line (D169).
        volumeCeilingPercent: p?.volumeCeilingPercent ? String(Number(p.volumeCeilingPercent)) : null,
        discretionaryPercent: p?.discretionaryDiscountPercent ? String(Number(p.discretionaryDiscountPercent)) : null,
        discountApproval: p?.discountApproval ?? null,
        formula: byFormula ? formulaOf(p.formula) : null,
        yearNumber: l.yearNumber,
        startDate: dates?.start ?? null,
        endDate: dates?.end ?? null,
        annualList: p?.annualList ?? null,
        annualNet: p?.annualNet ?? null,
        arr: p?.arr ?? null,
        acv: null,
        tcv: p?.tcv ?? null,
        commission: p ? (p.commission ?? "0.00") : null,
        schedule: p?.schedule ?? [],
      };
    }),
    years: preview?.years ?? [],
    totals: preview?.totals ?? null,
    netTermsDays: v.netTermsDays && v.netTermsDays !== "SPECIAL_TERMS" ? Number(v.netTermsDays) : null,
    paymentTermsSpecial: v.netTermsDays === "SPECIAL_TERMS",
    poNumber: blank(v.poNumber),
    specialTerms: v.specialTermsEnabled ? blank(v.specialTerms) : null,
    legal: legalConfig ? formLegal(v, legalConfig) : null,
    billTo: formAddress(v.billTo),
    shipTo: v.shipToSameAsBillTo ? null : formAddress(v.shipTo),
    shipToSameAsBillTo: v.shipToSameAsBillTo,
    signatoryName: v.signatorySameAsBillTo ? null : blank(v.signatoryName),
    justification: blank(v.justification),
  };
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

/** How long the contract is, in words (D85): "3 years", "2 years + 6 months", or "". */
export const termLabel = (s: Pick<QuoteSheet, "startDate" | "endDate">) => durationText(s.startDate, s.endDate);

/** The yearly schedule is shown only when the contract runs over more than one year. */
export const hasYearlySchedule = (s: Pick<QuoteSheet, "years">) => s.years.length > 1;

/**
 * Which Salesforce opportunity a contract year belongs to, for display
 * only: Year 1 is this quote's; later years get their own, usually created later.
 */
export const yearOpportunity = (yearNumber: number) => (yearNumber === 1 ? "This quote's opportunity" : "Own opportunity, created later");

/**
 * The lines year by year, each with its position in
 * `lines`, so a per-year table can still address the form's line. Lines
 * without a year yet come first under year 0.
 */
export function linesByYear(
  years: readonly SheetYear[],
  lines: readonly SheetLine[],
): { readonly year: SheetYear | null; readonly lines: readonly SheetLine[]; readonly indexes: readonly number[] }[] {
  const pick = (n: number) => {
    const indexes = lines.flatMap((l, i) => (l.yearNumber === n ? [i] : []));
    return { lines: indexes.map((i) => lines[i]), indexes };
  };
  const known = new Set(years.map((y) => y.number));
  const orphans = lines.flatMap((l, i) => (known.has(l.yearNumber) ? [] : [i]));
  const out = years.map((y) => ({ year: y, ...pick(y.number) }));
  return orphans.length ? [{ year: null, lines: orphans.map((i) => lines[i]), indexes: orphans }, ...out] : out;
}

// ---------------------------------------------------------------------------
// The order form (invoice-style products table)
// ---------------------------------------------------------------------------

export interface OrderFormGroup {
  readonly category: LineCategory;
  readonly title: string;
  readonly lines: readonly SheetLine[];
  /** The group's own subtotal; null until every line in it is priced. */
  readonly subtotal: string | null;
}

export interface OrderForm {
  /** Subscription, Support, Professional Services; empty groups left out. */
  readonly groups: readonly OrderFormGroup[];
  /** Null when there is nothing to add up, or a line isn't priced yet. */
  readonly total: string | null;
  /**
   * A partner-led quote with a commission: the commission, the sum of
   * the lines' (like the engine), and the net order value. Null otherwise.
   */
  readonly commission: string | null;
  readonly netOrderValue: string | null;
}

const GROUP_TITLE: Record<LineCategory, string> = {
  SUBSCRIPTION: "Subscription",
  SUPPORT: "Support",
  PROFESSIONAL_SERVICE: "Professional Services",
};

/** Sums the lines' term amounts, or null if any isn't priced. */
function subtotal(lines: readonly SheetLine[]): string | null {
  if (lines.length === 0 || lines.some((l) => l.tcv === null)) return null;
  return sumMoney(lines.map((l) => l.tcv!));
}

/**
 * The lines grouped by category, in the style of the sample order form
 * (misc/WSO2_Order_Form_Sample.docx), each group with its own subtotal
 * (2026-09-28: Support and Professional Services are not added together):
 *
 *   Subscription            …lines…   Subscription subtotal
 *   Support                 …lines…   Support subtotal
 *   Professional Services   …lines…   Professional Services subtotal
 *                                     Total order value  (= TCV)
 *
 * Each line's amount is its cost over the whole term, so the totals always add up.
 */
export function orderForm(lines: readonly SheetLine[], commissionPercent: string | null = null): OrderForm {
  const groups = (["SUBSCRIPTION", "SUPPORT", "PROFESSIONAL_SERVICE"] as const)
    .map((category) => {
      const of = lines.filter((l) => l.category === category);
      return { category, title: GROUP_TITLE[category], lines: of, subtotal: subtotal(of) };
    })
    .filter((g) => g.lines.length > 0);
  const total = subtotal(lines);
  const commission =
    commissionPercent !== null && total !== null && lines.every((l) => l.commission !== null)
      ? sumMoney(lines.map((l) => l.commission!))
      : null;
  return { groups, total, commission, netOrderValue: commission !== null ? sumMoney([total!, `-${commission}`]) : null };
}

// ---------------------------------------------------------------------------
// Deal figures (ARR, TCV, ACV, first invoice) and how each is worked out
// ---------------------------------------------------------------------------

/** Shown for ARR and ACV on a services-only quote, which has only TCV. */
export const NOT_APPLICABLE = "Not applicable";

export interface DealFigures {
  readonly arr: string | null;
  readonly tcv: string;
  readonly acv: string | null;
  /** Each contract year's ARR; ARR itself is Year 1's. */
  readonly arrByYear: readonly { readonly yearNumber: number; readonly amount: string }[];
  /** The lines that make up ARR: one year of each of Year 1's recurring lines. */
  readonly arrParts: readonly { readonly productName: string; readonly amount: string }[];
  /** Lines left out of ARR (one-time services). */
  readonly arrExcluded: readonly string[];
  /** The years that make up TCV. */
  readonly tcvParts: readonly { readonly yearNumber: number; readonly amount: string }[];
  /** The number of contract years ACV divides by, e.g. "3" or "0.5"; null when ACV doesn't apply. */
  readonly contractYears: string | null;
  /** Each line's share: ARR (null for a one-time service), TCV and commission. */
  readonly byProduct: readonly {
    readonly number: number;
    readonly yearNumber: number;
    readonly productName: string;
    readonly arr: string | null;
    readonly tcv: string;
    readonly commission: string | null;
  }[];
  /** A partner-led quote with a commission: the %, the commission and the net order value. */
  readonly partner: { readonly percent: string; readonly commission: string; readonly netOrderValue: string } | null;
}

/**
 * The figures and their workings, or null until the quote is priced. ACV's
 * divisor is read back from the backend's own TCV and ACV, so it is
 * never recalculated differently here.
 */
export function dealFigures(
  s: Pick<QuoteSheet, "totals" | "lines" | "years"> & Partial<Pick<QuoteSheet, "partnerCommissionPercent">>,
): DealFigures | null {
  const t = s.totals;
  if (!t || s.lines.some((l) => l.tcv === null)) return null;
  // What recurs comes from the product's Salesforce classification, not its category (D76).
  // ARR is Year 1's recurring lines; lines without a year count as Year 1.
  const recurring = s.lines.filter((l) => l.recurring && l.yearNumber <= 1);
  const years = t.acv && Number(t.acv) > 0 ? Number(t.tcv) / Number(t.acv) : null;
  return {
    arr: t.arr,
    tcv: t.tcv,
    acv: t.acv,
    arrByYear: s.years.map((y) => ({ yearNumber: y.yearNumber, amount: y.arr ?? "0.00" })),
    arrParts: recurring.map((l) => ({ productName: l.productName, amount: l.arr ?? "0.00" })),
    arrExcluded: s.lines.filter((l) => !l.recurring && l.yearNumber <= 1).map((l) => l.productName),
    tcvParts: s.years.map((y) => ({ yearNumber: y.yearNumber, amount: y.net })),
    contractYears: years === null ? null : String(Math.round(years * 100) / 100),
    byProduct: s.lines.map((l) => ({
      number: l.number,
      yearNumber: l.yearNumber,
      productName: l.productName,
      arr: l.recurring ? l.arr : null,
      tcv: l.tcv!,
      commission: s.partnerCommissionPercent ? l.commission : null,
    })),
    partner:
      s.partnerCommissionPercent && t.partnerCommission && t.netOrderValue
        ? { percent: s.partnerCommissionPercent, commission: t.partnerCommission, netOrderValue: t.netOrderValue }
        : null,
  };
}

export type ExpiryTone = "ok" | "soon" | "expired";

/**
 * Days until a quote expires, judged by the UTC day as the backend is:
 * "soon" inside 7 days, "expired" after the expiry day.
 */
export function expiryState(expiryDate: string, now: Date): { days: number; tone: ExpiryTone; label: string } {
  const [y, m, d] = expiryDate.split("-").map(Number);
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const days = Math.round((Date.UTC(y, m - 1, d) - today) / 86_400_000);
  if (days < 0) return { days, tone: "expired", label: `Expired ${-days} day${days === -1 ? "" : "s"} ago` };
  if (days === 0) return { days, tone: "soon", label: "Expires today" };
  return { days, tone: days <= 7 ? "soon" : "ok", label: `${days} day${days === 1 ? "" : "s"} left` };
}
