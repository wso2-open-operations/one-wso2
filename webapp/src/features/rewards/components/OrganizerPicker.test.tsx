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
import { useState } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const http = vi.hoisted(() => ({ authedGet: vi.fn() }));

vi.mock("@asgardeo/react", () => ({ useAsgardeo: () => ({ isSignedIn: true }) }));
vi.mock("@hooks/useAccessToken", () => ({ useAccessToken: () => async () => "token" }));
vi.mock("@hooks/useAsgardeoSub", () => ({
  useAsgardeoSub: () => ({ state: { status: "ready", sub: "sam" }, retry: () => {} }),
  foldIdentityError: (query: unknown) => query,
}));
vi.mock("@config/previewFeatures", () => ({ isPreviewEnabled: () => true }));
vi.mock("@config/apiConfig", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@config/apiConfig")>()),
  isRewardsBackendConfigured: () => true,
}));
vi.mock("@api/http", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@api/http")>()),
  authedGet: http.authedGet,
}));

import { HttpError } from "@api/http";
import { rewardsServiceUrls } from "@config/apiConfig";
import type { RewardsEmployee } from "../api/rewardsTypes";
import { employee } from "../testing/fixtures";
import OrganizerPicker from "./OrganizerPicker";

const KAMAL = employee();
const KAMALA = employee({ email: "kamala.fonseka@wso2.com", firstName: "Kamala", lastName: "Fonseka" });

function Harness({ initial = null, error }: { initial?: RewardsEmployee | null; error?: string }) {
  const [value, setValue] = useState<RewardsEmployee | null>(initial);
  return (
    <>
      <OrganizerPicker value={value} onChange={setValue} error={error} />
      <output data-testid="picked">{value?.email ?? "nobody"}</output>
    </>
  );
}

function renderPicker(props: Parameters<typeof Harness>[0] = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <Harness {...props} />
    </QueryClientProvider>,
  );
}

const box = () => screen.getByRole("combobox", { name: /Organizer/ });

beforeEach(() => {
  http.authedGet.mockReset().mockResolvedValue([KAMAL, KAMALA]);
});

describe("OrganizerPicker", () => {
  it("is an optional 'Organizer' search, with the hint about leaving it blank", () => {
    renderPicker();
    expect(box()).toHaveAttribute("placeholder", "Search WSO2 people by name");
    expect(box()).not.toBeRequired();
    expect(
      screen.getByText(
        "Optional. They approve your claim. Not a WSO2 person? Leave it blank and People Operations will review it.",
      ),
    ).toBeInTheDocument();
  });

  it("asks for three letters before it searches, and asks the backend nothing until then", async () => {
    renderPicker();
    await userEvent.type(box(), "ka");
    expect(await screen.findByText("Type at least 3 letters to search.")).toBeInTheDocument();
    expect(http.authedGet).not.toHaveBeenCalled();
  });

  it("lists the people found as 'First Last' with the email as secondary text, and picks one", async () => {
    renderPicker();
    await userEvent.type(box(), "kam");
    const option = await screen.findByRole("option", { name: /Kamal Silva/ });
    expect(option).toHaveTextContent("kamal.silva@wso2.com");
    expect(screen.getByRole("option", { name: /Kamala Fonseka/ })).toBeInTheDocument();
    expect(http.authedGet).toHaveBeenCalledWith(`${rewardsServiceUrls.employees}?q=kam`, "token");

    await userEvent.click(option);
    expect(screen.getByTestId("picked")).toHaveTextContent("kamal.silva@wso2.com");
    expect(box()).toHaveValue("Kamal Silva");
  });

  it("tells two people of the same name apart by email, and picks the one chosen", async () => {
    const first = employee({ email: "kasun.perera@wso2.com", firstName: "Kasun", lastName: "Perera" });
    const second = employee({ email: "kasun.perera2@wso2.com", firstName: "Kasun", lastName: "Perera" });
    http.authedGet.mockReset().mockResolvedValue([first, second]);
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    renderPicker();
    await userEvent.type(box(), "kas");
    const options = await screen.findAllByRole("option", { name: /Kasun Perera/ });
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveTextContent("kasun.perera@wso2.com");
    expect(options[1]).toHaveTextContent("kasun.perera2@wso2.com");

    await userEvent.click(options[1]);
    expect(screen.getByTestId("picked")).toHaveTextContent("kasun.perera2@wso2.com");
    // React warns when two rows share a key, which is how a wrong row could be shown or chosen.
    expect(errors.mock.calls.filter(([message]) => /same key/i.test(String(message)))).toEqual([]);
    errors.mockRestore();
  });

  it("does not search again for the name it has just filled in", async () => {
    renderPicker();
    await userEvent.type(box(), "kam");
    await userEvent.click(await screen.findByRole("option", { name: /Kamal Silva/ }));
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 450)));
    expect(http.authedGet).toHaveBeenCalledTimes(1);
  });

  it("shows a person already chosen, and clears to nobody", async () => {
    renderPicker({ initial: KAMAL });
    expect(box()).toHaveValue("Kamal Silva");
    await userEvent.click(screen.getByTitle("Clear"));
    expect(screen.getByTestId("picked")).toHaveTextContent("nobody");
    expect(box()).toHaveValue("");
  });

  it("says it could not find the person, in the words of the organizer_not_found copy", async () => {
    http.authedGet.mockReset().mockResolvedValue([]);
    renderPicker();
    await userEvent.type(box(), "zzz");
    expect(
      await screen.findByText("We couldn't find that person. Leave it blank and People Operations will review it."),
    ).toBeInTheDocument();
  });

  it("says the search failed, with the server's words, not the raw body", async () => {
    const body = JSON.stringify({ message: "People service is down." });
    http.authedGet.mockReset().mockRejectedValue(new HttpError(rewardsServiceUrls.employees, 503, body));
    renderPicker();
    await userEvent.type(box(), "kam");
    expect(await screen.findByText("People service is down.")).toBeInTheDocument();
  });

  it("shows the form's message for the organizer", () => {
    renderPicker({ error: "You can't be the organizer of your own claim. Leave it blank if you organized it." });
    expect(box()).toBeInvalid();
    expect(screen.getByRole("alert")).toHaveTextContent("You can't be the organizer of your own claim.");
  });

  it("keeps the first list on show while the next one loads", async () => {
    let finish!: (people: RewardsEmployee[]) => void;
    renderPicker();
    await userEvent.type(box(), "kam");
    await screen.findByRole("option", { name: /Kamal Silva/ });
    http.authedGet.mockReset().mockReturnValue(new Promise<RewardsEmployee[]>((resolve) => (finish = resolve)));
    await userEvent.type(box(), "a");
    await waitFor(() => expect(http.authedGet).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("option", { name: /Kamal Silva/ })).toBeInTheDocument();
    finish([KAMALA]);
    await waitFor(() => expect(screen.queryByRole("option", { name: /Kamal Silva/ })).not.toBeInTheDocument());
    expect(screen.getByRole("option", { name: /Kamala Fonseka/ })).toBeInTheDocument();
  });
});
