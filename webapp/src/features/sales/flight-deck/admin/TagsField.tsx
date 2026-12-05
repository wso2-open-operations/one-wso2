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

import { useEffect, useRef, useState } from "react";
import { Alert, Autocomplete, Box, IconButton, TextField, Tooltip } from "@wso2/oxygen-ui";
import { Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import ConfirmDelete from "./ConfirmDelete";
import { readTagInput, uniqueTags } from "./tagAdmin";
import { serverReason } from "./serverReason";
import { useCreateTag, useDeleteTag } from "./useStructureAdmin";

type Option = { kind: "tag"; name: string } | { kind: "add"; name: string };

export default function TagsField({ value, existing, onChange, onPending }: { value: string[]; existing: readonly string[]; onChange: (tags: string[]) => void; /** Told when a new tag is being made, so what holds this field can wait for it before saving. */ onPending?: (pending: boolean) => void }) {
  const create = useCreateTag();
  const remove = useDeleteTag();
  // What is chosen right now, for a tag that finishes being made after the person has chosen more.
  const latest = useRef(value);
  // Batches of new tags being made at once: the field is only done when the last of them is.
  const making = useRef(0);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const [text, setText] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [deleteProblem, setDeleteProblem] = useState<string | null>(null);

  const options: Option[] = existing.map((name) => ({ kind: "tag", name }));
  const chosen: Option[] = value.map((name) => ({ kind: "tag", name }));

  const filter = (all: Option[], typed: string): Option[] => {
    const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = all.filter((o) => !value.includes(o.name) && words.every((w) => o.name.toLowerCase().includes(w)));
    return typed.trim() !== "" && readTagInput(typed, existing).kind !== "existing" ? [...shown, { kind: "add", name: typed.trim().replace(/\s+/g, " ") }] : shown;
  };

  const change = async (picked: (Option | string)[]) => {
    setProblem(null);
    const keep: string[] = [];
    const made: string[] = [];
    for (const p of picked) {
      const typed = typeof p === "string" ? p : p.name;
      // A tag the content already has stays as it is, even if the tag list no longer has it or hasn't loaded.
      if (value.includes(typed)) {
        keep.push(typed);
        continue;
      }
      const read = readTagInput(typed, existing);
      if (read.kind === "existing") keep.push(read.name);
      else if (read.kind === "invalid") setProblem(read.message);
      else if (!made.some((m) => m.toLowerCase() === read.name.toLowerCase())) made.push(read.name);
    }
    onChange(uniqueTags(keep));
    const created: string[] = [];
    if (made.length > 0) {
      making.current += 1;
      onPending?.(true);
    }
    try {
      for (const name of made) {
        try {
          await create.mutateAsync({ tagName: name });
          created.push(name);
        } catch (error) {
          setProblem(serverReason(error, `Couldn't add the tag “${name}”. Try again.`));
        }
      }
      if (created.length > 0) onChange(uniqueTags([...latest.current, ...created]));
    } finally {
      if (made.length > 0) {
        making.current -= 1;
        if (making.current === 0) onPending?.(false);
      }
    }
  };

  const confirmDelete = async () => {
    if (!asking) return;
    setDeleteProblem(null);
    try {
      await remove.mutateAsync({ tagName: asking });
      onChange(value.filter((t) => t !== asking));
      setAsking(null);
    } catch (error) {
      setDeleteProblem(serverReason(error, "Couldn't delete the tag. Try again."));
    }
  };

  return (
    <Box>
      <Autocomplete
        multiple
        freeSolo
        size="small"
        options={options}
        value={chosen}
        inputValue={text}
        onInputChange={(_, t, reason) => setText(reason === "reset" ? "" : t)}
        filterOptions={(all) => filter(all, text)}
        getOptionLabel={(o) => (typeof o === "string" ? o : o.kind === "add" ? `Add "${o.name}"` : o.name)}
        isOptionEqualToValue={(a, b) => a.name === b.name}
        onChange={(_, picked) => void change(picked)}
        renderOption={(props, o) => {
          const { key, ...rest } = props as typeof props & { key: string };
          return (
            <li key={key} {...rest} style={{ display: "flex", alignItems: "center" }}>
              <span style={{ flex: 1 }}>{o.kind === "add" ? `Add "${o.name}"` : o.name}</span>
              {o.kind === "tag" && (
                <Tooltip title="Delete this tag from the list">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Delete the tag ${o.name}`}
                    // Not a choice of the tag: the click must not reach the list item.
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteProblem(null);
                      setAsking(o.name);
                    }}
                  >
                    <Trash2Icon size={16} />
                  </IconButton>
                </Tooltip>
              )}
            </li>
          );
        }}
        renderInput={(params) => <TextField {...params} label="Tags" placeholder={value.length === 0 ? "Choose, or type a new one" : ""} />}
      />
      {problem && <Alert severity="error" sx={{ mt: 1 }}>{problem}</Alert>}
      {asking && <ConfirmDelete title="Delete this tag?" text={`“${asking}” will be taken out of the list of tags, for everyone. Contents that already have it keep it.`} busy={remove.isPending} problem={deleteProblem} onConfirm={() => void confirmDelete()} onCancel={() => setAsking(null)} />}
    </Box>
  );
}
