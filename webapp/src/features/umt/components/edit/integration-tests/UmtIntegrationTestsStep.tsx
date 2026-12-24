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
// KIND, either express or implied. See the License for the
// specific language governing permissions and limitations
// under the License.

import { useEffect, useMemo, useState } from "react";
import { Button, Checkbox, Chip, Divider, FormControlLabel, Paper, Stack, TextField, Typography } from "@wso2/oxygen-ui";
import { describeError } from "@api/errors";
import { useNotifications } from "@context/notifications/NotificationsContext";
import type { UmtProductIntegrationTestRequest, UmtUpdateProduct, UmtUpdateSummary } from "../../../api/umtUpdates";
import { useUmtSaveIntegrationTests } from "../../../api/useUmtIntegrationTests";
import {
  isIntegrationTestsSaveDisabled,
  UMT_MAJOR_PRODUCT_CARD_SX,
  umtCompatibleInitialFirst,
  umtIsMajorProduct,
  umtProductTypeLabel,
  umtTestPrError,
  type UmtIntegrationTestDraftRow,
} from "../../../lib/umtIntegrationTests";

type ProductWithId = UmtUpdateProduct & { productId: string | number };

function seedTestPrDrafts(products: ProductWithId[]): Record<string, string> {
  return Object.fromEntries(products.map((p) => [String(p.productId), p.testPr ?? ""]));
}

function seedIgnoreDrafts(products: ProductWithId[]): Record<string, boolean> {
  return Object.fromEntries(
    products.map((p) => [String(p.productId), Boolean(p.ignoreTestReason?.trim()) && !p.testPr?.trim()]),
  );
}

// While the major product's test is ignored, a product with no reason of its
// own takes the major product's.
function seedReasonDrafts(products: ProductWithId[]): Record<string, string> {
  const ignoredMajor = products.find((p) => umtIsMajorProduct(p) && seedIgnoreDrafts([p])[String(p.productId)]);
  const majorReason = ignoredMajor?.ignoreTestReason ?? "";
  return Object.fromEntries(
    products.map((p) => [String(p.productId), p.ignoreTestReason?.trim() ? p.ignoreTestReason : majorReason]),
  );
}

function seedHelmChartTagDrafts(products: ProductWithId[]): Record<string, string> {
  return Object.fromEntries(products.map((p) => [String(p.productId), p.helmChartTag ?? ""]));
}

