/**
 * Copyright (c) 2026, WSO2 LLC. (https://www.wso2.com).
 *
 * WSO2 LLC. licenses this file to you under the Apache License,
 * Version 2.0 (the "License"); you may not use this file except
 * in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied. See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */

import { HttpError } from "@api/http";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CcSupplierMapping } from "./ccTypes";

const mapping = { id: 4, matchValue: "TAILSPIN MKTP", supplierName: null, active: false } satisfies CcSupplierMapping;

const deleted: number[] = [];
const server = { fail: null as Error | null, pending: false, hang: false };

vi.mock("./useCcMutations", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");
  return {
    useCcDeleteSupplierMapping: () => {
      const [error, setError] = useState<Error | null>(null);
      return {
        mutate: (id: number, opts?: { onSuccess?: () => void; onSettled?: () => void }) => {
          deleted.push(id);
          if (server.hang) return;
          if (server.fail) setError(server.fail);
          else opts?.onSuccess?.();
          opts?.onSettled?.();
        },
        isPending: server.pending,
        isError: Boolean(error),
        error,
      };
    },
  };
});

const { NotificationsProvider } = await import("@context/notifications/NotificationsContext");
const { CcSupplierMappingDeleteDialog } = await import("./CcSupplierMappingDeleteDialog");

const onClose = vi.fn();
const onDeleted = vi.fn();
const open = () =>
  render(
    <NotificationsProvider>
      <CcSupplierMappingDeleteDialog mapping={mapping} onDeleted={onDeleted} onClose={onClose} />
    </NotificationsProvider>,
  );

beforeEach(() => {
  deleted.length = 0;
  server.fail = null;
  server.pending = false;
  server.hang = false;
  vi.clearAllMocks();
});

describe("CcSupplierMappingDeleteDialog", () => {
  it("sends one request for a second click before the first settles", () => {
    server.hang = true;
    open();
    const remove = screen.getByRole("button", { name: "Delete" });
    fireEvent.click(remove);
    fireEvent.click(remove);
    expect(deleted).toEqual([4]);
  });

  it("can try again once a failed delete settles", async () => {
    server.fail = new Error("Gateway timeout");
    open();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleted).toEqual([4, 4]);
  });

  it("names the mapping it deletes, and says transactions keep their names", () => {
    open();
    expect(screen.getByRole("dialog", { name: "Delete mapping?" })).toHaveTextContent(
      "The mapping for TAILSPIN MKTP will be removed. Transactions keep their supplier names.",
    );
  });

  it("deletes the mapping, says so and closes", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(deleted).toEqual([4]);
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
    expect(await screen.findByText("Mapping deleted")).toBeInTheDocument();
  });

  it("stays open on an error, with the server's reason inside", async () => {
    const body = JSON.stringify({ message: "A configured mapping can't be deleted. It can be disabled instead." });
    server.fail = new HttpError("https://cc.test/supplier-mappings/4", 409, body);
    open();
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));

    expect(screen.getByRole("alert")).toHaveTextContent("A configured mapping can't be deleted.");
    expect(onClose).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("can't be confirmed again or dismissed while the delete runs", () => {
    server.pending = true;
    open();

    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
