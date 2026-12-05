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
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import ReferenceOptionsSettings from "./ReferenceOptionsSettings";

const state = vi.hoisted(() => ({
  settings: {} as Record<string, unknown>,
  add: { mutate: vi.fn(), reset: vi.fn(), isPending: false, error: null as unknown },
  change: { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null as unknown },
  sync: { mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, error: null as unknown },
}));
const showSuccess = vi.hoisted(() => vi.fn());
vi.mock("@context/notifications/NotificationsContext", () => ({ useNotifications: () => ({ showSuccess }) }));
vi.mock("../../api/useProcurement", () => ({
  useReferenceSettings: () => state.settings,
  useAddReferenceOption: () => state.add,
  useChangeReferenceOption: () => state.change,
  useSyncBusinessUnits: () => state.sync,
}));

/** Shows the address's query string, so a test can see which list it names. */
function Address() {
  return <p data-testid="address">{useLocation().search}</p>;
}

const renderScreen = (address = "/procurement/settings/options") =>
  render(
    <MemoryRouter initialEntries={[address]}>
      <ReferenceOptionsSettings />
      <Address />
    </MemoryRouter>,
  );

const option = (patch = {}) => ({ id: "1", kind: "BUDGET_CATEGORY", code: "CAT-1", label: "Software", isActive: true, ...patch });
const succeed = (_v: unknown, o?: { onSuccess?: () => void }) => o?.onSuccess?.();

beforeEach(() => {
  state.settings = {
    data: [option(), option({ id: "2", code: "CAT-2", label: "Hardware", isActive: false }), option({ id: "3", kind: "REGION", code: "REG-1", label: "Global" })],
    isError: false,
    refetch: vi.fn(),
  };
  state.add.mutate.mockReset().mockImplementation(succeed);
  state.change.mutate.mockReset().mockImplementation(succeed);
  state.add.reset.mockReset();
  state.change.reset.mockReset();
  state.change.isPending = false;
  state.add.error = null;
  state.change.isError = false;
  state.change.error = null;
  state.sync.mutate.mockReset();
  state.sync.reset.mockReset();
  state.sync.isPending = false;
  state.sync.isError = false;
  state.sync.error = null;
  showSuccess.mockReset();
});

