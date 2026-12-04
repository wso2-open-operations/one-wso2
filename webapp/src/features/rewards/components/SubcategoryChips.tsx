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

import { useId, type JSX } from "react";
import { alpha, Box, Chip, Typography } from "@wso2/oxygen-ui";
import type { RewardsCatalogCategory } from "../api/rewardsTypes";
import { coinRange, coinsLabel } from "../util/catalogView";

interface SubcategoryChipsProps {
  /** The category whose sub-categories are offered. */
  readonly category: RewardsCatalogCategory;
  /** The id of the selected sub-category, or empty for All. */
  readonly selectedId: string;
  readonly onSelect: (id: string) => void;
}

/** "All" and one chip per sub-category with its coin range ("8–10 coins"). The selected one is pressed. */
export default function SubcategoryChips({ category, selectedId, onSelect }: SubcategoryChipsProps): JSX.Element {
  const labelId = useId();
  const options = [
    { id: "", name: "All", range: "" },
    ...category.subcategories.map((s) => {
      const range = coinRange(s.activities);
      return { id: s.id, name: s.name, range: range ? coinsLabel(range) : "" };
    }),
  ];
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography id={labelId} component="div" variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
        Sub-category in {category.name}
      </Typography>
      <Box role="group" aria-labelledby={labelId} sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
        {options.map((o) => {
          const pressed = o.id === selectedId;
          return (
            <Chip
              key={o.id || "all"}
              variant="outlined"
              color={pressed ? "primary" : "default"}
              aria-pressed={pressed}
              onClick={() => onSelect(o.id)}
              label={
                <>
                  {o.name}
                  {o.range ? (
                    <>
                      {" "}
                      <Box
                        component="span"
                        sx={(theme) => ({
                          ml: 0.5,
                          px: 0.75,
                          py: 0.125,
                          borderRadius: 1,
                          border: 1,
                          borderColor: "divider",
                          bgcolor: alpha(theme.palette.primary.main, 0.1),
                          fontSize: "0.75rem",
                          fontWeight: 600,
                        })}
                      >
                        {o.range}
                      </Box>
                    </>
                  ) : null}
                </>
              }
              sx={(theme) => ({
                bgcolor: pressed ? alpha(theme.palette.primary.main, 0.1) : "transparent",
                // Primary on its own tint is too faint for text; the border carries the colour.
                color: "text.primary",
                fontWeight: pressed ? 600 : 400,
              })}
            />
          );
        })}
      </Box>
    </Box>
  );
}
