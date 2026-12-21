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

import { useEffect, useRef, useState, type JSX } from "react";
import { Alert, Box, Button, CircularProgress, IconButton, TextField, Typography } from "@wso2/oxygen-ui";
import { PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import type { SwagStoreAdminProduct } from "../../api/swagStoreTypes";
import { checkOptions, isColourOption, type OptionDraft } from "../../util/productForm";
import { messageFor } from "../../util/swagStoreError";
import { useSetOptions } from "../api/useAdminMutations";
import SwatchField from "./SwatchField";

type ValueRow = OptionDraft["values"][number] & { readonly key: string };
/** A draft option with stable React keys, so removing a row keeps focus on the rows that stay. */
type OptionRow = Omit<OptionDraft, "values"> & { readonly key: string; values: ValueRow[] };

let lastKey = 0;
const newKey = (): string => `row-${++lastKey}`;
const valueRow = (value = "", swatchHex = ""): ValueRow => ({ key: newKey(), value, swatchHex });

/**
 * Whether an option's values get swatches: when it is named like a colour, or a value already has one. A hidden swatch
 * would still be saved, with no way to see or remove it.
 */
const hasSwatches = (option: OptionRow): boolean => isColourOption(option.name) || option.values.some((v) => v.swatchHex.trim());

interface OptionsEditorProps {
  readonly product: SwagStoreAdminProduct;
  /** The options were saved. The editor remounts when they changed, so the parent says so. */
  readonly onSaved: () => void;
  /** The options were edited after a save. */
  readonly onEdit: () => void;
}

/**
 * The product's options and their values, such as Size: S, M, L. Saving
 * replaces them all, and the backend makes a variant for each combination.
 */
export default function OptionsEditor({ product, onSaved, onEdit }: OptionsEditorProps): JSX.Element {
  const save = useSetOptions(product.id);
  const [options, setOptionRows] = useState<OptionRow[]>(() =>
    product.options.map((o) => ({ key: newKey(), name: o.name, values: o.values.map((v) => valueRow(v.value, v.swatchHex ?? "")) })),
  );
  const problem = checkOptions(options);
  const valueInputs = useRef(new Map<string, HTMLInputElement>());
  // The value row whose swatch field is about to go, so focus can move to its value instead of the page.
  const focusValue = useRef<string | null>(null);

  useEffect(() => {
    const key = focusValue.current;
    if (!key) return;
    focusValue.current = null;
    valueInputs.current.get(key)?.focus();
  }, [options]);

  const setOptions = (change: (all: OptionRow[]) => OptionRow[]) => {
    setOptionRows(change);
    onEdit();
  };
  const update = (i: number, next: OptionRow) => setOptions((all) => all.map((o, j) => (j === i ? next : o)));

  const submit = () => {
    if (problem) return;
    // mutateAsync, not mutate's onSuccess: new options remount this editor before that would run.
    void save.mutateAsync({
      options: options.map((o) => ({
        name: o.name.trim(),
        values: o.values.map((v) => ({ value: v.value.trim(), ...(v.swatchHex.trim() ? { swatchHex: v.swatchHex.trim() } : {}) })),
      })),
    }).then(onSaved, () => {
      // Shown from save.error below.
    });
  };

  return (
    <Box component="section" aria-labelledby="swag-store-options-title" sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
      <Typography id="swag-store-options-title" component="h2" variant="h6">
        Options
      </Typography>
      <Typography variant="body2" color="text.secondary">
        Saving makes a variant for each combination. A combination that stays keeps its SKU, price change and stock. One
        you drop is turned off, not deleted, and comes back as it was if you add it again. A product with no options has
        one variant. An option named like Colour gives each value a swatch, shown to shoppers beside it.
      </Typography>
      {options.map((option, i) => (
        <Box key={option.key} sx={{ border: 1, borderColor: "divider", borderRadius: 1.5, p: 1.5, display: "flex", flexDirection: "column", gap: 1 }}>
          <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
            <TextField
              label="Option name"
              size="small"
              value={option.name}
              onChange={(e) => update(i, { ...option, name: e.target.value })}
              slotProps={{ htmlInput: { maxLength: 40 } }}
            />
            <IconButton aria-label={`Remove the ${option.name || "unnamed"} option`} onClick={() => setOptions((all) => all.filter((_, j) => j !== i))}>
              <Trash2Icon size={16} />
            </IconButton>
          </Box>
          {option.values.map((v, k) => (
            <Box key={v.key} sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
              <TextField
                size="small"
                inputRef={(el: HTMLInputElement | null) => {
                  if (el) valueInputs.current.set(v.key, el);
                  else valueInputs.current.delete(v.key);
                }}
                value={v.value}
                onChange={(e) =>
                  update(i, { ...option, values: option.values.map((x, m) => (m === k ? { ...x, value: e.target.value } : x)) })
                }
                slotProps={{ htmlInput: { "aria-label": `${option.name || "Option"} value ${k + 1}`, maxLength: 40 } }}
              />
              {hasSwatches(option) && (
                <SwatchField
                  value={v.swatchHex}
                  valueName={v.value || `value ${k + 1}`}
                  onChange={(swatchHex) => {
                    const next = { ...option, values: option.values.map((x, m) => (m === k ? { ...x, swatchHex } : x)) };
                    // Removing the last swatch of an option not named like a colour removes the whole field.
                    if (!hasSwatches(next)) focusValue.current = v.key;
                    update(i, next);
                  }}
                />
              )}
              <IconButton
                aria-label={`Remove ${v.value || `value ${k + 1}`}`}
                onClick={() => update(i, { ...option, values: option.values.filter((_, m) => m !== k) })}
              >
                <Trash2Icon size={16} />
              </IconButton>
            </Box>
          ))}
          <Box>
            <Button
              size="small"
              startIcon={<PlusIcon size={14} />}
              aria-label={`Add a value to ${option.name || "this option"}`}
              onClick={() => update(i, { ...option, values: [...option.values, valueRow()] })}
            >
              Add value
            </Button>
          </Box>
        </Box>
      ))}
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        <Button size="small" startIcon={<PlusIcon size={14} />} onClick={() => setOptions((all) => [...all, { key: newKey(), name: "", values: [valueRow()] }])}>
          Add option
        </Button>
        <Button
          variant="contained"
          size="small"
          onClick={submit}
          disabled={Boolean(problem) || save.isPending}
          startIcon={save.isPending ? <CircularProgress size={14} color="inherit" /> : undefined}
        >
          {save.isPending ? "Saving…" : "Save options"}
        </Button>
      </Box>
      {problem && (
        <Typography variant="body2" color="warning.main">
          {problem}
        </Typography>
      )}
      {save.isError && <Alert severity="error">{messageFor(save.error)}</Alert>}
    </Box>
  );
}
