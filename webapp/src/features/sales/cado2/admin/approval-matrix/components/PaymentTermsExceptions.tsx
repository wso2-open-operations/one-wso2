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

import { useState, type JSX } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@wso2/oxygen-ui";
import { PencilIcon, PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import { useMatrixAccountSearch } from "@features/sales/cado2/approvals/api/useApprovalApi";
import type { PaymentTermsException } from "@features/sales/cado2/approvals/api/approvalTypes";
import type { Account } from "@features/sales/cado2/quotes/api/quoteTypes";
import { formatDate } from "@features/sales/cado2/quotes/form/draftForm";

interface PaymentTermsExceptionsProps {
  readonly exceptions: readonly PaymentTermsException[];
  /** The limit for everyone (Settings.paymentTermsDays): an exception must be above it. */
  readonly limitDays: number;
  readonly onChange: (next: PaymentTermsException[]) => void;
}

/** Today as YYYY-MM-DD in the viewer's time zone, to grey out an exception past its end. */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Two Salesforce IDs name the same record: the first 15 characters, case-sensitive. */
const sameAccount = (a: string, b: string) => a.slice(0, 15) === b.slice(0, 15);

/** An exception the limit for everyone has caught up with: it changes nothing, and the backend refuses to save it. */
const belowLimit = (x: PaymentTermsException, limitDays: number) => x.maxDays <= limitDays;

/** What tells two same-named accounts apart in the search: region, sub-region and the Salesforce ID. */
const detailOf = (a: Account) => [a.salesRegion, a.subRegion, a.id.slice(0, 15)].filter(Boolean).join(" · ");

/**
 * The payment-terms exceptions (D202), inside the Payment terms card: accounts
 * whose contract allows longer payment terms. Up to an entry's limit, the
 * account that pays Choreo Labs needs Deal Desk, not the CFO. Saved with the matrix.
 */
export default function PaymentTermsExceptions({ exceptions, limitDays, onChange }: PaymentTermsExceptionsProps): JSX.Element {
  // The exception being edited, as it was when the dialog opened, "new", or null when the
  // dialog is closed. Kept by account, not by row position: the matrix can refresh meanwhile.
  const [editing, setEditing] = useState<PaymentTermsException | "new" | null>(null);
  const now = today();
  const isEdited = (x: PaymentTermsException) => editing !== null && editing !== "new" && sameAccount(x.accountId, editing.accountId);
  const stale = exceptions.filter((x) => belowLimit(x, limitDays));

  return (
    // Indented under the Payment terms rule, with a rule line on the left: a sub-section of it.
    <Box sx={{ mt: 2, ml: { md: 3 }, pl: 2, py: 0.5, borderLeft: 2, borderColor: "divider" }}>
      <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
        Contractual exceptions
      </Typography>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
        Customers or partners whose contract allows longer payment terms. Up to their limit, Deal Desk approves the
        payment terms and the CFO isn&apos;t asked; above it, the CFO approves as usual. An exception applies only when
        that account pays Choreo Labs: the customer on a direct deal, or the partner on a partner deal.
      </Typography>
      {exceptions.length ? (
        <Box component="table" aria-label="Payment terms exceptions" sx={{ width: "100%", borderCollapse: "collapse", mb: 1 }}>
          <Box component="thead">
            <Box component="tr" sx={{ "& th": { textAlign: "left", py: 0.5, pr: 2, typography: "caption", color: "text.secondary" } }}>
              <th>Account</th>
              <th>Up to</th>
              <th>Valid until</th>
              <th>Reference</th>
              <th aria-label="Actions" />
            </Box>
          </Box>
          <Box component="tbody">
            {exceptions.map((x) => {
              const ended = x.validUntil !== null && x.validUntil < now;
              const below = belowLimit(x, limitDays);
              return (
                <Box
                  component="tr"
                  key={x.accountId}
                  sx={{ opacity: ended ? 0.55 : 1, "& td": { py: 0.75, pr: 2, typography: "body2", borderTop: 1, borderColor: "divider" } }}
                >
                  <td>{x.accountName}</td>
                  <td>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <span>Net {x.maxDays}</span>
                      {below ? <Chip size="small" color="warning" label="Below the limit" /> : null}
                    </Stack>
                  </td>
                  <td>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <span>{x.validUntil ? formatDate(x.validUntil) : "No end date"}</span>
                      {ended ? <Chip size="small" label="Ended" /> : null}
                    </Stack>
                  </td>
                  <td>{x.reference}</td>
                  <Box component="td" sx={{ whiteSpace: "nowrap", textAlign: "right" }}>
                    <IconButton size="small" aria-label={`Edit the exception for ${x.accountName}`} onClick={() => setEditing(x)}>
                      <PencilIcon size={16} />
                    </IconButton>
                    <IconButton
                      size="small"
                      aria-label={`Remove the exception for ${x.accountName}`}
                      onClick={() => onChange(exceptions.filter((y) => !sameAccount(y.accountId, x.accountId)))}
                    >
                      <Trash2Icon size={16} />
                    </IconButton>
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          No exceptions yet. For every account, payment terms above Net {limitDays} need the CFO.
        </Typography>
      )}
      {stale.length ? (
        <Typography variant="body2" color="warning.main" sx={{ mb: 1 }}>
          {stale.length === 1 ? "One exception is" : `${stale.length} exceptions are`} at or below Net {limitDays}, the limit for
          everyone, so {stale.length === 1 ? "it changes" : "they change"} nothing. Raise {stale.length === 1 ? "it" : "them"} above
          Net {limitDays} or remove {stale.length === 1 ? "it" : "them"} before saving.
        </Typography>
      ) : null}
      <Button size="small" startIcon={<PlusIcon size={16} />} onClick={() => setEditing("new")}>
        Add exception
      </Button>
      {editing !== null ? (
        <ExceptionDialog
          initial={editing === "new" ? null : editing}
          gone={editing !== "new" && !exceptions.some(isEdited)}
          limitDays={limitDays}
          taken={exceptions.filter((x) => !isEdited(x)).map((x) => x.accountId)}
          onCancel={() => setEditing(null)}
          onSave={(x) => {
            onChange(editing === "new" ? [...exceptions, x] : exceptions.map((y) => (isEdited(y) ? x : y)));
            setEditing(null);
          }}
        />
      ) : null}
    </Box>
  );
}

function ExceptionDialog({
  initial,
  gone,
  limitDays,
  taken,
  onCancel,
  onSave,
}: {
  initial: PaymentTermsException | null;
  /** The exception being edited is no longer in the matrix (it refreshed meanwhile): nothing to save into. */
  gone: boolean;
  limitDays: number;
  /** The other exceptions' accounts: one exception per account. */
  taken: readonly string[];
  onCancel: () => void;
  onSave: (x: PaymentTermsException) => void;
}): JSX.Element {
  const [account, setAccount] = useState<{ id: string; name: string } | null>(
    initial ? { id: initial.accountId, name: initial.accountName } : null,
  );
  const [days, setDays] = useState(initial ? String(initial.maxDays) : "");
  const [validUntil, setValidUntil] = useState(initial?.validUntil ?? "");
  const [reference, setReference] = useState(initial?.reference ?? "");
  const [term, setTerm] = useState("");
  const accounts = useMatrixAccountSearch(useDebouncedValue(term, 300));

  // Kept as typed; only spaces around the number are ignored, so "6 0" stays "6 0" and is refused.
  const n = Number(days.trim());
  const duplicate = account !== null && taken.some((id) => sameAccount(id, account.id));
  const errors = {
    account: duplicate ? "This account already has an exception" : "",
    days: days !== "" && (!/^\d+$/.test(days.trim()) || n <= limitDays || n > 365) ? `Enter a number of days above ${limitDays} and at most 365` : "",
    // YYYY-MM-DD, as the backend expects; a date field can let through a year of 5 digits.
    validUntil: validUntil !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(validUntil) ? "Enter a date up to 31 Dec 9999" : "",
  };
  const ready =
    !gone && account !== null && !duplicate && days !== "" && !errors.days && !errors.validUntil && reference.trim() !== "";

  return (
    <Dialog open onClose={onCancel} fullWidth maxWidth="sm" aria-labelledby="payment-terms-exception-title">
      <DialogTitle id="payment-terms-exception-title">{initial ? "Edit exception" : "Add exception"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {gone ? (
            <Typography variant="body2" color="error">
              This exception was removed from the matrix while you were editing it. Cancel, then check the list.
            </Typography>
          ) : null}
          {initial ? (
            <TextField size="small" label="Account" value={initial.accountName} disabled helperText="To use another account, remove this exception and add a new one." />
          ) : (
            <Autocomplete
              options={accounts.data ?? []}
              getOptionLabel={(a: Account) => a.name ?? a.id}
              getOptionKey={(a: Account) => a.id}
              renderOption={({ key, ...props }, a: Account) => (
                <li key={key} {...props}>
                  <Box>
                    <Typography variant="body2">{a.name ?? a.id}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {detailOf(a)}
                    </Typography>
                  </Box>
                </li>
              )}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              filterOptions={(x) => x}
              loading={accounts.isFetching}
              onInputChange={(_, v) => setTerm(v)}
              onChange={(_, a) => setAccount(a ? { id: a.id, name: a.name ?? a.id } : null)}
              noOptionsText={
                term.trim().length < 3 ? "Type at least 3 letters" : accounts.error ? "Couldn't search Salesforce. Try again." : "No matching accounts"
              }
              renderInput={(params) => (
                <TextField
                  {...params}
                  size="small"
                  label="Account"
                  error={Boolean(errors.account)}
                  helperText={errors.account || "The Salesforce account that pays Choreo Labs: the customer on a direct deal, or the partner on a partner deal."}
                />
              )}
            />
          )}
          <TextField
            size="small"
            label="Up to Net (days)"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            error={Boolean(errors.days)}
            helperText={errors.days || `Above Net ${limitDays}, the limit for everyone. Above this, the CFO approves as usual.`}
            slotProps={{ htmlInput: { inputMode: "numeric" } }}
          />
          <TextField
            size="small"
            type="date"
            label="Valid until (optional)"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            error={Boolean(errors.validUntil)}
            helperText={errors.validUntil || "The contract's last day. Leave empty for no end date."}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: "9999-12-31" } }}
          />
          <TextField
            size="small"
            label="Reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            helperText="The contract that allows these payment terms. Shown to Deal Desk on the quote."
            slotProps={{ htmlInput: { maxLength: 255 } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!ready}
          onClick={() =>
            account &&
            onSave({ accountId: account.id, accountName: account.name, maxDays: n, validUntil: validUntil || null, reference: reference.trim() })
          }
        >
          {initial ? "Save" : "Add"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