export default function UmtIntegrationTestsStep({
  id,
  update,
  onDirtyChange,
}: {
  id: string;
  update: UmtUpdateSummary;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const { showSuccess, showError } = useNotifications();
  const saveMutation = useUmtSaveIntegrationTests(id);
  const isContainerizedUpdate = update.isContainerizedUpdate ?? false;
  const products = useMemo(
    () => (update.products ?? []).filter((p): p is ProductWithId => p.productId != null),
    [update.products],
  );

  const [isDirty, setIsDirty] = useState(false);
  const [testPrDrafts, setTestPrDrafts] = useState<Record<string, string>>(() =>
    seedTestPrDrafts(products),
  );
  const [ignoreDrafts, setIgnoreDrafts] = useState<Record<string, boolean>>(() =>
    seedIgnoreDrafts(products),
  );
  const [reasonDrafts, setReasonDrafts] = useState<Record<string, string>>(() =>
    seedReasonDrafts(products),
  );
  const [helmChartTagDrafts, setHelmChartTagDrafts] = useState<Record<string, string>>(() =>
    seedHelmChartTagDrafts(products),
  );

  // Reseed on a confirmed save (isDirty cleared, then the next `products`
  // reference picks up the saved server state) or a different update — never
  // just because `products`' array reference changed. `["umt-update"]` is
  // invalidated by many unrelated mutations elsewhere on this page, each
  // handing back a structurally-new (even if content-identical) products
  // array; reseeding on that alone while the user has unsaved Test PR /
  // ignore-reason / Helm Chart Tag drafts would silently discard them.
  const [lastProducts, setLastProducts] = useState(products);
  const [lastId, setLastId] = useState(id);
  const identityChanged = id !== lastId;
  if (identityChanged || (!isDirty && products !== lastProducts)) {
    setLastId(id);
    setLastProducts(products);
    if (identityChanged) setIsDirty(false);
    setTestPrDrafts(seedTestPrDrafts(products));
    setIgnoreDrafts(seedIgnoreDrafts(products));
    setReasonDrafts(seedReasonDrafts(products));
    setHelmChartTagDrafts(seedHelmChartTagDrafts(products));
  }

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  const allKeys = products.map((p) => String(p.productId));
  const majorProduct = products.find(umtIsMajorProduct);
  const majorKey = majorProduct ? String(majorProduct.productId) : null;
  const isMajorIgnored = majorKey !== null && (ignoreDrafts[majorKey] ?? false);
  // While the major product's test is ignored, every product's test is.
  const isIgnored = (key: string) => isMajorIgnored || (ignoreDrafts[key] ?? false);
  const withKeys = <T,>(keys: string[], value: T) => Object.fromEntries(keys.map((k) => [k, value]));

  // Ignoring the major product's test ignores every product's test.
  // Un-ignoring it frees the others again, still ignored, as it leaves them.
  function setIgnored(key: string, checked: boolean) {
    const keys = key === majorKey && checked ? allKeys : [key];
    setIgnoreDrafts((prev) => ({ ...prev, ...withKeys(keys, checked) }));
    if (!checked) setReasonDrafts((prev) => ({ ...prev, [key]: "" }));
    setIsDirty(true);
  }

  // The major product's reason is copied to every product.
  function setReason(key: string, value: string) {
    const keys = key === majorKey ? allKeys : [key];
    setReasonDrafts((prev) => ({ ...prev, ...withKeys(keys, value) }));
    setIsDirty(true);
  }

  const draftRows: UmtIntegrationTestDraftRow[] = products.map((p) => {
    const key = String(p.productId);
    return {
      testPr: testPrDrafts[key] ?? "",
      isIgnored: isIgnored(key),
      ignoreReason: reasonDrafts[key] ?? "",
      helmChartTag: helmChartTagDrafts[key] ?? "",
    };
  });

  const isSaveDisabled = isIntegrationTestsSaveDisabled({ isDirty, isContainerizedUpdate, rows: draftRows });

  async function handleSave() {
    const payload: UmtProductIntegrationTestRequest[] = products.map((product) => {
      const key = String(product.productId);
      const ignored = isIgnored(key);
      return {
        productId: product.productId,
        description: product.description ?? "",
        instruction: product.instruction ?? "",
        testPr: isContainerizedUpdate ? "" : ignored ? "" : testPrDrafts[key] ?? "",
        ignoreTestReason: isContainerizedUpdate ? "" : ignored ? reasonDrafts[key] ?? "" : "",
        helmChartTag: isContainerizedUpdate ? helmChartTagDrafts[key] ?? "" : "",
      };
    });
    try {
      await saveMutation.mutateAsync(payload);
      showSuccess("Integration test details saved.");
      setIsDirty(false);
    } catch (error) {
      showError(`Failed to save integration test details. ${describeError(error)}`);
    }
  }

  return (
    <Stack spacing={3}>
      <Stack spacing={2}>
        {umtCompatibleInitialFirst(products).map((product) => {
          const key = String(product.productId);
          const ignored = isIgnored(key);
          const isMajor = key === majorKey;
          const typeLabel = umtProductTypeLabel(product.type);
          const testPrError = ignored ? undefined : umtTestPrError(testPrDrafts[key] ?? "");
          // An ignored test shows no Test PR. The typed one is kept and shows again when the test is not ignored.
          const testPrValue = ignored ? "" : testPrDrafts[key] ?? "";
          return (
            <Paper key={key} variant="outlined" sx={{ p: 2, ...(isMajor && UMT_MAJOR_PRODUCT_CARD_SX) }}>
              <Stack spacing={1.5}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  <Typography variant="h6">
                    {product.product?.name ?? "N/A"} - {product.product?.version ?? "N/A"}
                  </Typography>
                  {typeLabel && <Chip label={typeLabel} size="small" color={isMajor ? "warning" : "default"} />}
                </Stack>
                {isContainerizedUpdate ? (
                  <TextField
                    label="Helm Chart Tag"
                    value={helmChartTagDrafts[key] ?? ""}
                    onChange={(event) => {
                      setHelmChartTagDrafts((prev) => ({ ...prev, [key]: event.target.value }));
                      setIsDirty(true);
                    }}
                    fullWidth
                  />
                ) : (
                  <>
                    <TextField
                      label="Test PR"
                      value={testPrValue}
                      onChange={(event) => {
                        setTestPrDrafts((prev) => ({ ...prev, [key]: event.target.value }));
                        setIsDirty(true);
                      }}
                      disabled={ignored}
                      error={Boolean(testPrError)}
                      helperText={testPrError}
                      fullWidth
                      multiline
                    />
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={ignored}
                          disabled={isMajorIgnored && !isMajor}
                          onChange={(event) => setIgnored(key, event.target.checked)}
                        />
                      }
                      label="Ignore Test"
                    />
                    {ignored && (
                      <TextField
                        label="Ignore Test Reason"
                        value={reasonDrafts[key] ?? ""}
                        onChange={(event) => setReason(key, event.target.value)}
                        fullWidth
                        multiline
                      />
                    )}
                  </>
                )}
              </Stack>
            </Paper>
          );
        })}
      </Stack>

      <Divider />

      <Stack direction="row" sx={{ justifyContent: "flex-end" }}>
        <Button variant="contained" disabled={isSaveDisabled} loading={saveMutation.isPending} onClick={() => void handleSave()}>
          Save
        </Button>
      </Stack>
    </Stack>
  );
}
