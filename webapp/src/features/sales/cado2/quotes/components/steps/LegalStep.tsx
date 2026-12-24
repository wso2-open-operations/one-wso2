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

import type { JSX } from "react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import {
  Alert,
  Box,
  Chip,
  DatePickers,
  FormControlLabel,
  MenuItem,
  Skeleton,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { FileTextIcon, PenLineIcon, ScaleIcon } from "@wso2/oxygen-ui-icons-react";
import SectionCard from "@features/sales/cado2/components/section-card/SectionCard";
import LegalHtml from "@features/sales/cado2/components/legal-rich-text/LegalHtml";
import LegalNotices from "@features/sales/cado2/components/legal-rich-text/LegalNotices";
import LegalQuote from "@features/sales/cado2/components/legal-rich-text/LegalQuote";
import LegalRichTextField from "@features/sales/cado2/components/legal-rich-text/LegalRichTextField";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useLegalConfig } from "@features/sales/cado2/quotes/api/useQuoteApi";
import {
  agreementPartyWithSource,
  parseDateString,
  toDateString,
  type AgreementPartySource,
  type DraftFormValues,
} from "@features/sales/cado2/quotes/form/draftForm";
import {
  BLOCK_TITLE,
  CONTRACT_NAMES,
  legalMix,
  needsLegal,
  resolveLegal,
} from "@features/sales/cado2/quotes/form/legalModel";
import { SPECIAL_TERMS_BILLING, SPECIAL_TERMS_PAYMENT } from "@features/sales/cado2/quotes/form/stepRules";
import { useFieldIssue } from "@features/sales/cado2/quotes/components/fieldIssues";
import SupportingDocumentsCard from "@features/sales/cado2/quotes/components/SupportingDocumentsCard";

const { DatePicker } = DatePickers;

/** A labelled read-only value with where it came from. */
function FromSalesforce({ label, value, source }: { label: string; value: string; source: string }): JSX.Element {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, py: 0.75 }}>
        {value || "—"}
      </Typography>
      <Typography variant="caption" color="text.secondary">
        {source}
      </Typography>
    </Box>
  );
}

// Where the agreement's company name came from (D207), as the step says it.
const PARTY_SOURCE_LABEL: Record<NonNullable<AgreementPartySource> | "NONE", string> = {
  SIGNER: "The signing party, from Commercials",
  BILL_TO: "The bill-to legal entity, from Commercials",
  SALESFORCE: "From Salesforce, until the bill-to has a legal entity",
  NONE: "Choose the bill-to legal entity in Commercials",
};

// The theme's switch knob is white, so it vanishes on a white card when off
// (2026-10-24): a grey knob when off, the primary colour when on.
const VISIBLE_SWITCH = {
  "& .MuiSwitch-thumb": { bgcolor: "grey.600" },
  "& .MuiSwitch-switchBase.Mui-checked .MuiSwitch-thumb": { bgcolor: "primary.main" },
};

/**
 * Step ④ Legal (2026-10-24): the order form's legal
 * sections as they will print.
 *
 *   Governing Terms  a block per product type on the quote, on-prem (PS) and SaaS
 *                (CL): Legal's standard text, filled in; or "non-standard":
 *                Legal writes the terms during their approval. On a partner
 *                deal, the partner agreement first (name, the company it
 *                names, date: the signing company, D207)
 *   Notices      set by Legal; regional and renewal clauses appear by
 *                themselves, each saying why
 *   Special      the AM's special terms (D139); Deal Desk and Legal review
 *                them during approval and may override them
 */
