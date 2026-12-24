// Copyright (c) 2026 WSO2 LLC. (https://www.wso2.com).
//
// WSO2 LLC. licenses this file to you under the Apache License,
// Version 2.0 (the "License"); you may not use this file except
// in compliance with the License. You may obtain a copy at
// http://www.apache.org/licenses/LICENSE-2.0

import { describe, expect, it } from "vitest";
import type { UmtMeta } from "../api/umtTypes";
import type { UmtUpdateSummary } from "../api/umtUpdates";
import {
  isUmtBranchInProgress,
  umtBranchCreationPayload,
  umtComponentDirPathError,
  umtHotfixProductBranchRequest,
  umtMonoRepoFields,
} from "./umtBranches";

describe("isUmtBranchInProgress", () => {
  it("treats Completed, Failed and Not created as settled", () => {
    expect(isUmtBranchInProgress({ status: "Completed" })).toBe(false);
    expect(isUmtBranchInProgress({ status: "Failed" })).toBe(false);
    expect(isUmtBranchInProgress({ status: "Not created" })).toBe(false);
  });

  it("treats any other status as still in progress", () => {
    expect(isUmtBranchInProgress({ status: "Pending" })).toBe(true);
    expect(isUmtBranchInProgress({ status: "In progress" })).toBe(true);
    expect(isUmtBranchInProgress({ status: null })).toBe(true);
  });
});

const PRODUCTS: UmtMeta["products"] = {
  wso2am: [
    {
      id: 7,
      name: "wso2am",
      version: "4.2.0.0.full",
      latestVersion: "4.2.0.15.full",
      isLatest: true,
      leadMail: "",
      edMail: "",
      supportRepoUrl: "https://github.com/wso2-support/product-apim",
      publicRepoUrl: "https://github.com/wso2/product-apim",
    },
  ],
};

function hotfix(overrides: Partial<UmtUpdateSummary> = {}): UmtUpdateSummary {
  return {
    id: 501,
    isHotfix: true,
    jiraId: "SUPPORT-123",
    wso2CaseId: "CS0012345",
    products: [{ productId: 7, product: { name: "wso2am", version: "4.2.0.0.full" } }],
    ...overrides,
  };
}

describe("umtBranchCreationPayload", () => {
  const request = {
    publicRepoUrl: "https://github.com/wso2/product-apim",
    releaseTag: "4.2.0.0",
    channel: "full",
    productName: "wso2am",
    branchType: "ProductBranch" as const,
    productVersion: "4.2.0.0",
  };

  it("sends an update branch request with only the fields that endpoint takes", () => {
    expect(umtBranchCreationPayload(request, { id: 1, isHotfix: false })).toEqual({
      publicRepoUrl: request.publicRepoUrl,
      releaseTag: "4.2.0.0",
      channel: "full",
      productName: "wso2am",
      branchType: "ProductBranch",
    });
  });

  it("sends the directory of a mono repo's component branch, trimmed, with an update branch request", () => {
    expect(
      umtBranchCreationPayload(
        { ...request, branchType: "ComponentBranch", isMonoRepo: true, componentDirPath: " components/identity " },
        { id: 1, isHotfix: false },
      ),
    ).toEqual({
      publicRepoUrl: request.publicRepoUrl,
      releaseTag: "4.2.0.0",
      channel: "full",
      productName: "wso2am",
      branchType: "ComponentBranch",
      isMonoRepo: true,
      componentDirPath: "components/identity",
    });
  });

  it("sends the directory of a mono repo's component branch with a hotfix branch request", () => {
    expect(
      umtBranchCreationPayload(
        { ...request, branchType: "ComponentBranch", isMonoRepo: true, componentDirPath: "components/identity" },
        { id: 1, isHotfix: true, jiraId: "SUPPORT-1", wso2CaseId: "CS1" },
      ),
    ).toMatchObject({ isMonoRepo: true, componentDirPath: "components/identity", jiraId: "SUPPORT" });
  });

  it("adds the project keys of the hotfix's ids, and its product version, to a hotfix branch request", () => {
    expect(
      umtBranchCreationPayload(request, { id: 1, isHotfix: true, jiraId: "SUPPORT-1", wso2CaseId: "ABCSUB-123" }),
    ).toEqual({
      ...request,
      jiraId: "SUPPORT",
      wso2CaseId: "ABCSUB",
    });
  });

  it("takes the project key from a Jira id stored as a link", () => {
    expect(
      umtBranchCreationPayload(request, {
        id: 1,
        isHotfix: true,
        jiraId: "https://jira.example.com/browse/ABCSUB-123",
      }),
    ).toMatchObject({ jiraId: "ABCSUB" });
  });

  it.each([
    ["a trailing slash", "https://jira.example.com/browse/ABCSUB-123/"],
    ["a query", "https://jira.example.com/browse/ABCSUB-123?focusedCommentId=1"],
    ["a fragment after a slash", "https://jira.example.com/browse/ABCSUB-123/#comment"],
    ["blanks around a pasted id", "  ABCSUB-123 "],
  ])("takes the project key from a Jira id with %s", (_, jiraId) => {
    expect(umtBranchCreationPayload(request, { id: 1, isHotfix: true, jiraId, wso2CaseId: " ABCSUB-9 " })).toMatchObject({
      jiraId: "ABCSUB",
      wso2CaseId: "ABCSUB",
    });
  });

  it("sends empty strings for a hotfix's missing ids", () => {
    expect(umtBranchCreationPayload({ ...request, productVersion: undefined }, { id: 1, isHotfix: true })).toEqual({
      ...request,
      productVersion: "",
      jiraId: "",
      wso2CaseId: "",
    });
  });
});

