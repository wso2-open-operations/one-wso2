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

import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useApprovalReminders, useSaveApprovalReminders } from "./useApprovalReminders";
import { authedGet } from "@api/http";
import { cado2Send } from "@features/sales/cado2/api/cado2Http";

vi.mock("@features/sales/cado2/api/cado2Basis", () => ({
  useCado2Basis: () => ({
    getToken: async () => "tok",
    ready: true,
    key: (...parts: unknown[]) => ["cado2", "user-1", ...parts],
  }),
}));
vi.mock("@config/apiConfig", () => ({ cado2ServiceUrls: { adminApprovalReminders: "/admin/approval-reminders" } }));
let answerRead: (v: unknown) => void = () => {};
vi.mock("@api/http", () => ({ authedGet: vi.fn(() => new Promise((r) => (answerRead = r))) }));
vi.mock("@features/sales/cado2/api/cado2Http", () => ({ cado2Send: vi.fn() }));

const setting = (enabled: boolean, days: number) => ({
  enabled,
  days,
  emailsOn: true,
  configured: true,
  updatedByEmail: null,
  updatedAt: null,
});

describe("useSaveApprovalReminders (D208)", () => {
  it("keeps what was saved, even when a read that started before the save finishes after it", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => ({ read: useApprovalReminders(), save: useSaveApprovalReminders() }), { wrapper });
    await waitFor(() => expect(authedGet).toHaveBeenCalledTimes(1)); // a read is under way

    vi.mocked(cado2Send).mockResolvedValueOnce(setting(true, 5));
    await act(() => result.current.save.mutateAsync({ enabled: true, days: 5 }));
    expect(cado2Send).toHaveBeenCalledWith("PUT", "/admin/approval-reminders", "tok", { enabled: true, days: 5 });

    await act(async () => {
      answerRead(setting(false, 2)); // the old read's answer arrives late
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(result.current.read.data).toEqual(setting(true, 5));
  });
});