export default function LegalStep({ quoteId = null }: { quoteId?: number | null }): JSX.Element {
  const { control } = useFormContext<DraftFormValues>();
  const v = useWatch({ control }) as DraftFormValues;
  const config = useLegalConfig();
  const partner = v.dealType === "PARTNER";
  const mix = legalMix(v.lines.map((l) => l.classification));
  // The company the agreement names, as section 07 signs (D207).
  const { name: party, source: partyFrom } = agreementPartyWithSource(v);
  const partySource = PARTY_SOURCE_LABEL[partyFrom ?? "NONE"];
  // Cheap to work out, so worked out on every render.
  const sections = config.data
    ? resolveLegal(
        config.data,
        {
          ...mix,
          partner,
          region: v.accountSalesRegion,
          dealKind: v.dealKind,
          partnerName: party,
          contractName: v.partnerContractName,
          contractDate: v.partnerContractDate,
        },
        { onPremNonStandard: v.termsOnPremNonStandard, saasNonStandard: v.termsSaasNonStandard },
        { markFilled: true },
      )
    : null;
  const role = v.partner?.role?.trim() ?? "";
  const legal = needsLegal(mix, { onPremNonStandard: v.termsOnPremNonStandard, saasNonStandard: v.termsSaasNonStandard });
  const nameIssue = useFieldIssue("partnerContractName");
  const dateIssue = useFieldIssue("partnerContractDate");
  const specialIssue = useFieldIssue("specialTerms.text");
  const billingNeedsSpecialTerms = v.billingFrequency === "SPECIAL_TERMS" && !v.specialTermsEnabled;
  const paymentNeedsSpecialTerms = v.netTermsDays === "SPECIAL_TERMS" && !v.specialTermsEnabled;

  if (config.error) {
    return (
      <ErrorNotice error={config.error} onRetry={() => void config.refetch()} retrying={config.isFetching}>
        Couldn&apos;t load the legal texts.
      </ErrorNotice>
    );
  }

  return (
    <Stack spacing={2.5}>
      <SectionCard
        title="Governing Terms"
        icon={<ScaleIcon size={18} />}
        aside={
          <Chip size="small" variant="outlined" label={legal ? "Goes to Legal" : "Standard"} />
        }
      >
        <Stack spacing={2}>
          {partner ? (
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
              {/* The AM chooses; the Salesforce partner role is only a hint (2026-10-24). */}
              <Controller
                name="partnerContractName"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    select
                    size="small"
                    label="Partner agreement"
                    required
                    error={Boolean(nameIssue)}
                    helperText={nameIssue ?? (role ? `Salesforce partner role: ${role}` : "No partner role in Salesforce")}
                  >
                    {CONTRACT_NAMES.map((n) => (
                      <MenuItem key={n} value={n}>
                        {n}
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <FromSalesforce label="Named in the agreement" value={party} source={partySource} />
              <Controller
                name="partnerContractDate"
                control={control}
                render={({ field }) => (
                  <DatePicker
                    label="Agreement date"
                    value={parseDateString(field.value)}
                    onChange={(d: Date | null) => field.onChange(d && !Number.isNaN(d.getTime()) ? toDateString(d) : "")}
                    slotProps={{
                      textField: {
                        size: "small",
                        required: true,
                        error: Boolean(dateIssue),
                        helperText: dateIssue ?? "The date of the partner agreement",
                      },
                    }}
                  />
                )}
              />
            </Box>
          ) : null}

          {!sections ? (
            <Skeleton variant="rounded" height={140} aria-label="Loading the legal texts" />
          ) : (
            sections.blocks.map((b) => {
              const name = b.kind === "ONPREM" ? "termsOnPremNonStandard" : "termsSaasNonStandard";
              return (
                <Box key={b.kind} component="section" aria-label={BLOCK_TITLE[b.kind]}>
                  {/* A block's name only when there are two, as the order form prints it. */}
                  {sections.blocks.length > 1 ? (
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", fontWeight: 700, mb: 1 }}>
                      {BLOCK_TITLE[b.kind]}
                    </Typography>
                  ) : null}
                  {b.nonStandard && v.legalTexts?.[b.kind] ? (
                    // Legal wrote them on an earlier version (D109): read-only, reviewed again.
                    <Stack spacing={0.75}>
                      <LegalQuote>
                        <LegalHtml html={v.legalTexts[b.kind]} />
                      </LegalQuote>
                      <Typography variant="caption" color="text.secondary">
                        Legal wrote these terms on an earlier version. Legal will review them again during approval.
                      </Typography>
                    </Stack>
                  ) : b.nonStandard ? (
                    <Typography variant="body2" color="text.secondary">
                      Legal will write these terms during their approval.
                    </Typography>
                  ) : (
                    <LegalQuote>
                      <LegalHtml html={b.text} marks />
                    </LegalQuote>
                  )}
                  <Controller
                    name={name}
                    control={control}
                    render={({ field }) => (
                      // Only the switch changes it; the words beside it don't (2026-10-24).
                      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mt: 1 }}>
                        <Switch
                          checked={field.value}
                          onChange={(_, on) => field.onChange(on)}
                          sx={VISIBLE_SWITCH}
                          slotProps={{ input: { role: "switch", "aria-label": `Non-standard terms: ${BLOCK_TITLE[b.kind]}` } }}
                        />
                        <Typography variant="body2">Non-standard terms</Typography>
                      </Stack>
                    )}
                  />
                </Box>
              );
            })
          )}
        </Stack>
      </SectionCard>

      <SectionCard
        title="Legal Terms and Notices"
        icon={<FileTextIcon size={18} />}
        aside={<Chip size="small" variant="outlined" label="Standard" />}
      >
        {!sections ? <Skeleton variant="rounded" height={120} /> : <LegalNotices notices={sections.notices} reasons />}
      </SectionCard>

      <SectionCard title="Special Terms" icon={<PenLineIcon size={18} />}>
        <Stack spacing={1.5}>
          {billingNeedsSpecialTerms ? <Alert severity="warning">{SPECIAL_TERMS_BILLING}</Alert> : null}
          {paymentNeedsSpecialTerms ? <Alert severity="warning">{SPECIAL_TERMS_PAYMENT}</Alert> : null}
          <Controller
            name="specialTermsEnabled"
            control={control}
            render={({ field }) => (
              <FormControlLabel
                control={<Switch checked={field.value} onChange={(_, on) => field.onChange(on)} sx={VISIBLE_SWITCH} slotProps={{ input: { role: "switch" } }} />}
                label={`Special terms: ${field.value ? "On" : "Off"}`}
              />
            )}
          />
          {v.specialTermsEnabled ? (
            <Controller
              name="specialTerms"
              control={control}
              render={({ field }) => (
                <LegalRichTextField
                  label="Special terms"
                  value={field.value}
                  onChange={field.onChange}
                  required
                  error={Boolean(specialIssue)}
                  helperText={specialIssue ?? "Deal Desk and Legal check these during approval and may override them."}
                />
              )}
            />
          ) : (
            <Typography variant="body2" color="text.secondary">
              Special terms go to Legal for approval. Deal Desk and Legal may override them.
            </Typography>
          )}
        </Stack>
      </SectionCard>

      <SupportingDocumentsCard quoteId={quoteId} />
    </Stack>
  );
}
