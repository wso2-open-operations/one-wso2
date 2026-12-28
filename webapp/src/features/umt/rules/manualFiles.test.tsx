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

// Adding manual files on the PR Analysis step. Nothing is uploaded here: each new row comes with its pending upload, which Analyze
// sends later under the row's path (covered by the PR Analysis step's own
// tests).

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import JSZip from "jszip";
import type { UmtBundleInfoChange, UmtFileOperation } from "../api/umtUpdates";
import type { UmtPendingManualUpload } from "../lib/umtPrAnalysis";

vi.mock("@context/notifications/NotificationsContext", () => ({
  useNotifications: () => ({ showSuccess: vi.fn(), showError: vi.fn(), showWarning: vi.fn() }),
}));

const { default: UmtAddManualFilesSection } = await import(
  "../components/edit/pr-analysis/UmtAddManualFilesSection"
);

function renderSection(files: UmtFileOperation[] = [], bundlesInfoChanges: UmtBundleInfoChange[] = []) {
  const onFilesChange = vi.fn();
  const onBundlesInfoChanged = vi.fn();
  render(
    <UmtAddManualFilesSection
      disabled={false}
      files={files}
      onFilesChange={onFilesChange}
      bundlesInfoChanges={bundlesInfoChanges}
      onBundlesInfoChanged={onBundlesInfoChanged}
      onDirty={vi.fn()}
    />,
  );
  return { onFilesChange, onBundlesInfoChanged };
}

// Pastes rather than types: per-keystroke typing of these long paths is slow
// enough to hit the test timeout when the whole suite runs in parallel.
async function enter(label: string, text: string) {
  await userEvent.click(screen.getByLabelText(label));
  await userEvent.paste(text);
}

// The path is entered before the operation is chosen, so the field still has
// its directory label even when the operation then becomes Removed.
async function fillPathAndOperation(path: string, operation: "Added" | "Modified" | "Removed") {
  await userEvent.click(screen.getByRole("button", { name: "Add manual file" }));
  if (path) await enter("Path in Product Pack (Excluding File Name)", path);
  await userEvent.click(screen.getByRole("combobox", { name: "Operation" }));
  await userEvent.click(screen.getByRole("option", { name: operation }));
}

function pickFile(file: File) {
  fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, {
    target: { files: [file] },
  });
}

const pendingUploadsOf = (onFilesChange: ReturnType<typeof vi.fn>) =>
  (onFilesChange.mock.calls[0][1] ?? []) as UmtPendingManualUpload[];

describe("single manual file", () => {
  it("lists the picked file under its path and hands its upload over for Analyze", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("repository/components/dropins/foo.jar", "Added");
    const file = new File(["jar"], "foo.jar");
    pickFile(file);

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(onFilesChange).toHaveBeenCalled());
    expect(onFilesChange.mock.calls[0][0]).toEqual([
      expect.objectContaining({ file: "repository/components/dropins/foo.jar", operation: "Added" }),
    ]);
    expect(pendingUploadsOf(onFilesChange)).toEqual([
      expect.objectContaining({ file, row: expect.objectContaining({ file: "repository/components/dropins/foo.jar" }) }),
    ]);
  });

  it("offers only a picked file or a GitHub raw URL as the source", async () => {
    renderSection();
    await fillPathAndOperation("repository/conf", "Added");

    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getByRole("radio", { name: "Upload File" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "GitHub Raw URL" })).toBeInTheDocument();
  });
});

