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

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CcSupplierConfirmDialog } from "./CcSupplierConfirmDialog";
import { CC_SUPPLIER_WARNING } from "./ccUiText";

const onConfirm = vi.fn();
const onClose = vi.fn();

const open = (pending = false) =>
  render(
    <CcSupplierConfirmDialog
      title="Save supplier names?"
      warning={CC_SUPPLIER_WARNING.save}
      confirmLabel="Save"
      pending={pending}
      onConfirm={onConfirm}
      onClose={onClose}
    />,
  );

beforeEach(() => vi.clearAllMocks());

describe("CcSupplierConfirmDialog", () => {
  it("shows the title and the warning", () => {
    open();
    expect(screen.getByRole("dialog", { name: "Save supplier names?" })).toHaveTextContent(CC_SUPPLIER_WARNING.save);
  });

  it("confirms with the confirm button", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on Cancel without confirming", async () => {
    open();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("can't be confirmed again or dismissed while its request runs", () => {
    open(true);
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  });
});