describe("umtHotfixProductBranchRequest", () => {
  it("asks for the hotfix's product branch from the product's public repository", () => {
    expect(umtHotfixProductBranchRequest(hotfix(), PRODUCTS)).toEqual({
      publicRepoUrl: "https://github.com/wso2/product-apim",
      releaseTag: "4.2.0.0",
      channel: "full",
      productName: "wso2am",
      branchType: "ProductBranch",
      productVersion: "4.2.0.0",
      jiraId: "SUPPORT",
      wso2CaseId: "CS0012345",
    });
  });

  it("asks for nothing for an update that is not a hotfix", () => {
    expect(umtHotfixProductBranchRequest(hotfix({ isHotfix: false }), PRODUCTS)).toBeNull();
    expect(umtHotfixProductBranchRequest(hotfix({ isHotfix: undefined }), PRODUCTS)).toBeNull();
  });

  it("cannot be built for a hotfix with no product, or one the metadata has no public repository for", () => {
    expect(umtHotfixProductBranchRequest(hotfix({ products: [] }), PRODUCTS)).toBeNull();
    expect(umtHotfixProductBranchRequest(hotfix({ products: undefined }), PRODUCTS)).toBeNull();
    expect(umtHotfixProductBranchRequest(hotfix(), {})).toBeNull();
    expect(
      umtHotfixProductBranchRequest(hotfix({ products: [{ product: { name: "wso2am", version: "9.9.9.0.full" } }] }), PRODUCTS),
    ).toBeNull();
    expect(
      umtHotfixProductBranchRequest(hotfix(), { wso2am: [{ ...PRODUCTS.wso2am[0], publicRepoUrl: "" }] }),
    ).toBeNull();
  });
});

describe("umtComponentDirPathError", () => {
  it("asks for a directory when the repository is a mono repo", () => {
    expect(umtComponentDirPathError(true, "")).toBe("Component Directory Path is required");
    expect(umtComponentDirPathError(true, "   ")).toBe("Component Directory Path is required");
  });

  it("accepts a named directory", () => {
    expect(umtComponentDirPathError(true, "components/identity")).toBeUndefined();
  });

  it("needs no directory when the repository holds one component", () => {
    expect(umtComponentDirPathError(false, "")).toBeUndefined();
  });
});

describe("umtMonoRepoFields", () => {
  it("names the mono repo and its trimmed directory", () => {
    expect(umtMonoRepoFields(true, "  components/identity ")).toEqual({
      isMonoRepo: true,
      componentDirPath: "components/identity",
    });
  });

  it("adds nothing for a repository that holds one component, whatever directory was typed", () => {
    expect(umtMonoRepoFields(false, "components/identity")).toEqual({});
  });
});
