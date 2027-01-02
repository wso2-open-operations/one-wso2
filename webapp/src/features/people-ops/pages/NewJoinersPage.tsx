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

import { useMemo, useState } from "react";
import { Outlet, useNavigate } from "react-router";
import {
  AdapterDateFns,
  Box,
  Button,
  Chip,
  CircularProgress,
  DatePickers,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { EyeIcon, InboxIcon, SearchIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import PeopleOpsShell from "../components/PeopleOpsShell";
import { lastRealPage } from "../components/paging";
import { usePeopleOpsGate } from "../api/usePeopleOpsGate";
import { useNewJoiners } from "../api/useNewJoiners";
import type { NewJoiner } from "../api/peopleOpsTypes";
import { namedCountry } from "../masterdata/countryLabel";
import type { NewJoinersOutletContext } from "../onboarding/NewJoinerDocumentsRoute";
import OnboardingEmailDialog from "../onboarding/OnboardingEmailDialog";
import {
  DOCUMENTS_STATUS_CHIP,
  FROM_LIST_STATE,
  NEW_JOINERS_PAGE_SIZE,
  defaultStartFrom,
  isDefaultStartRange,
  newJoinerName,
  startRangeFor,
  visibleNewJoiners,
} from "../onboarding/newJoiners";

// New Joiners: everyone whose latest ATS offer is accepted, so People Ops can
// start onboarding them (docs/specs/new-joiners.md). Each row opens that
// joiner's onboarding email (OnboardingEmailDialog), to change and send it, and
// marks it Draft or Sent once HR has saved or sent it.
// Once the email is sent, the Documents column shows where the joiner's
// documents stand and opens them at their own address, <page>/<application
// ID>/documents (NewJoinerDocumentsRoute, the page's child route), to verify.
// That address is also the link in the email that tells the recruiter the
// documents are ready, so it opens them whatever dates the page shows.
// Open to People Ops admins and the recruitment team, as the People App backend
// has it. A recruiter who isn't an admin only ever gets their own new joiners;
// admins get a "Mine only" switch, off by default.
//
// Only the new joiners whose start date falls in the picked range are loaded:
// the backend filters the dates, so the page never downloads the whole history.
// It opens on the last 30 days and later. Search, sorting and paging happen in
// the browser, on the rows loaded (onboarding/newJoiners.ts).

const { DatePicker, LocalizationProvider } = DatePickers;

const COLUMNS = [
  "Candidate",
  "Personal email",
  "Position",
  "Employment type",
  "Country",
  "Location",
  "Start date",
  "Accepted on",
  "Onboarding email",
  "Documents",
] as const;

const BAD_DATES = "Enter full dates, with “to” on or after “from”.";
const WIDEN = "Widen the start dates to see more.";

// A change to a date waits this long before loading, so typing one doesn't
// send a request per keystroke.
const DATE_SETTLE_MS = 300;

// Each date field gets a Clear (×) button: an empty date means no limit, and
// emptying both is how People Ops reach someone who started long ago.
const PICKER_SLOTS = { field: { clearable: true }, textField: { size: "small" } } as const;

const orDash = (value: string | null) => (value && value.trim() ? value : "—");
const dateKey = (date: Date | null) => (date === null ? "" : String(date.getTime()));

export default function NewJoinersPage() {
  return (
    <PeopleOpsShell access="newJoiners" title="New Joiners" subtitle="Everyone who has accepted an offer in the ATS.">
      <LocalizationProvider dateAdapter={AdapterDateFns}>
        <NewJoinersList />
      </LocalizationProvider>
    </PeopleOpsShell>
  );
}

function NewJoinersList() {
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState<Date | null>(defaultStartFrom);
  const [to, setTo] = useState<Date | null>(null);
  const range = startRangeFor(useDebouncedValue(from, DATE_SETTLE_MS), useDebouncedValue(to, DATE_SETTLE_MS));
  const { isAdmin } = usePeopleOpsGate();
  // The backend narrows a non-admin recruiter to their own regardless; asking
  // for it keeps the request and the cache entry honest.
  const [adminMine, setAdminMine] = useState(false);
  const mine = !isAdmin || adminMine;
  const joiners = useNewJoiners(range, mine);
  const [emailFor, setEmailFor] = useState<NewJoiner | null>(null);
  const navigate = useNavigate();

  // The page belongs to one set of dates + search. Any change starts again
  // from the first page — even one back to a view seen before, so the stored
  // page is reset on the change itself, not just left behind under an old key.
  const viewKey = `${dateKey(from)}|${dateKey(to)}|${search}|${mine}`;
  const [paging, setPaging] = useState({ key: viewKey, page: 0 });
  const changeView = (next: { search?: string; from?: Date | null; to?: Date | null; mine?: boolean }) => {
    const nextSearch = next.search ?? search;
    const nextFrom = next.from !== undefined ? next.from : from;
    const nextTo = next.to !== undefined ? next.to : to;
    const nextMine = next.mine !== undefined ? next.mine : adminMine;
    setSearch(nextSearch);
    setAdminMine(nextMine);
    setFrom(nextFrom);
    setTo(nextTo);
    setPaging({ key: `${dateKey(nextFrom)}|${dateKey(nextTo)}|${nextSearch}|${!isAdmin || nextMine}`, page: 0 });
  };

  const all = joiners.data;
  const rows = useMemo(() => visibleNewJoiners(all ?? [], { search }), [all, search]);
  const page = lastRealPage(paging.key === viewKey ? paging.page : 0, rows.length, NEW_JOINERS_PAGE_SIZE);
  const pageRows = rows.slice(page * NEW_JOINERS_PAGE_SIZE, (page + 1) * NEW_JOINERS_PAGE_SIZE);

  // The documents route finds its joiner in the rows loaded, and asks for them
  // on their own once it's sure they aren't there.
  const outlet: NewJoinersOutletContext = {
    listed: joiners.isError || range === null ? [] : joiners.isPending ? undefined : (all ?? []),
  };

  if (joiners.isError) {
    return (
      <>
        <Outlet context={outlet} />
        <ErrorNotice error={joiners.error} onRetry={() => void joiners.refetch()}>
          Couldn't load new joiners.
        </ErrorNotice>
      </>
    );
  }

  return (
    <Box>
      <Box sx={{ display: "flex", alignItems: "flex-start", flexWrap: "wrap", gap: 1.5, mb: 1.5 }}>
        <TextField
          size="small"
          value={search}
          onChange={(e) => changeView({ search: e.target.value })}
          placeholder="Search name, email or position"
          sx={{ flex: "1 1 240px", maxWidth: 340 }}
          slotProps={{
            htmlInput: { "aria-label": "Search name, email or position" },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon size={16} />
                </InputAdornment>
              ),
              endAdornment: search ? (
                <InputAdornment position="end">
                  <IconButton size="small" aria-label="Clear search" onClick={() => changeView({ search: "" })}>
                    <XIcon size={14} />
                  </IconButton>
                </InputAdornment>
              ) : null,
            },
          }}
        />
        <DatePicker
          label="Start date from"
          value={from}
          onChange={(date: Date | null) => changeView({ from: date })}
          slotProps={PICKER_SLOTS}
        />
        <DatePicker
          label="Start date to"
          value={to}
          minDate={from && !Number.isNaN(from.getTime()) ? from : undefined}
          onChange={(date: Date | null) => changeView({ to: date })}
          slotProps={PICKER_SLOTS}
        />
        {isAdmin && (
          <FormControlLabel
            label="Mine only"
            control={<Switch checked={adminMine} onChange={(e) => changeView({ mine: e.target.checked })} />}
            sx={{ mt: 0.5 }}
          />
        )}
        {(!isDefaultStartRange(from, to) || adminMine) && (
          <Button
            size="small"
            onClick={() => changeView({ from: defaultStartFrom(), to: null, search: "", mine: false })}
            sx={{ mt: 0.5 }}
          >
            Reset
          </Button>
        )}
      </Box>

      <Outlet context={outlet} />

      {range === null ? (
        <Notice message={BAD_DATES} />
      ) : joiners.isPending ? (
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 2 }}>
          <CircularProgress size={16} aria-label="Loading new joiners" />
          <Typography variant="body2" color="text.secondary">
            Loading new joiners…
          </Typography>
        </Stack>
      ) : (
        <>
          <TableContainer sx={{ border: 1, borderColor: "divider", borderRadius: 1, bgcolor: "background.paper" }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {COLUMNS.map((column) => (
                    <TableCell key={column} sx={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                      {column}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={COLUMNS.length} sx={{ borderBottom: 0 }}>
                      <EmptyState
                        loadedAny={(all?.length ?? 0) > 0}
                        datesSet={range.from !== null || range.to !== null}
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  pageRows.map((joiner) => (
                    <TableRow key={joiner.offerId} hover>
                      <TableCell sx={{ fontWeight: 500 }}>{orDash(newJoinerName(joiner))}</TableCell>
                      <TableCell>{orDash(joiner.personalEmail)}</TableCell>
                      <TableCell>{orDash(joiner.position)}</TableCell>
                      <TableCell>{orDash(joiner.employmentType)}</TableCell>
                      <TableCell>
                        {orDash(joiner.offerCountry && namedCountry(joiner.offerCountry, joiner.offerCountryName))}
                      </TableCell>
                      <TableCell>{orDash(joiner.offerLocation)}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                        {orDash(joiner.startDate)}
                      </TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                        {orDash(joiner.acceptedOn)}
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={1} alignItems="center">
                          {joiner.onboardingEmailStatus === "SENT" && (
                            <Chip label="Sent" size="small" color="success" variant="outlined" />
                          )}
                          {joiner.onboardingEmailStatus === "DRAFT" && (
                            <Chip label="Draft" size="small" variant="outlined" />
                          )}
                          <Tooltip title="Preview onboarding email">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => setEmailFor(joiner)}
                              aria-label={`Preview onboarding email for ${newJoinerName(joiner) || "this new joiner"}`}
                            >
                              <EyeIcon size={18} />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </TableCell>
                      <TableCell>
                        {joiner.documentsStatus !== null && (
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Chip
                              label={DOCUMENTS_STATUS_CHIP[joiner.documentsStatus].label}
                              size="small"
                              color={DOCUMENTS_STATUS_CHIP[joiner.documentsStatus].color}
                              variant="outlined"
                            />
                            <Tooltip title="View documents">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() =>
                                  void navigate(`${joiner.candidateVacancyId}/documents`, { state: FROM_LIST_STATE })
                                }
                                aria-label={`Open documents for ${newJoinerName(joiner) || "this new joiner"}`}
                              >
                                <EyeIcon size={18} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
          {rows.length > 0 && (
            <TablePagination
              component="div"
              count={rows.length}
              page={page}
              rowsPerPage={NEW_JOINERS_PAGE_SIZE}
              rowsPerPageOptions={[NEW_JOINERS_PAGE_SIZE]}
              onPageChange={(_, next) => setPaging({ key: viewKey, page: next })}
            />
          )}
        </>
      )}
      <OnboardingEmailDialog joiner={emailFor} onClose={() => setEmailFor(null)} />
    </Box>
  );
}

// "Nobody yet", "nobody in these dates" and "your search hid everyone" need
// different fixes, so they read differently.
function EmptyState({ loadedAny, datesSet }: { loadedAny: boolean; datesSet: boolean }) {
  const message = !loadedAny && !datesSet
    ? "No one has accepted an offer yet."
    : `${loadedAny ? "No new joiners match your search." : "No new joiners start in these dates."}${datesSet ? ` ${WIDEN}` : ""}`;
  return <Notice message={message} />;
}

function Notice({ message }: { message: string }) {
  return (
    <Box
      sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1, py: 5, color: "text.disabled" }}
    >
      <InboxIcon size={32} />
      <Typography variant="body2">{message}</Typography>
    </Box>
  );
}
