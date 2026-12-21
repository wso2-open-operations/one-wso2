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

import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import IsacIndustryMappingPage from "./IndustryMappingPage";
import type { IndustryMapping, NaicsCode } from "./adminTypes";

const MAPPING: IndustryMapping = {
  picklist_available: true,
  restricted: false,
  industries: [
    {
      name: "Manufacturing",
      active: true,
      prefixes: [{ prefix: "33", title: "Manufacturing", industry: "Manufacturing", updated_by: "seed", updated_at: "2026-12-14T10:00:00" }],
    },
    {
      name: "Automotive",
      active: true,
      prefixes: [{ prefix: "3361", title: "Motor Vehicle Manufacturing", industry: "Automotive", updated_by: "seed", updated_at: null }],
    },
    { name: "Retired Value", active: false, prefixes: [{ prefix: "11", title: "Agriculture", industry: "Retired Value", updated_by: null, updated_at: null }] },
  ],
};

const m = vi.hoisted(() => ({
  admin: true,
  mapping: null as unknown,
  results: [] as unknown[],
  mutate: vi.fn(),
}));

vi.mock("../components/IsacShell", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock("@hooks/useDebouncedValue", () => ({ useDebouncedValue: (v: string) => v }));
vi.mock("./useIsacAdmin", () => ({
  useIsIsacAdmin: () => m.admin,
  useIndustryMapping: () => ({ data: m.mapping, isPending: false, isError: false, isFetching: false, error: null, refetch: vi.fn() }),
  useNaicsSearch: () => ({ data: m.results, isSuccess: true, isPlaceholderData: false, isFetching: false, isError: false, error: null }),
  useSaveIndustryPrefix: () => ({ mutate: m.mutate, reset: vi.fn(), isPending: false, isError: false, error: null, variables: undefined }),
}));

const open = () => render(<MemoryRouter><IsacIndustryMappingPage /></MemoryRouter>);

beforeEach(() => {
  m.admin = true;
  m.mapping = MAPPING;
  m.results = [];
  m.mutate = vi.fn();
});

describe("ISAC Industry Mapping", () => {
  it("tells someone ISAC doesn't treat as an admin", () => {
    m.admin = false;
    open();
    expect(screen.getByText(/ISAC hasn't given you its admin role/)).toBeInTheDocument();
  });

  it("lists industries with their codes and selects one from the keyboard", async () => {
    open();
    expect(screen.getByText(/1 no longer active in Salesforce/)).toBeInTheDocument();
    const list = screen.getByRole("listbox", { name: "Industries" });
    const automotive = within(list).getByRole("option", { name: /Automotive/ });
    automotive.focus();
    await userEvent.keyboard("{Enter}");
    expect(automotive).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Motor Vehicle Manufacturing")).toBeInTheDocument();
  });

  it("says what a removed code falls back to before removing it", async () => {
    open();
    await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Automotive/ }));
    await userEvent.click(screen.getByRole("button", { name: "Remove 3361" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("will get Manufacturing (through 33) instead of Automotive");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(m.mutate).toHaveBeenCalledWith({ prefix: "3361", industry: null });
    expect(screen.queryByText(/Move undefined/)).not.toBeInTheDocument();
  });

  it("warns when a removed code leaves companies with no industry", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Remove 33" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Companies that get their industry through 33 will no longer get one; nothing is sent to Salesforce",
    );
  });

  const WITH_FALLBACKS: IndustryMapping = {
      ...MAPPING,
      industries: [
        { ...MAPPING.industries[0], prefixes: [...MAPPING.industries[0].prefixes, { ...MAPPING.industries[0].prefixes[0], prefix: "331" }] },
        MAPPING.industries[1],
        { name: "Agriculture", active: true, prefixes: [{ prefix: "1111", title: "Oilseed and Grain Farming", industry: "Agriculture", updated_by: null, updated_at: null }] },
        MAPPING.industries[2],
      ],
  };

  it("says when the fallback is the same industry", async () => {
    m.mapping = WITH_FALLBACKS;
    open();
    await userEvent.click(screen.getByRole("button", { name: "Remove 331" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("still get Manufacturing through 33");
  });

  it("says when the fallback is no longer active", async () => {
    m.mapping = WITH_FALLBACKS;
    open();
    await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Agriculture/ }));
    await userEvent.click(screen.getByRole("button", { name: "Remove 1111" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "will fall back to 11, which is mapped to Retired Value. That value is no longer active in Salesforce, so nothing is sent",
    );
  });

  it("reads who owns a code from the mapping, not from an older search row", async () => {
    m.results = [
      { code: "3361", title: "Motor Vehicle Manufacturing", mapped_industry: null, effective_industry: "Manufacturing", via_prefix: "33" },
    ] satisfies NaicsCode[];
    open();
    await userEvent.type(screen.getByPlaceholderText(/Search by code/), "3361");
    expect(screen.getByText("Now: Automotive")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Move here" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("3361 is mapped to Automotive");
    expect(m.mutate).not.toHaveBeenCalled();
  });

  it("adds an unmapped code and confirms moving a mapped one", async () => {
    m.results = [
      { code: "336111", title: "Automobile Manufacturing", mapped_industry: null, effective_industry: "Automotive", via_prefix: "3361" },
      { code: "3361", title: "Motor Vehicle Manufacturing", mapped_industry: "Automotive", effective_industry: "Automotive", via_prefix: "3361" },
    ] satisfies NaicsCode[];
    open();
    await userEvent.type(screen.getByPlaceholderText(/Search by code/), "3361");
    expect(screen.getByText("Now: Automotive (via 3361)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(m.mutate).toHaveBeenCalledWith({ prefix: "336111", industry: "Manufacturing" });

    await userEvent.click(screen.getByRole("button", { name: "Move here" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("3361 is mapped to Automotive");
    await userEvent.click(within(dialog).getByRole("button", { name: "Move" }));
    expect(m.mutate).toHaveBeenLastCalledWith({ prefix: "3361", industry: "Manufacturing" });
  });

  it("is read-only while Salesforce's values can't be read", () => {
    m.mapping = { ...MAPPING, picklist_available: false, industries: MAPPING.industries.map((i) => ({ ...i, active: null })) };
    open();
    expect(screen.getByText(/read-only for now/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove 33" })).toBeDisabled();
    expect(screen.getByPlaceholderText(/Search by code/)).toBeDisabled();
  });

  it("blocks adding to an industry that is no longer active", async () => {
    open();
    await userEvent.click(within(screen.getByRole("listbox")).getByRole("option", { name: /Retired Value/ }));
    expect(screen.getByText(/no longer active in Salesforce, so it is never sent/)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Search by code/)).toBeDisabled();
  });
});
