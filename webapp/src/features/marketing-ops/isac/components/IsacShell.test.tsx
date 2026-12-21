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
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpError } from "@api/http";
import IsacShell from "./IsacShell";

// ISAC's own rungs, inside the Marketing Ops frame without its access check
// (stubbed here; it has its own tests). The pair that matters is "failed" vs. an
// answer: a gateway timeout must offer Retry, never read as a refusal.

const configured = vi.hoisted(() => ({ value: true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isIsacBackendConfigured: () => configured.value,
}));

vi.mock("../../components/MarketingOpsShell", () => ({
  default: ({ title, gated, children }: { title: string; gated?: boolean; children: ReactNode }) => (
    <div data-gated={String(gated ?? true)}>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

const me = vi.hoisted(() => ({
  value: {} as {
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    error: unknown;
    refetch: () => void;
  },
  enabledWith: [] as boolean[],
}));
vi.mock("../api/useIsac", () => ({
  useIsacMe: (enabled: boolean) => {
    me.enabledWith.push(enabled);
    return me.value;
  },
}));

const ANSWERED = { isPending: false, isError: false, isFetching: false, error: null, refetch: () => {} };

function renderShell() {
  return render(
    <IsacShell title="Leads">
      <div>the real page</div>
    </IsacShell>,
  );
}

beforeEach(() => {
  configured.value = true;
  me.value = ANSWERED;
  me.enabledWith = [];
});

describe("IsacShell", () => {
  it("renders the page once ISAC has answered", () => {
    renderShell();
    expect(screen.getByText("the real page")).toBeInTheDocument();
    expect(document.title).toBe("Leads · ISAC · One App");
  });

  it("is open to every employee: the Marketing Ops access check is skipped", () => {
    const { container } = renderShell();
    expect(container.querySelector("[data-gated]")).toHaveAttribute("data-gated", "false");
  });

  it("names the missing key and asks ISAC nothing when the backend isn't configured", () => {
    configured.value = false;
    renderShell();
    expect(screen.getByText("ONE_WSO2_ISAC_BACKEND_URL")).toBeInTheDocument();
    expect(screen.queryByText("the real page")).not.toBeInTheDocument();
    expect(me.enabledWith.every((enabled) => !enabled)).toBe(true);
  });

  it("waits, rather than answering early, while /users/me is in flight", () => {
    me.value = { ...ANSWERED, isPending: true };
    renderShell();
    expect(screen.getByText("Checking your ISAC access…")).toBeInTheDocument();
    expect(screen.queryByText("the real page")).not.toBeInTheDocument();
  });

  it("offers Retry with ISAC's own message when /users/me fails", async () => {
    const refetch = vi.fn();
    me.value = {
      ...ANSWERED,
      isError: true,
      error: new HttpError("/users/me", 503, JSON.stringify({ detail: "Database unavailable" })),
      refetch,
    };
    renderShell();
    expect(screen.getByText(/Couldn't reach ISAC\. Database unavailable/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });
});