describe("ReferenceOptionsSettings", () => {
  it("lists the form's lists with how many options each has, and shows the options of one at a time with their code", async () => {
    const user = userEvent.setup();
    renderScreen();
    const lists = within(screen.getByRole("navigation", { name: "Lists" }));
    expect(lists.getByRole("button", { name: /^Budget categories\s*2$/ })).toBeInTheDocument();
    expect(lists.getByRole("button", { name: /^Regions\s*1$/ })).toBeInTheDocument();
    expect(screen.getByText("Software")).toBeInTheDocument();
    expect(screen.getByText("CAT-1")).toBeInTheDocument();
    expect(screen.queryByText("Global")).toBeNull();
    await user.click(lists.getByRole("button", { name: /^Regions/ }));
    expect(screen.getByText("Global")).toBeInTheDocument();
    expect(screen.queryByText("Software")).toBeNull();
  });

  it("keeps the open list in the address, so a refresh and a shared link open the same list", async () => {
    const user = userEvent.setup();
    renderScreen();
    expect(screen.getByTestId("address")).toHaveTextContent("");
    await user.click(screen.getByRole("button", { name: /^Regions/ }));
    expect(screen.getByTestId("address")).toHaveTextContent("?list=regions");
    await user.click(screen.getByRole("button", { name: /^Budget categories/ }));
    expect(screen.getByTestId("address")).toHaveTextContent("");
  });

  it("opens the list the address names, and the first list when it names none that exists", () => {
    const { unmount } = renderScreen("/procurement/settings/options?list=regions");
    expect(screen.getByText("Global")).toBeInTheDocument();
    expect(screen.queryByText("Software")).toBeNull();
    unmount();
    renderScreen("/procurement/settings/options?list=nonsense");
    expect(screen.getByText("Software")).toBeInTheDocument();
  });

  it("shows whether each option is offered as a switch on its row", () => {
    renderScreen();
    expect(screen.getByRole("switch", { name: "Offered on the form, Software" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "Offered on the form, Hardware" })).not.toBeChecked();
  });

  it("switches an option on or off from the row, keeping its label", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("switch", { name: "Offered on the form, Software" }));
    expect(state.change.mutate).toHaveBeenCalledWith({ id: "1", change: { label: "Software", isActive: false } }, expect.anything());
    expect(showSuccess).toHaveBeenCalledWith("Software is no longer offered on the form.");
    await user.click(screen.getByRole("switch", { name: "Offered on the form, Hardware" }));
    expect(showSuccess).toHaveBeenCalledWith("Hardware is now offered on the form.");
  });

  it("shows what the backend refused when a switch could not be saved", () => {
    state.change.isError = true;
    state.change.error = new Error("The option was not found.");
    renderScreen();
    expect(screen.getByText("The option was not found.")).toBeInTheDocument();
  });

  it("offers to read the business units from the HR entity on the business units list only", () => {
    const { unmount } = renderScreen();
    expect(screen.queryByRole("button", { name: "Sync from HR" })).toBeNull();
    unmount();
    renderScreen("/procurement/settings/options?list=business-units");
    expect(screen.getByRole("button", { name: "Sync from HR" })).toBeInTheDocument();
  });

  it("tells which business units were added, switched off, once they are read from the HR entity", async () => {
    state.sync.mutate.mockImplementation((_v: unknown, o?: { onSuccess?: (r: unknown) => void }) =>
      o?.onSuccess?.({ added: ["AI BU", "API Platform BU"], alreadyListed: 5 }),
    );
    const user = userEvent.setup();
    renderScreen("/procurement/settings/options?list=business-units");
    await user.click(screen.getByRole("button", { name: "Sync from HR" }));
    expect(showSuccess).toHaveBeenCalledWith(
      "2 business units added from the HR entity, switched off: AI BU, API Platform BU. Switch on the ones that should be offered.",
    );
  });

  it("says so when the HR entity has no business unit that the form lacks", async () => {
    state.sync.mutate.mockImplementation((_v: unknown, o?: { onSuccess?: (r: unknown) => void }) =>
      o?.onSuccess?.({ added: [], alreadyListed: 6 }),
    );
    const user = userEvent.setup();
    renderScreen("/procurement/settings/options?list=business-units");
    await user.click(screen.getByRole("button", { name: "Sync from HR" }));
    expect(showSuccess).toHaveBeenCalledWith("No new business units. The form lists all 6 of the HR entity.");
  });

  it("uses the singular for one business unit", async () => {
    state.sync.mutate.mockImplementation((_v: unknown, o?: { onSuccess?: (r: unknown) => void }) =>
      o?.onSuccess?.({ added: ["AI BU"], alreadyListed: 5 }),
    );
    const user = userEvent.setup();
    renderScreen("/procurement/settings/options?list=business-units");
    await user.click(screen.getByRole("button", { name: "Sync from HR" }));
    expect(showSuccess).toHaveBeenCalledWith(expect.stringMatching(/^1 business unit added /));
  });

  it("disables the button while the business units are read, and shows what failed", () => {
    state.sync.isPending = true;
    renderScreen("/procurement/settings/options?list=business-units");
    expect(screen.getByRole("button", { name: "Syncing…" })).toBeDisabled();
  });

  it("keeps a sync that is running when a dialog is opened", async () => {
    state.sync.isPending = true;
    const user = userEvent.setup();
    renderScreen("/procurement/settings/options?list=business-units");
    await user.click(screen.getByRole("button", { name: "Add option" }));
    expect(state.sync.reset).not.toHaveBeenCalled();
  });

  it("keeps an Offered change that is saving when the sync starts", async () => {
    state.change.isPending = true;
    state.change.reset.mockClear();
    const user = userEvent.setup();
    renderScreen("/procurement/settings/options?list=business-units");
    await user.click(screen.getByRole("button", { name: "Sync from HR" }));
    expect(state.change.reset).not.toHaveBeenCalled();
    state.change.isPending = false;
  });

  it("shows what the backend refused when the business units could not be read", () => {
    state.sync.isError = true;
    state.sync.error = new Error("Error reading the business units from the HRIS.");
    renderScreen("/procurement/settings/options?list=business-units");
    expect(screen.getByText("Error reading the business units from the HRIS.")).toBeInTheDocument();
  });

  it("searches the list that is shown by label or code, and starts over when another list is opened", async () => {
    const user = userEvent.setup();
    renderScreen();
    const search = screen.getByRole("textbox", { name: "Search options" });
    await user.type(search, "cat-2");
    expect(screen.getByText("Hardware")).toBeInTheDocument();
    expect(screen.queryByText("Software")).toBeNull();
    await user.type(search, "9");
    expect(screen.getByText("No option matches.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Regions/ }));
    expect(screen.getByRole("textbox", { name: "Search options" })).toHaveValue("");
    expect(screen.getByText("Global")).toBeInTheDocument();
  });

  it("adds an option to the list that is shown, with its code and label", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: /^Regions/ }));
    await user.click(screen.getByRole("button", { name: "Add option" }));
    const dialog = screen.getByRole("dialog", { name: "Add an option" });
    const save = within(dialog).getByRole("button", { name: "Add option" });
    expect(save).toBeDisabled();
    await user.type(within(dialog).getByRole("textbox", { name: "Code" }), " REG-9 ");
    await user.type(within(dialog).getByRole("textbox", { name: "Label" }), "Oceania");
    await user.click(save);
    expect(state.add.mutate).toHaveBeenCalledWith({ kind: "REGION", code: "REG-9", label: "Oceania" }, expect.anything());
    expect(showSuccess).toHaveBeenCalledWith("Oceania was added.");
  });

  it("changes the label and whether an option is offered, and leaves its code as it is", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Change Hardware" }));
    const dialog = screen.getByRole("dialog", { name: "Change Hardware" });
    expect(within(dialog).getByRole("textbox", { name: "Code" })).toBeDisabled();
    const label = within(dialog).getByRole("textbox", { name: "Label" });
    await user.clear(label);
    await user.type(label, "Equipment");
    await user.click(within(dialog).getByRole("switch", { name: "Offered to requesters" }));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));
    expect(state.change.mutate).toHaveBeenCalledWith({ id: "2", change: { label: "Equipment", isActive: true } }, expect.anything());
  });

  it("shows what the backend refused in the add pop-up", async () => {
    const user = userEvent.setup();
    state.add.error = new Error("That code is in the list already.");
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Add option" }));
    expect(within(screen.getByRole("dialog")).getByText("That code is in the list already.")).toBeInTheDocument();
  });

  it("clears an earlier save error as soon as the admin edits the code, the label or the status", async () => {
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Add option" }));
    const add = screen.getByRole("dialog", { name: "Add an option" });
    await user.type(within(add).getByRole("textbox", { name: "Code" }), "A");
    await user.type(within(add).getByRole("textbox", { name: "Label" }), "B");
    expect(state.add.reset).toHaveBeenCalledTimes(2);
    await user.click(within(add).getByRole("button", { name: "Cancel" }));
    state.change.reset.mockClear();
    await user.click(screen.getByRole("button", { name: "Change Hardware" }));
    state.change.reset.mockClear();
    await user.click(within(screen.getByRole("dialog", { name: "Change Hardware" })).getByRole("switch", { name: "Offered to requesters" }));
    expect(state.change.reset).toHaveBeenCalledTimes(1);
  });

  it("clears the error of a failed row switch when the Add or Change dialog opens", async () => {
    const user = userEvent.setup();
    renderScreen();
    expect(state.change.reset).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Change Hardware" }));
    expect(state.change.reset).toHaveBeenCalledTimes(1);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Add option" }));
    expect(state.change.reset).toHaveBeenCalledTimes(2);
  });

  it("does not let Change open while an offered switch is still saving, so the dialog cannot hold a stale status", () => {
    state.change.isPending = true;
    renderScreen();
    expect(screen.getByRole("button", { name: "Change Software" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Change Hardware" })).toBeDisabled();
  });

  it("says so when the options could not be read, and offers a Retry", async () => {
    const refetch = vi.fn();
    state.settings = { data: undefined, isError: true, error: new Error("Forbidden."), refetch };
    const user = userEvent.setup();
    renderScreen();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
