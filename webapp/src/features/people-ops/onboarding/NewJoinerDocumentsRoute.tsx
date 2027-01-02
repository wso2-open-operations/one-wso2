// Copyright (c) 2027 WSO2 LLC. (https://www.wso2.com).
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

import type { JSX } from "react";
import { useLocation, useNavigate, useOutletContext, useParams } from "react-router";
import { HttpError } from "@api/http";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import type { NewJoiner } from "../api/peopleOpsTypes";
import { useNewJoiner } from "../api/useNewJoiners";
import NewJoinerDocumentsDialog from "./NewJoinerDocumentsDialog";
import { NEW_JOINERS_PATH, applicationIdFrom, openedFromList } from "./newJoiners";

/** What the New Joiners page hands its documents route: the rows it loaded, or `undefined` while they load. */
export type NewJoinersOutletContext = { listed: readonly NewJoiner[] | undefined };

/**
 * The `:candidateVacancyId/documents` route under New Joiners: one joiner's documents, opened by their address (a
 * row's button, or the link in the email that tells the recruiter they are ready) and closed back to the list.
 *
 * The page's dates and search don't limit it: a joiner the loaded rows haven't got is asked for on their own, once
 * the rows are in. Who may see them does: the People App answers 403 to anyone but an admin or the joiner's
 * recruiter, and 404 for an application that isn't a new joiner, and the notice above the list says so.
 *
 * Closing leaves Back going out of New Joiners, not to the documents again. Documents opened from a row were pushed
 * on top of the list's entry, so closing steps back onto it; documents opened by their address have no list entry
 * under them, so closing replaces theirs with the list. The page stays mounted either way, so its dates and search
 * are as they were.
 *
 * Keyed by the application, so going from one joiner to another (Back, Forward) starts a dialog with nothing left
 * over from the last.
 */
export default function NewJoinerDocumentsRoute(): JSX.Element {
  const { candidateVacancyId = "" } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { listed } = useOutletContext<NewJoinersOutletContext>();
  const id = applicationIdFrom(candidateVacancyId);
  const inList = id === null ? undefined : listed?.find((joiner) => joiner.candidateVacancyId === id);
  const one = useNewJoiner(id !== null && listed !== undefined && !inList ? id : null);
  const joiner = inList ?? one.data ?? null;

  const close = () => {
    if (openedFromList(state)) {
      void navigate(-1);
      return;
    }
    void navigate(NEW_JOINERS_PATH, { replace: true });
  };

  // A refusal or "not a new joiner" won't change on a retry; anything else may.
  const retryable = !(one.error instanceof HttpError && one.error.status < 500);
  return (
    <>
      {id === null ? (
        <ErrorNotice severity="info" sx={{ mb: 1.5 }}>
          That link doesn't name a new joiner.
        </ErrorNotice>
      ) : (
        one.isError && (
          <ErrorNotice
            error={one.error}
            severity={retryable ? "error" : "info"}
            onRetry={retryable ? () => void one.refetch() : undefined}
            sx={{ mb: 1.5 }}
          >
            Couldn't open that new joiner's documents.
          </ErrorNotice>
        )
      )}
      <NewJoinerDocumentsDialog key={id ?? candidateVacancyId} joiner={joiner} onClose={close} />
    </>
  );
}
