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

import { useRef, useState, type JSX } from "react";
import { Alert, Box, Button, Stack, Typography } from "@wso2/oxygen-ui";
import { CircleCheckIcon } from "@wso2/oxygen-ui-icons-react";
import type { LegalBlock, LegalView } from "@features/sales/cado2/quotes/api/quoteTypes";
import { useWriteLegalTerms, type LegalTermsInput } from "@features/sales/cado2/quotes/api/useQuoteApi";
import { messageOf } from "@features/sales/cado2/quotes/api/errors";
import { BLOCK_TITLE } from "@features/sales/cado2/quotes/form/legalModel";
import { useCado2Toast } from "@features/sales/cado2/components/toast/toastContext";
import LegalRichTextField from "@features/sales/cado2/components/legal-rich-text/LegalRichTextField";
import LegalHtml from "@features/sales/cado2/components/legal-rich-text/LegalHtml";
import LegalQuote from "@features/sales/cado2/components/legal-rich-text/LegalQuote";
import { cleanLegalText, isEmptyLegalText, legalPlainText, sameLegalText } from "@features/sales/cado2/utils/legalRichText";

/** A block's standard text: its text when standard, else the one it replaces (D204). */
const standardOf = (b: LegalBlock) => (b.nonStandard ? (b.standard ?? "") : b.text);

/**
 * Legal's part of their approval, on the submitted version (D204): every
 * governing terms block, kept standard or worded by Legal ("Edit" starts from
 * the standard text; "Use standard text" goes back to it), and the special
 * terms, which they may override (D139), add when the AM had none, and remove
 * again. Saved on the version (and in its history); Approve waits until every
 * block Legal words is written.
 */
