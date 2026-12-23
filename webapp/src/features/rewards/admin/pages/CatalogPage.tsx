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
import { Alert, Box, Button, FormControlLabel, Switch, Typography } from "@wso2/oxygen-ui";
import { PlusIcon } from "@wso2/oxygen-ui-icons-react";
import ErrorNotice from "@components/error-notice/ErrorNotice";
import { useDocumentTitle } from "@hooks/useDocumentTitle";
import { useUrlViewState } from "@hooks/useUrlViewState";
import type { RewardsCatalogKind } from "@features/rewards/api/rewardsTypes";
import { useRewardsUserInfo } from "@features/rewards/api/useRewardsUserInfo";
import ListLoading from "@features/rewards/components/ListLoading";
import { messageFor } from "@features/rewards/util/rewardsError";
import { rewardsAdminAccess } from "../api/rewardsAdminAccess";
import { useAdminCatalog } from "../api/useAdminCatalog";
import { useCatalogAction } from "../api/useCatalogMutations";
import ActivityFormDialog from "../components/ActivityFormDialog";
import CatalogConfirmDialog, { type CatalogConfirmAction } from "../components/CatalogConfirmDialog";
import CatalogGroupFormDialog from "../components/CatalogGroupFormDialog";
import type { CatalogMenuAction } from "../components/CatalogItemMenu";
import CatalogTabs from "../components/CatalogTabs";
import CatalogTree, { type CatalogTreeHandle } from "../components/CatalogTree";
import { catalogMessageFor } from "../util/catalogForm";
import {
  catalogViewCodec,
  parentIdOf,
  parentKindOf,
  visibleCatalog,
  type CatalogNode,
  type FormTarget,
} from "../util/catalogTree";

/**
 * Where focus goes when a dialog or a move is done with an item: its own menu button, or when its row is gone (a
 * retire with Show retired off, a delete) the menu button of the category or sub-category it sat in, or when there
 * is none, the page's heading. The browser's own restore would aim at a button that is no longer on the page. An id
 * is unique only within a kind, so a button is named by its kind and id: the item's own, and its parent's, whose
 * kind follows from the item's ({@link parentKindOf}).
 */
interface Refocus {
  readonly kind: RewardsCatalogKind;
  readonly id: string;
  readonly parentId?: string;
}

/** A retire, restore or delete waiting for the manager's answer. */
interface Asked {
  readonly action: CatalogConfirmAction;
  readonly node: CatalogNode;
  readonly from: Refocus;
}

/** The form of an add or an edit, and for an edit where focus returns to. */
interface Opened {
  readonly target: FormTarget;
  readonly from?: Refocus;
}

/** The form of an add or an edit. Each branch passes its kind as a literal, which the group dialog's props need. */
function FormDialog({ target, onClose }: { readonly target: FormTarget; readonly onClose: () => void }): JSX.Element {
  switch (target.kind) {
    case "CATEGORY":
      return <CatalogGroupFormDialog kind="CATEGORY" item={target.item} onClose={onClose} />;
    case "SUBCATEGORY":
      return target.item ? (
        <CatalogGroupFormDialog kind="SUBCATEGORY" item={target.item} onClose={onClose} />
      ) : (
        <CatalogGroupFormDialog kind="SUBCATEGORY" categoryId={target.categoryId} onClose={onClose} />
      );
    case "ACTIVITY":
      return <ActivityFormDialog subcategory={target.subcategory} activity={target.item} onClose={onClose} />;
  }
}

/**
 * `/people-ops/rewards/catalog`: the tree of categories, sub-categories and activities, for Catalog Managers. Each
 * row has a menu: edit, move up or down, retire, restore, delete, and the item's history. Retired rows are listed
 * only under "Show retired" (`?retired=1`). A move runs at once, the tree held (every menu and every add disabled,
 * `aria-busy`) until the tree has been read again, since the move changes the item's version and place; a refusal
 * shows in an alert above the tree. A retire, restore or delete asks first, in a dialog. Once a move or a dialog is
 * done with an item, focus is put on its menu button, or on its parent's or the heading when its row is gone.
 */
