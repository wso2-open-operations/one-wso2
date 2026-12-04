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

import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { Link as RouterLink } from "react-router";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  IconButton,
  Link,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { Download, X } from "@wso2/oxygen-ui-icons-react";
import { saveBlob } from "../../events/lib/download";
import { useIsacAskApi } from "../api/useIsac";
import { isacErrorMessage } from "../lib/isacError";
import { httpUrl } from "../lib/leadFormat";
import { type CellType, type LinkValue, blockKind, columnsFor, filledBy, kindLabel, money, rowDetails, toCsv, withPageLinks } from "./askColumns";
import type { RowsBlock } from "./askTypes";

// A big account can hold thousands of people; the CSV always has them all.
const MAX_ROWS = 200;
const RESOLVE_CAP = 1000;
const TAG_LIMIT = 3;

function download(name: string, items: Record<string, unknown>[], kind?: string) {
  saveBlob(new Blob([toCsv(withPageLinks(items, kind))], { type: "text/csv;charset=utf-8" }), name);
}

const fileName = (block: RowsBlock, all = false) =>
  (!all && block.filename) ||
  `isac-ask-${kindLabel(block).replace(/\s+/g, "-")}${all ? "-all" : ""}-${Date.now()}.csv`;

export default function ResultsTable({ block }: { block: RowsBlock }) {
  const api = useIsacAskApi();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  // Enriched uploads: a row opens to show every field, the filled ones marked.
  const [openRow, setOpenRow] = useState<number | null>(null);
  const label = kindLabel(block);
  const enriched = blockKind(block).startsWith("enriched_");

  if (!block.items.length) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
        No {label} matched.
      </Typography>
    );
  }

  const columns = columnsFor(block);
  const total = block.total ?? block.items.length;
  const canExportAll =
    !!block.input && total > block.items.length && (block.tool === "search_accounts" || block.tool === "search_people");

  const exportAll = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const r = await api.resolve(block.tool, block.input ?? {});
      download(fileName(block, true), r.items, blockKind(block));
    } catch (e) {
      setExportError(`Export failed. ${isacErrorMessage(e)}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Box sx={{ mt: 1.5 }}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mb: 0.5, flexWrap: "wrap" }}>
        <Typography variant="caption" color="text.secondary">
          {total.toLocaleString()} {label}
          {block.source ? ` · ${block.source}` : ""} · showing {Math.min(block.items.length, MAX_ROWS).toLocaleString()}
          {block.items.length > MAX_ROWS ? " (the CSV has all of them)" : ""}
        </Typography>
        <Box sx={{ display: "flex", gap: 0.5 }}>
          {canExportAll && (
            <Button
              size="small"
              disabled={exporting}
              onClick={() => void exportAll()}
              startIcon={exporting ? <CircularProgress size={12} /> : <Download size={14} />}
            >
              {exporting ? "Exporting…" : `Download all ${Math.min(total, RESOLVE_CAP).toLocaleString()}`}
            </Button>
          )}
          <Button size="small" startIcon={<Download size={14} />} onClick={() => download(fileName(block), block.items, blockKind(block))}>
            Download CSV
          </Button>
        </Box>
      </Box>
      {exportError && (
        <Alert severity="error" sx={{ mb: 1 }}>
          {exportError}
        </Alert>
      )}
      <TableContainer sx={{ border: 1, borderColor: "divider", maxHeight: 440 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              {columns.map((c) => (
                <TableCell key={c.label} sx={{ whiteSpace: "nowrap" }}>
                  {c.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {block.items.slice(0, MAX_ROWS).map((it, ri) => (
              <TableRow
                key={ri}
                hover
                {...(enriched && {
                  selected: openRow === ri,
                  tabIndex: 0,
                  "aria-expanded": openRow === ri,
                  sx: { cursor: "pointer" },
                  onClick: (e: MouseEvent) => {
                    if (!(e.target as HTMLElement).closest("a")) setOpenRow(openRow === ri ? null : ri);
                  },
                  onKeyDown: (e: KeyboardEvent) => {
                    if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      setOpenRow(openRow === ri ? null : ri);
                    }
                  },
                })}
              >
                {columns.map((c) => {
                  const by = filledBy(it, c.key);
                  const cell = <Cell type={c.type} value={c.get(it)} />;
                  return (
                    <TableCell key={c.label} sx={{ maxWidth: 260, ...(by && { bgcolor: "action.selected" }) }}>
                      {by ? (
                        <Tooltip title={`Filled by ${by}`} arrow describeChild>
                          <span>{cell}</span>
                        </Tooltip>
                      ) : (
                        cell
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {enriched && openRow !== null && block.items[openRow] && <RowDetails item={block.items[openRow]} onClose={() => setOpenRow(null)} />}
    </Box>
  );
}

/** Below the table, not in it: a detail row would span the table's scroll width and push fields off-screen. */
function RowDetails({ item, onClose }: { item: Record<string, unknown>; onClose: () => void }) {
  const { title, fields } = rowDetails(item);
  return (
    <Paper variant="outlined" sx={{ mt: 1, p: 1.5 }} role="region" aria-label={`${title} details`}>
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1 }}>
        <Typography variant="subtitle2">{title}</Typography>
        <IconButton size="small" aria-label="Close details" onClick={onClose}>
          <X size={16} />
        </IconButton>
      </Box>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(2, minmax(0, 1fr))" }, columnGap: 3, rowGap: 0.75 }}>
        {fields.map((f) => (
          <Box key={f.key} sx={{ display: "flex", gap: 1, minWidth: 0, alignItems: "baseline" }}>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ flex: "0 0 132px" }}>
              {f.label}
            </Typography>
            <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
              {f.value}
              {f.by && <Chip size="small" variant="outlined" color="primary" label={f.by} sx={{ ml: 0.75, height: 18 }} />}
            </Typography>
          </Box>
        ))}
      </Box>
    </Paper>
  );
}

const DASH = (
  <Box component="span" sx={{ color: "text.disabled" }}>
    —
  </Box>
);

export function Cell({ type, value }: { type: CellType; value: unknown }) {
  if (type === "link" && value && typeof value === "object") {
    const { text, href } = value as LinkValue;
    if (text === null || text === undefined || text === "") return DASH;
    if (!href) return <>{String(text)}</>;
    // Lead and company pages are routes in One; links elsewhere are external. Both open
    // in a new tab so the conversation stays where it is.
    return href.startsWith("/") ? (
      <Link component={RouterLink} to={href} target="_blank" underline="hover">
        {String(text)}
      </Link>
    ) : (
      <Link href={href} target="_blank" rel="noopener noreferrer" underline="hover">
        {String(text)}
      </Link>
    );
  }
  if (value === null || value === undefined || value === "") return DASH;
  switch (type) {
    case "score": {
      const n = Number(value) || 0;
      return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 72 }}>
          <Box sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: "action.hover", overflow: "hidden" }}>
            <Box sx={{ height: "100%", width: `${Math.max(0, Math.min(100, n))}%`, bgcolor: "primary.main" }} />
          </Box>
          <Box component="span" sx={{ fontVariantNumeric: "tabular-nums" }}>
            {n}
          </Box>
        </Box>
      );
    }
    case "tier": {
      const v = String(value).toLowerCase();
      return (
        <Chip
          size="small"
          variant="outlined"
          color={v === "hot" ? "error" : v === "warm" ? "warning" : "default"}
          label={String(value)}
          sx={{ textTransform: "capitalize" }}
        />
      );
    }
    case "stage":
    case "status":
      return <Chip size="small" variant="outlined" label={String(value)} sx={{ textTransform: "capitalize" }} />;
    case "url": {
      const raw = String(value);
      const href = httpUrl(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
      return href ? (
        <Link href={href} target="_blank" rel="noopener noreferrer" underline="hover">
          {raw.replace(/^https?:\/\//i, "")}
        </Link>
      ) : (
        <>{raw}</>
      );
    }
    case "tags": {
      const all = Array.isArray(value) ? value.map(String) : [String(value)];
      return (
        <Tooltip title={all.length > TAG_LIMIT ? all.join(", ") : ""} arrow>
          <Box sx={{ display: "flex", gap: 0.5, alignItems: "center", overflow: "hidden" }}>
            {all.slice(0, TAG_LIMIT).map((t, i) => (
              <Chip key={i} size="small" label={t} sx={{ maxWidth: 120 }} />
            ))}
            {all.length > TAG_LIMIT && (
              <Typography variant="caption" color="text.secondary">
                +{all.length - TAG_LIMIT}
              </Typography>
            )}
          </Box>
        </Tooltip>
      );
    }
    case "boolean":
      return <>{value ? "Yes" : "No"}</>;
    case "date":
      return <>{String(value).slice(0, 10)}</>;
    case "money": {
      const n = Number(value);
      return <>{Number.isFinite(n) ? money.format(n) : String(value)}</>;
    }
    case "number":
      return <>{typeof value === "number" ? value.toLocaleString() : String(value)}</>;
    default:
      return <>{typeof value === "object" ? "—" : String(value)}</>;
  }
}