export default function LegalTermsEditor({
  quoteId,
  versionNumber,
  legal,
  minHeight = 140,
  part = "both",
}: {
  quoteId: number;
  versionNumber: number;
  legal: LegalView;
  /** The editors' height; taller in the lens's own section (D129). */
  minHeight?: number;
  /**
   * Under Legal's lens (D129) the governing terms and the special terms are
   * written in their own places, each saved on its own; elsewhere, both.
   */
  part?: "both" | "governing" | "special";
}): JSX.Element {
  const write = useWriteLegalTerms(quoteId, versionNumber);
  const notify = useCado2Toast();
  const blocks = part === "special" ? [] : legal.sections.blocks;
  const withSpecial = part !== "governing";
  const hadSpecial = legal.specialTerms !== null;
  // Only what Legal clicked or typed is kept here; anything untouched follows
  // the latest saved terms, also when another session saves meanwhile.
  // Each block: Legal's own wording (true) or the standard text.
  const [own, setOwn] = useState<Record<string, boolean>>({});
  // Each block's draft; undefined = none yet (an emptied draft stays empty).
  const [texts, setTexts] = useState<Record<string, string | undefined>>({});
  const [specialChoice, setSpecialChoice] = useState<boolean | undefined>(undefined);
  const [specialDraft, setSpecialDraft] = useState<string | undefined>(undefined);
  const specialOn = specialChoice ?? hadSpecial;
  const special = specialDraft ?? legal.specialTerms ?? "";
  // Saved and not changed since: the button says so, in green, until the next edit.
  const [saved, setSaved] = useState(false);
  // Counts edits, so a save that finishes after more edits leaves them alone.
  const revision = useRef(0);
  const edited = () => {
    revision.current += 1;
    setSaved(false);
  };
  const partner = part !== "special" && (legal.contractName || legal.contractDate);
  // Compared as clean rich text, so opening the editor doesn't count as a change.
  // D166: Legal wrote it in an earlier version, and it hasn't been changed since (here either).
  const writtenIn = (from: number | null | undefined, now: string, original: string) =>
    from && sameLegalText(now, original) ? `Written by Legal in version ${from}.` : "";
  const specialFrom = writtenIn(legal.specialTermsFromVersion, special, legal.specialTerms ?? "");
  const isOwn = (b: LegalBlock) => own[b.kind] ?? b.nonStandard;
  const textOf = (b: LegalBlock) => texts[b.kind] ?? (b.nonStandard ? b.text : "");
  // Legal's own wording only when it says something else than the standard
  // text: opening Edit on a standard block just to read it isn't a change.
  const ownWording = (b: LegalBlock) => isOwn(b) && (b.nonStandard || !sameLegalText(textOf(b), standardOf(b)));
  const changed =
    blocks.some((b) => ownWording(b) !== b.nonStandard || (ownWording(b) && !sameLegalText(textOf(b), b.text))) ||
    (withSpecial && (specialOn !== hadSpecial || (specialOn && !sameLegalText(special, legal.specialTerms ?? ""))));
  // Legal's own special terms need words (the order form prints them); the
  // AM's emptied mean "no override".
  const addingEmpty = withSpecial && specialOn && (!hadSpecial || Boolean(legal.specialTermsAddedByLegal)) && isEmptyLegalText(special);
  // Legal's own governing wording needs words too: an emptied block would
  // print nothing and block the approval. The AM's still-unwritten block may
  // stay empty while Legal saves the other one.
  const emptied = blocks.some((b) => ownWording(b) && isEmptyLegalText(textOf(b)) && (!b.nonStandard || !isEmptyLegalText(b.text)));
  // Legal removes only special terms they added; the AM's stay.
  const canRemoveSpecial = specialOn && (!hadSpecial || Boolean(legal.specialTermsAddedByLegal));

  const save = () => {
    const body: LegalTermsInput = {};
    for (const b of blocks) {
      const mine = ownWording(b);
      const text = mine ? cleanLegalText(textOf(b)) : undefined;
      if (b.kind === "ONPREM") {
        if (mine !== b.nonStandard) body.onPremNonStandard = mine;
        body.onPremTerms = text;
      } else {
        if (mine !== b.nonStandard) body.saasNonStandard = mine;
        body.saasTerms = text;
      }
    }
    if (withSpecial) {
      if (specialOn !== hadSpecial) body.specialTermsOn = specialOn;
      if (specialOn) body.specialTerms = cleanLegalText(special);
    }
    const at = revision.current;
    write.mutate(body, {
      // The page's terms are fetched again before this runs.
      onSuccess: () => {
        // Edited while saving: those edits stay, unsaved.
        if (revision.current === at) {
          setSaved(true);
          // Back to the saved terms; replaced drafts don't come back on the next Edit or Add.
          setOwn({});
          setTexts({});
          setSpecialChoice(undefined);
          setSpecialDraft(undefined);
        }
        notify(part === "special" ? "Special terms saved" : part === "governing" ? "Governing terms saved" : "Terms saved");
      },
    });
  };

  return (
    <Stack spacing={2} aria-label="Legal terms">
      {partner ? (
        <Typography variant="body2" color="text.secondary">
          Partner agreement: {legal.contractName || "not chosen"} · {legal.partnerName || "—"} · {legal.contractDate ?? "no date"}
        </Typography>
      ) : null}
      {blocks.map((b) => {
        const title = `${BLOCK_TITLE[b.kind]}: governing terms`;
        if (!isOwn(b)) {
          const standard = standardOf(b);
          return (
            <Box key={b.kind} aria-label={title}>
              <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between" sx={{ mb: 0.75 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {title} · standard
                </Typography>
                <Button
                  size="small"
                  variant="text"
                  onClick={() => {
                    edited();
                    setOwn((o) => ({ ...o, [b.kind]: true }));
                    // An unsaved draft is kept, even an emptied one; else Legal's saved wording, else the standard text.
                    setTexts((t) =>
                      t[b.kind] !== undefined ? t : { ...t, [b.kind]: b.nonStandard && !isEmptyLegalText(b.text) ? b.text : standard },
                    );
                  }}
                >
                  Edit
                </Button>
              </Stack>
              {isEmptyLegalText(standard) ? (
                <Typography variant="body2" color="text.secondary">
                  The standard terms from Admin › Legal Texts.
                </Typography>
              ) : (
                <LegalQuote>
                  <LegalHtml html={standard} />
                </LegalQuote>
              )}
            </Box>
          );
        }
        return (
          <Stack key={b.kind} spacing={0.5}>
            <LegalRichTextField
              label={title}
              value={textOf(b)}
              onChange={(html) => {
                edited();
                setTexts((t) => ({ ...t, [b.kind]: html }));
              }}
              minHeight={minHeight}
              required
              helperText={
                writtenIn(b.kind === "ONPREM" ? legal.onPremTermsFromVersion : legal.saasTermsFromVersion, textOf(b), b.text) ||
                (b.nonStandard && !(b.kind === "ONPREM" ? legal.onPremChangedByLegal : legal.saasChangedByLegal)
                  ? "The AM marked these non-standard: write the terms that apply to this customer."
                  : "Your wording replaces the standard terms on the order form.")
              }
            />
            <Box>
              <Button
                size="small"
                variant="text"
                onClick={() => {
                  edited();
                  setOwn((o) => ({ ...o, [b.kind]: false }));
                }}
              >
                Use standard text
              </Button>
            </Box>
          </Stack>
        );
      })}
      {withSpecial && specialOn ? (
        <Stack spacing={0.5}>
          <LegalRichTextField
            label="Special terms"
            value={special}
            onChange={(html) => {
              edited();
              setSpecialDraft(html);
            }}
            minHeight={part === "special" ? minHeight : undefined}
            required={!hadSpecial}
            helperText={
              !hadSpecial || legal.specialTermsAddedByLegal
                ? "Added by Legal: the AM had none. They print in section 06 of the order form."
                : specialFrom
                  ? `${specialFrom} Change the wording only if it needs it.`
                  : legal.specialTermsByLegal
                    ? `Overridden by Legal. Before: "${legalPlainText(legal.deskSpecialTerms ?? legal.amSpecialTerms ?? "")}"`
                    : legal.deskSpecialTerms
                      ? "Override Deal Desk's special terms: change the wording only if it needs it."
                      : "Override the AM's special terms: change the wording only if it needs it."
            }
          />
          {canRemoveSpecial ? (
            <Box>
              <Button
                size="small"
                variant="text"
                color="error"
                onClick={() => {
                  edited();
                  setSpecialChoice(false);
                }}
              >
                Remove special terms
              </Button>
            </Box>
          ) : null}
        </Stack>
      ) : null}
      {withSpecial && !specialOn ? (
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Typography variant="body2" color="text.secondary">
            {hadSpecial ? "The special terms will be removed when you save." : "No special terms."}
          </Typography>
          <Button
            size="small"
            variant="text"
            onClick={() => {
              edited();
              setSpecialChoice(true);
            }}
          >
            {hadSpecial ? "Keep them" : "Add special terms"}
          </Button>
        </Stack>
      ) : null}
      {write.error ? <Alert severity="error">{messageOf(write.error) ?? "Couldn't save the terms. Try again."}</Alert> : null}
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Button variant="outlined" onClick={save} disabled={saved || !changed || addingEmpty || emptied || write.isPending}>
          {write.isPending ? "Saving…" : part === "special" ? "Save special terms" : part === "governing" ? "Save governing terms" : "Save terms"}
        </Button>
        {saved ? (
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: "success.main" }} role="status">
            <CircleCheckIcon size={16} aria-hidden />
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              Saved on this version
            </Typography>
          </Stack>
        ) : null}
      </Stack>
    </Stack>
  );
}