describe("a manual file from a GitHub raw URL", () => {
  async function addFromUrl(url: string) {
    const section = renderSection();
    await fillPathAndOperation("repository/conf", "Added");
    // Picked before the source is changed, so it must not be uploaded.
    pickFile(new File(["other"], "other.xml"));
    await userEvent.click(screen.getByRole("radio", { name: "GitHub Raw URL" }));
    await enter("GitHub Raw Source URL", url);
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    return section;
  }

  it("hands over the URL with no file, under the path the URL's file name completes", async () => {
    const url = "https://raw.githubusercontent.com/owner/repo/main/my%20conf.xml?token=ABC";
    const { onFilesChange } = await addFromUrl(url);

    await waitFor(() => expect(onFilesChange).toHaveBeenCalled());
    expect(pendingUploadsOf(onFilesChange)).toEqual([
      {
        file: null,
        sourceFilePath: url,
        relativePath: "repository/conf",
        row: { file: "repository/conf/my conf.xml", operation: "Added", sourceFilePath: url },
      },
    ]);
  });

  it("refuses a link to GitHub's file page", async () => {
    const { onFilesChange } = await addFromUrl("https://github.com/owner/repo/blob/main/x.xml");

    expect(await screen.findByText(/start with https:\/\/raw\.githubusercontent\.com\//)).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });
});

// For an added or modified file the path is the directory it goes into, and
// the file's own name is put on the end.
describe("the path of an added or modified file", () => {
  async function addFile(path: string, fileName: string, files: UmtFileOperation[] = []) {
    const section = renderSection(files);
    await fillPathAndOperation(path, "Modified");
    pickFile(new File(["content"], fileName));
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    return section;
  }

  async function addedPaths(onFilesChange: ReturnType<typeof vi.fn>) {
    await waitFor(() => expect(onFilesChange).toHaveBeenCalled());
    return (onFilesChange.mock.calls[0][0] as UmtFileOperation[]).map((row) => row.file);
  }

  it("is a directory that the file's name is added to", async () => {
    const { onFilesChange } = await addFile("repository/components/dropins", "foo.jar");

    expect(await addedPaths(onFilesChange)).toEqual(["repository/components/dropins/foo.jar"]);
    expect(pendingUploadsOf(onFilesChange)[0]).toMatchObject({ relativePath: "repository/components/dropins" });
  });

  it("ignores a trailing slash", async () => {
    const { onFilesChange } = await addFile("repository/components/dropins/", "foo.jar");

    expect(await addedPaths(onFilesChange)).toEqual(["repository/components/dropins/foo.jar"]);
  });

  it("puts the file at the pack root when empty", async () => {
    const { onFilesChange } = await addFile("", "docker-compose.yaml");

    expect(await addedPaths(onFilesChange)).toEqual(["docker-compose.yaml"]);
    expect(pendingUploadsOf(onFilesChange)[0]).toMatchObject({ relativePath: "" });
  });

  it("puts the file at the pack root when '/'", async () => {
    const { onFilesChange } = await addFile("/", "docker-compose.yaml");

    expect(await addedPaths(onFilesChange)).toEqual(["docker-compose.yaml"]);
  });

  it("does not repeat a file name that is already on the end", async () => {
    const { onFilesChange } = await addFile("repository/conf/deployment.toml", "deployment.toml");

    expect(await addedPaths(onFilesChange)).toEqual(["repository/conf/deployment.toml"]);
  });

  it("does not repeat the name of a root file typed as the path", async () => {
    const { onFilesChange } = await addFile("docker-compose.yaml", "docker-compose.yaml");

    expect(await addedPaths(onFilesChange)).toEqual(["docker-compose.yaml"]);
  });

  it("is refused when it starts with '/' and is not only '/'", async () => {
    const { onFilesChange } = await addFile("/repository/conf", "deployment.toml");

    expect(await screen.findAllByText(/must be relative to the product pack/)).not.toHaveLength(0);
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("is refused when the file at the root is already listed", async () => {
    const { onFilesChange } = await addFile("", "docker-compose.yaml", [
      { file: "docker-compose.yaml", operation: "Modified", sourceFilePath: "" },
    ]);

    expect(await screen.findByText(/has already been added/)).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("is refused when the file's name has an invisible character", async () => {
    const { onFilesChange } = await addFile("repository/conf", "deployment‮ltm.toml");

    expect(await screen.findByText(/contains control or invisible characters/)).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("is refused when the file's name makes it too long", async () => {
    const { onFilesChange } = await addFile("repository/conf", `${"a".repeat(190)}.toml`);

    expect(await screen.findByText(/longer than 200 characters/)).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("asks for the operation when none is chosen", async () => {
    const { onFilesChange } = renderSection();
    await userEvent.click(screen.getByRole("button", { name: "Add manual file" }));
    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("Operation is required.")).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });
});

// Removing a file takes no file: the path says which one goes, so the form
// asks for no source and nothing is uploaded.
describe("a removed manual file", () => {
  async function chooseOperation(operation: "Added" | "Modified" | "Removed") {
    await userEvent.click(screen.getByRole("combobox", { name: "Operation" }));
    await userEvent.click(screen.getByRole("option", { name: operation }));
  }

  it("is listed under its path with no file to upload", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("repository/components/dropins/old.jar", "Removed");

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(onFilesChange).toHaveBeenCalled());
    expect(onFilesChange.mock.calls[0][0]).toEqual([
      expect.objectContaining({ file: "repository/components/dropins/old.jar", operation: "Removed" }),
    ]);
    expect(pendingUploadsOf(onFilesChange)).toEqual([]);
  });

  it("needs a path, which names the file itself", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("", "Removed");

    expect(screen.getByLabelText("Path in Product Pack")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("Path is required.")).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("does not take '/' as a path", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("/", "Removed");

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findAllByText(/must be relative to the product pack/)).not.toHaveLength(0);
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("does not ask where its file comes from", async () => {
    renderSection();
    await fillPathAndOperation("repository/components/dropins/old.jar", "Removed");

    expect(screen.queryByRole("radio", { name: "Upload File" })).not.toBeInTheDocument();
    expect(screen.queryByText("Choose File")).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "GitHub Raw URL" })).not.toBeInTheDocument();
  });

  it("asks for the file again when the operation goes back to Added", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("repository/components/dropins/old.jar", "Removed");
    await chooseOperation("Added");

    expect(screen.getByRole("radio", { name: "Upload File" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("Choose a file to upload.")).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("leaves out a file picked before the operation became Removed", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("repository/components/dropins/old.jar", "Added");
    pickFile(new File(["jar"], "old.jar"));
    await chooseOperation("Removed");

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(onFilesChange).toHaveBeenCalled());
    expect(pendingUploadsOf(onFilesChange)).toEqual([]);
  });

  it("is refused when its path is already listed", async () => {
    const { onFilesChange } = renderSection([
      { file: "repository/components/dropins/old.jar", operation: "Removed", sourceFilePath: "" },
    ]);
    await fillPathAndOperation("repository/components/dropins/old.jar", "Removed");

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText(/has already been added/)).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("still needs bundle info for a plugin JAR", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("repository/components/plugins/foo_1.0.0.jar", "Removed");

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText(/bundles?\.info/)).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });
});

describe("zip of manual files", () => {
  // Analyze stores each upload under its row's path, so the rows must carry
  // the full path in the product pack.
  it("lists each zip entry under the target directory", async () => {
    const zip = new JSZip();
    zip.file("a.jar", "alpha");
    zip.file("lib/b.jar", "beta");
    const bytes = await zip.generateAsync({ type: "uint8array" });

    const { onFilesChange } = renderSection();
    await fillPathAndOperation("repository/components/dropins", "Added");
    pickFile(new File([bytes as BlobPart], "patch.zip"));

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(onFilesChange).toHaveBeenCalled());
    expect(pendingUploadsOf(onFilesChange).map((upload) => upload.row.file).sort()).toEqual([
      "repository/components/dropins/a.jar",
      "repository/components/dropins/lib/b.jar",
    ]);
  });

  it("is refused when the path becomes a plugins directory after the zip is picked", async () => {
    const { onFilesChange } = renderSection();
    await fillPathAndOperation("", "Added");
    pickFile(new File(["zip"], "patch.zip"));
    await enter("Path in Product Pack (Excluding File Name)", "repository/components/plugins");

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("Zip files are not supported for the /plugins directory.")).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("unpacks at the pack root when the path is empty", async () => {
    const zip = new JSZip();
    zip.file("docker-compose.yaml", "services: {}");
    zip.file("conf/app.toml", "a = 1");
    const bytes = await zip.generateAsync({ type: "uint8array" });

    const { onFilesChange } = renderSection();
    await fillPathAndOperation("", "Added");
    pickFile(new File([bytes as BlobPart], "patch.zip"));

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() => expect(onFilesChange).toHaveBeenCalled());
    expect(pendingUploadsOf(onFilesChange).map((upload) => upload.row.file).sort()).toEqual([
      "conf/app.toml",
      "docker-compose.yaml",
    ]);
  });

  // The directory and each entry name pass on their own, but the joined path
  // is over the 200-character limit.
  it("is refused whole when an entry's full path in the pack is too long", async () => {
    const zip = new JSZip();
    zip.file("short.jar", "alpha");
    zip.file("abcdefghijkl.jar", "beta");
    const bytes = await zip.generateAsync({ type: "uint8array" });
    const directory = "a".repeat(190);

    const { onFilesChange } = renderSection();
    await fillPathAndOperation(directory, "Added");
    pickFile(new File([bytes as BlobPart], "patch.zip"));

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(
      await screen.findByText(
        `The file's path in the pack, "${directory}/abcdefghijkl.jar", is not valid. The path is longer than 200 characters.`,
      ),
    ).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });

  it("is refused when its own folders put an entry under /plugins/", async () => {
    const zip = new JSZip();
    zip.file("plugins/foo.jar", "alpha");
    const bytes = await zip.generateAsync({ type: "uint8array" });

    const { onFilesChange } = renderSection();
    await fillPathAndOperation("repository/components", "Added");
    pickFile(new File([bytes as BlobPart], "patch.zip"));

    await userEvent.click(screen.getByRole("button", { name: "Add" }));

    expect(await screen.findByText("Zip files are not supported for the /plugins directory.")).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
  });
});

describe("bundle info for a plugin JAR", () => {
  // Opens the dialog for a plugin JAR, which needs a bundle-info entry, and
  // fills that entry in; a blank jarVersion leaves the version field empty.
  const bundlesInfoPath =
    "repository/components/default/configuration/org.eclipse.equinox.simpleconfigurator/bundles.info";

  async function addPluginJar(jarVersion: string, existing: UmtBundleInfoChange[] = []) {
    const section = renderSection([], existing);
    await fillPathAndOperation("repository/components/plugins/foo_1.0.0.jar", "Added");
    pickFile(new File(["jar"], "foo_1.0.0.jar"));
    await enter("Bundles Info Path", bundlesInfoPath);
    await enter("JAR Name", "foo");
    if (jarVersion) await enter("JAR Version", jarVersion);
    await enter("Relative JAR Path", "../plugins/foo_1.0.0.jar");
    await userEvent.click(screen.getByRole("button", { name: "Add" }));
    return section;
  }

  it("is asked for when the path is the plugins directory", async () => {
    renderSection();
    await fillPathAndOperation("repository/components/plugins", "Added");

    expect(screen.getByLabelText("Bundles Info Path")).toBeInTheDocument();
  });

  // A bundle-info entry needs a version.
  it("refuses an entry without a JAR version", async () => {
    const { onFilesChange, onBundlesInfoChanged } = await addPluginJar("");

    expect(await screen.findByText("The JAR version is required.")).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
    expect(onBundlesInfoChanged).not.toHaveBeenCalled();
  });

  it("stores the JAR version trimmed", async () => {
    const { onBundlesInfoChanged } = await addPluginJar(" 1.0.0 ");

    await waitFor(() => expect(onBundlesInfoChanged).toHaveBeenCalled());
    expect(onBundlesInfoChanged.mock.calls[0][0]).toEqual([expect.objectContaining({ jarVersion: "1.0.0" })]);
  });

  // A bundle-info change is either an "add" or a "remove", sent as it is.
  it("sends add or remove as the change type", async () => {
    const { onBundlesInfoChanged } = await addPluginJar("1.0.0");

    await waitFor(() => expect(onBundlesInfoChanged).toHaveBeenCalled());
    const [entry] = onBundlesInfoChanged.mock.calls[0][0] as { entryType: string }[];
    expect(["add", "remove"]).toContain(entry.entryType);
  });

  // One bundles.info file can hold entries for several JARs.
  it("accepts an entry whose bundles.info path is already listed", async () => {
    const existing: UmtBundleInfoChange = {
      bundlesInfoPath,
      jarName: "bar",
      jarVersion: "2.0.0",
      relativeJarPath: "../plugins/bar_2.0.0.jar",
      entryType: "add",
    };
    const { onBundlesInfoChanged } = await addPluginJar("1.0.0", [existing]);

    await waitFor(() => expect(onBundlesInfoChanged).toHaveBeenCalled());
    expect(onBundlesInfoChanged.mock.calls[0][0]).toEqual([
      existing,
      expect.objectContaining({ bundlesInfoPath, jarName: "foo" }),
    ]);
  });

  it("refuses a second entry for the same JAR in the same bundles.info", async () => {
    const { onFilesChange, onBundlesInfoChanged } = await addPluginJar("1.0.0", [
      {
        bundlesInfoPath,
        jarName: "foo",
        jarVersion: "1.0.0",
        relativeJarPath: "../plugins/foo_1.0.0.jar",
        entryType: "remove",
      },
    ]);

    expect(await screen.findByText("This Bundle Info has already been added.")).toBeInTheDocument();
    expect(onFilesChange).not.toHaveBeenCalled();
    expect(onBundlesInfoChanged).not.toHaveBeenCalled();
  });

  it("refuses an entry for a listed JAR under a different relative JAR path", async () => {
    const { onBundlesInfoChanged } = await addPluginJar("1.0.0", [
      {
        bundlesInfoPath,
        jarName: "foo",
        jarVersion: "1.0.0",
        relativeJarPath: "../plugins/foo-1.0.0.jar",
        entryType: "add",
      },
    ]);

    expect(await screen.findByText("This Bundle Info has already been added.")).toBeInTheDocument();
    expect(onBundlesInfoChanged).not.toHaveBeenCalled();
  });
});
