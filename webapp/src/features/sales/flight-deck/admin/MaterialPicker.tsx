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


import { useState } from "react";
import { Alert, Box, Button, Chip, List, ListItemButton, ListItemText, Skeleton, TextField, Typography } from "@wso2/oxygen-ui";
import { useDebouncedValue } from "@hooks/useDebouncedValue";
import type { CardMaterial } from "../layout/homeLayout";
import { typeName } from "./contentForm";
import { useAdminContentPicker } from "./useAdminContent";

/** Searches the Library and picks one content; shared by the card editor and the banner editor. */
export default function MaterialPicker({ value, onChange, error, warning }: { value: CardMaterial | undefined; onChange: (material: CardMaterial | undefined) => void; error?: string; warning?: string }) {
  const [term, setTerm] = useState("");
  const search = useDebouncedValue(term.trim(), 300);
  const list = useAdminContentPicker(search, true);
  const seen = new Set<number>();
  const items = (list.data?.pages ?? []).flatMap((p) => p.items).filter((row) => !seen.has(row.contentId) && seen.add(row.contentId));
  const total = list.data?.pages[list.data.pages.length - 1]?.total ?? 0;

  return (
    <Box>
      <Typography variant="body2" sx={{ mb: 0.75, fontWeight: 600 }}>Material</Typography>
      {value && (
        <Chip sx={{ mb: 1, maxWidth: "100%" }} color="primary" variant="outlined" label={value.title} onDelete={() => onChange(undefined)} />
      )}
      {warning && <Alert severity="warning" sx={{ mb: 1 }}>{warning}</Alert>}
      <TextField size="small" fullWidth placeholder="Search for the material" value={term} onChange={(e) => setTerm(e.target.value.slice(0, 100))} error={Boolean(error)} helperText={error} slotProps={{ htmlInput: { "aria-label": "Search for the material" } }} />
      <Box sx={{ mt: 1, border: 1, borderColor: "divider", borderRadius: "12px", maxHeight: 220, overflowY: "auto" }}>
        {list.isError && !list.data ? (
          <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void list.refetch()}>Retry</Button>}>Couldn&apos;t load the contents.</Alert>
        ) : !list.data ? (
          <Box aria-busy="true" aria-label="Loading the contents" sx={{ p: 1 }}>{[0, 1, 2].map((k) => <Skeleton key={k} height={36} />)}</Box>
        ) : items.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>Nothing found.</Typography>
        ) : (
          <List dense disablePadding>
            {items.map((row) => {
              const link = row.contentLink ?? "";
              const usable = /^https:\/\//i.test(link) && link.length <= 300 && Boolean(row.description?.trim());
              return (
                <ListItemButton
                  key={row.contentId}
                  disabled={!usable}
                  selected={value?.contentId === row.contentId}
                  onClick={() => onChange({ contentId: row.contentId, title: (row.description ?? "").trim().slice(0, 300), link, type: (row.contentType ?? "").slice(0, 30) })}
                >
                  <ListItemText primary={row.description?.trim() || "(No title)"} secondary={`${typeName(row.contentType, row.contentSubtype)}${usable ? "" : " · its link isn't https"}`} />
                </ListItemButton>
              );
            })}
          </List>
        )}
        {list.isError && items.length > 0 && (
          <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void list.fetchNextPage()}>Retry</Button>}>Couldn&apos;t load more.</Alert>
        )}
        {list.hasNextPage && (
          <Button fullWidth size="small" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{list.isFetchingNextPage ? "Loading…" : "Show more"}</Button>
        )}
      </Box>
      {items.length > 0 && <Typography variant="caption" color="text.secondary">{`Showing ${items.length} of ${total}`}</Typography>}
    </Box>
  );
}
