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
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { Search, Trash2, TriangleAlert } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import { formatDate } from "../lib/leadFormat";
import { isacErrorMessage } from "../lib/isacError";
import { ConfirmDialog, IsacAdminPage } from "./AdminParts";
import { fallbackFor, resolveIndustry } from "./adminFormat";
import { useIndustryMapping, useNaicsSearch, useSaveIndustryPrefix } from "./useIsacAdmin";

type Pending =
  | { kind: "remove"; code: string; industry: string }
  | { kind: "move"; code: string; from: string; to: string };

const CODE_ROW = "64px minmax(0, 1fr) 190px 40px";
const RESULT_ROW = "64px minmax(0, 1fr) 190px 100px";

export default function IsacIndustryMappingPage() {
  return (
    <IsacAdminPage
      title="ISAC Industry Mapping"
      subtitle="Which Salesforce Industry a company gets from its NAICS code. Industry values come from Salesforce; edit them in Salesforce Setup."
    >
      <IndustryMappingScreen />
    </IsacAdminPage>
  );
}

function IndustryMappingScreen() {
  const mapping = useIndustryMapping();
  const save = useSaveIndustryPrefix();
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  // Kept after the dialog closes, so its text doesn't change while it fades out.
  const [pending, setPending] = useState<Pending | null>(null);
  const [confirming, setConfirming] = useState(false);
  const search = useNaicsSearch(useDebouncedValue(query));

  const data = mapping.data;
  const industries = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (data?.industries ?? []).filter((i) => !q || i.name.toLowerCase().includes(q));
  }, [data, filter]);

  if (mapping.isPending) {
    return <Box sx={{ display: "flex", justifyContent: "center", pt: 5 }}><CircularProgress size={28} /></Box>;
  }
  if (mapping.isError || !data) {
    return (
      <ErrorNotice error={mapping.error} onRetry={() => void mapping.refetch()} retrying={mapping.isFetching}>
        Couldn't load the industry mapping.
      </ErrorNotice>
    );
  }

  const current = data.industries.find((i) => i.name === selected) ?? data.industries[0] ?? null;
  const mappedCount = data.industries.reduce((n, i) => n + i.prefixes.length, 0);
  const inactiveCount = data.industries.filter((i) => i.active === false).length;
  const canAdd = data.picklist_available && current?.active === true;
  const busy = save.isPending ? save.variables?.prefix ?? null : null;
  const fallback = pending?.kind === "remove" ? fallbackFor(data, pending.code) : null;
  const results = canAdd && query.trim() ? search.data ?? [] : [];

  const submit = (prefix: string, industry: string | null) => save.mutate({ prefix, industry });
  const ask = (p: Pending) => {
    setPending(p);
    setConfirming(true);
  };
  const confirm = () => {
    if (!pending) return;
    submit(pending.code, pending.kind === "remove" ? null : pending.to);
    setConfirming(false);
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Typography variant="body2" color="text.secondary">
          <strong>{data.industries.length}</strong> industries · <strong>{mappedCount}</strong> NAICS codes mapped
        </Typography>
        {inactiveCount > 0 && (
          <Chip
            icon={<TriangleAlert size={14} />}
            label={`${inactiveCount} no longer active in Salesforce`}
            size="small"
            color="warning"
            variant="outlined"
          />
        )}
      </Stack>

      {!data.picklist_available && (
        <Alert severity="warning">
          Salesforce Industry values couldn't be loaded, so the mapping is read-only for now. Try again later.
        </Alert>
      )}
      {save.isError && (
        <Alert severity="error" onClose={() => save.reset()}>
          Couldn't save {save.variables?.prefix}: {isacErrorMessage(save.error)}
        </Alert>
      )}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "300px 1fr" }, gap: 2, minHeight: 520 }}>
        <Paper variant="outlined" sx={{ display: "flex", flexDirection: "column", overflow: "hidden", maxHeight: 640 }}>
          <Box sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
            <TextField
              size="small"
              fullWidth
              placeholder="Filter industries…"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={16} /></InputAdornment> } }}
            />
          </Box>
          <Box sx={{ flex: 1, overflowY: "auto" }} role="listbox" aria-label="Industries">
            {industries.map((i) => {
              const isCurrent = i.name === current?.name;
              return (
                <Box
                  key={i.name}
                  role="option"
                  tabIndex={0}
                  aria-selected={isCurrent}
                  onClick={() => setSelected(i.name)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelected(i.name); }
                  }}
                  sx={{
                    px: 2, py: 1, cursor: "pointer",
                    display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1,
                    borderBottom: 1, borderColor: "divider",
                    bgcolor: isCurrent ? "action.selected" : undefined,
                    "&:hover": { bgcolor: isCurrent ? "action.selected" : "action.hover" },
                    "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 },
                  }}
                >
                  <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                    {i.active === false && (
                      <Tooltip title="No longer active in Salesforce — move or remove its codes">
                        <Box component="span" sx={{ display: "flex", color: "warning.main" }}><TriangleAlert size={14} /></Box>
                      </Tooltip>
                    )}
                    <Typography variant="body2" noWrap sx={{ fontWeight: isCurrent ? 600 : 400 }}>{i.name}</Typography>
                  </Stack>
                  <Chip label={i.prefixes.length} size="small" variant={i.prefixes.length ? "filled" : "outlined"} />
                </Box>
              );
            })}
            {industries.length === 0 && (
              <Typography color="text.disabled" variant="body2" sx={{ p: 2 }}>No industries match.</Typography>
            )}
          </Box>
        </Paper>

        <Paper variant="outlined" sx={{ display: "flex", flexDirection: "column", overflow: "hidden", maxHeight: 640 }}>
          {!current ? (
            <Typography color="text.disabled" variant="body2" sx={{ p: 2 }}>No industries in Salesforce.</Typography>
          ) : (
            <>
              <Box sx={{ p: 2, borderBottom: 1, borderColor: "divider" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>{current.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Companies whose NAICS code starts with one of these codes get this industry. A longer code overrides a
                  shorter one.
                </Typography>
                {current.active === false && (
                  <Alert severity="warning" sx={{ mt: 1 }}>
                    This value is no longer active in Salesforce, so it is never sent. Move its codes to another industry
                    or remove them.
                  </Alert>
                )}
              </Box>

              <Box sx={{ overflowY: "auto", maxHeight: 240 }} aria-label={`${current.name} codes`}>
                {current.prefixes.length === 0 ? (
                  <Typography color="text.disabled" variant="body2" sx={{ p: 2 }}>No NAICS codes yet.</Typography>
                ) : current.prefixes.map((p) => (
                  <Box key={p.prefix} sx={{
                    display: "grid", gridTemplateColumns: CODE_ROW, columnGap: 2, alignItems: "center",
                    px: 2, py: 0.75, borderBottom: 1, borderColor: "divider",
                  }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.prefix}</Typography>
                    <Typography variant="body2" noWrap>{p.title ?? "—"}</Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {p.updated_by ?? "—"}{p.updated_at ? ` · ${formatDate(p.updated_at)}` : ""}
                    </Typography>
                    {busy === p.prefix ? <CircularProgress size={16} /> : (
                      <Tooltip title={`Remove ${p.prefix}`}>
                        <span>
                          <IconButton
                            size="small"
                            aria-label={`Remove ${p.prefix}`}
                            disabled={!!busy || !data.picklist_available}
                            onClick={() => ask({ kind: "remove", code: p.prefix, industry: current.name })}
                          >
                            <Trash2 size={16} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    )}
                  </Box>
                ))}
              </Box>

              <Divider />

              <Stack spacing={1} sx={{ p: 2, flex: 1, minHeight: 0 }}>
                <Typography variant="overline" color="text.secondary">Add NAICS codes</Typography>
                <TextField
                  size="small"
                  placeholder="Search by code (e.g. 5415) or title (e.g. software)…"
                  value={query}
                  disabled={!canAdd}
                  onChange={(e) => setQuery(e.target.value)}
                  slotProps={{
                    input: {
                      startAdornment: <InputAdornment position="start"><Search size={16} /></InputAdornment>,
                      endAdornment: search.isFetching ? <CircularProgress size={14} /> : undefined,
                    },
                  }}
                />
                {search.isError && canAdd && (
                  <Alert severity="error">Search failed: {isacErrorMessage(search.error)}</Alert>
                )}
                <Box sx={{ flex: 1, overflowY: "auto" }} aria-label="NAICS search results">
                  {results.map((r) => {
                    // From the mapping, not the search row, which can predate the last save.
                    const now = resolveIndustry(data, r.code);
                    const owner = now?.via === r.code ? now.industry : null;
                    const here = owner === current.name;
                    const elsewhere = owner !== null && !here;
                    return (
                      <Box key={r.code} sx={{
                        display: "grid", gridTemplateColumns: RESULT_ROW, columnGap: 2, alignItems: "center",
                        py: 0.75, borderBottom: 1, borderColor: "divider",
                      }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.code}</Typography>
                        <Typography variant="body2" noWrap>{r.title}</Typography>
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {!now
                            ? "Now: no industry"
                            : `Now: ${now.industry}${now.via !== r.code ? ` (via ${now.via})` : ""}${now.active ? "" : " · inactive, not sent"}`}
                        </Typography>
                        {busy === r.code ? <CircularProgress size={16} /> : (
                          <Button
                            size="small"
                            variant={elsewhere ? "outlined" : "contained"}
                            disabled={here || !!busy}
                            onClick={() => elsewhere
                              ? ask({ kind: "move", code: r.code, from: owner, to: current.name })
                              : submit(r.code, current.name)}
                          >
                            {here ? "Added" : elsewhere ? "Move here" : "Add"}
                          </Button>
                        )}
                      </Box>
                    );
                  })}
                  {canAdd && query.trim() && search.isSuccess && !search.isPlaceholderData && results.length === 0 && (
                    <Typography color="text.disabled" variant="body2">No NAICS codes match.</Typography>
                  )}
                </Box>
              </Stack>
            </>
          )}
        </Paper>
      </Box>

      <ConfirmDialog
        open={confirming}
        title={pending?.kind === "remove" ? `Remove ${pending.code}?` : `Move ${pending?.code}?`}
        confirmLabel={pending?.kind === "remove" ? "Remove" : "Move"}
        onCancel={() => setConfirming(false)}
        onConfirm={confirm}
      >
        {pending?.kind === "remove" && (
          !fallback
            ? <>Companies that get their industry through {pending.code} will no longer get one; nothing is sent to Salesforce for them until the code is mapped again.</>
            : !fallback.active
              ? <>Companies that get their industry through {pending.code} will fall back to {fallback.via}, which is mapped to {fallback.industry}. That value is no longer active in Salesforce, so nothing is sent for them.</>
              : fallback.industry === pending.industry
                ? <>Companies that get their industry through {pending.code} still get {pending.industry} through {fallback.via}.</>
                : <>Companies that get their industry through {pending.code} will get {fallback.industry} (through {fallback.via}) instead of {pending.industry}.</>
        )}
        {pending?.kind === "move" && (
          <>{pending.code} is mapped to {pending.from}. Companies that get their industry through {pending.code} will get {pending.to} instead.</>
        )}
      </ConfirmDialog>
    </Stack>
  );
}