export default function CatalogPage(): JSX.Element {
  useDocumentTitle("Catalog · Rewards");
  const access = rewardsAdminAccess(useRewardsUserInfo().data);
  const catalog = useAdminCatalog();
  const { view, setView } = useUrlViewState(catalogViewCodec);
  const move = useCatalogAction();
  const [form, setForm] = useState<Opened | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [refocus, setRefocus] = useState<Refocus | null>(null);
  const tree = useRef<CatalogTreeHandle>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const data = catalog.data;
  const fromItem = (kind: CatalogNode["kind"], id: string): Refocus => ({
    kind,
    id,
    parentId: data ? parentIdOf(data.categories, kind, id) : undefined,
  });

  // Runs once the render that asked for it is on screen: the dialog gone, and the tree as it was read again.
  useEffect(() => {
    if (!refocus) return;
    if (tree.current?.focusMenu(refocus.kind, refocus.id)) return;
    const parentKind = parentKindOf(refocus.kind);
    if (parentKind && refocus.parentId !== undefined && tree.current?.focusMenu(parentKind, refocus.parentId)) return;
    heading.current?.focus();
  }, [refocus]);

  const openForm = (target: FormTarget) => {
    // A move still pending is not reset: that would drop its answer, and the focus it is to give back.
    if (move.isPending) return;
    move.reset();
    setForm({ target, from: target.item ? fromItem(target.kind, target.item.id) : undefined });
  };
  const closeForm = () => {
    if (form?.from) setRefocus(form.from);
    setForm(null);
  };
  const closeAsked = () => {
    if (asked) setRefocus(asked.from);
    setAsked(null);
  };
  const act = (action: CatalogMenuAction, node: CatalogNode) => {
    if (move.isPending) return;
    if (action === "up" || action === "down") {
      // Settled, whatever the answer: the menus were held, and the row may have moved.
      move.mutate(
        { kind: node.kind, id: node.id, action },
        { onSettled: () => setRefocus(fromItem(node.kind, node.id)) },
      );
      return;
    }
    move.reset();
    setAsked({ action, node, from: fromItem(node.kind, node.id) });
  };

  let body: JSX.Element;
  if (catalog.isPending) {
    body = <ListLoading label="Loading the catalog" rowHeight={96} />;
  } else if (!data) {
    body = (
      <ErrorNotice onRetry={() => void catalog.refetch()} retrying={catalog.isFetching}>
        Couldn&apos;t load the catalog. {messageFor(catalog.error)}
      </ErrorNotice>
    );
  } else {
    const rows = visibleCatalog(data.categories, view.showRetired);
    body = (
      <>
        {catalog.isError ? (
          <ErrorNotice onRetry={() => void catalog.refetch()} retrying={catalog.isFetching}>
            Couldn&apos;t refresh the catalog. {messageFor(catalog.error)}
          </ErrorNotice>
        ) : null}
        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
          <FormControlLabel
            control={
              <Switch
                checked={view.showRetired}
                onChange={(e) => setView({ showRetired: e.target.checked })}
                slotProps={{ input: { role: "switch" } }}
              />
            }
            label="Show retired"
          />
          <Button
            variant="contained"
            startIcon={<PlusIcon size={16} aria-hidden="true" />}
            disabled={move.isPending}
            onClick={() => openForm({ kind: "CATEGORY" })}
          >
            New category
          </Button>
        </Box>
        {move.isError ? (
          <Alert severity="error" onClose={() => move.reset()}>
            {catalogMessageFor(move.error)}
          </Alert>
        ) : null}
        {data.categories.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            There are no categories yet.
          </Typography>
        ) : rows.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
            Every category is retired. Turn on Show retired to see them.
          </Typography>
        ) : (
          <CatalogTree ref={tree} rows={rows} busy={move.isPending} onForm={openForm} onAction={act} />
        )}
      </>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
      <Box>
        <Typography variant="overline" color="text.secondary" component="p" sx={{ lineHeight: 1.5, m: 0 }}>
          Rewards
        </Typography>
        <Typography
          ref={heading}
          tabIndex={-1}
          component="h1"
          variant="h5"
          sx={{ mb: 0.5, mt: 0, "&:focus": { outline: "none" } }}
        >
          Catalog
        </Typography>
      </Box>
      <CatalogTabs current="activities" access={access} />
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: "64ch", m: 0 }}>
        Changes are live: employees see them within 5 minutes. Claims already sent keep the coins and names they were
        sent with.
      </Typography>
      {body}
      {form ? <FormDialog target={form.target} onClose={closeForm} /> : null}
      {asked ? <CatalogConfirmDialog action={asked.action} node={asked.node} onClose={closeAsked} /> : null}
    </Box>
  );
}
