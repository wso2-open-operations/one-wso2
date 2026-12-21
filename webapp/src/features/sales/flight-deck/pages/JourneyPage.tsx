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

import { useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Menu, MenuItem, Skeleton, Stack, Typography } from "@wso2/oxygen-ui";
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import { HttpError, humanizeHttpError } from "@api/http";
import { useFlightDeckAdminGate } from "../admin/useFlightDeckAdminGate";
import { useJourney, useJourneyEditor, useProductContents } from "../api/useJourney";
import { DeckStripe, FLIGHT } from "../flight/art";
import { HUD, HUD_MONO, JetGlyph, NIGHT_CANVAS_SX, WARM_INK } from "../flight/bold";
import { Eyebrow, FlightHero } from "../flight/kit";
import { riseIn } from "../flight/motion";
import { SALES_FLIGHT_DECK_LIBRARY_PATH, flightDeckJourneyPath } from "../flightDeckPaths";
import BlockView from "../journey/BlockView";
import { isBlock, type Block } from "../journey/blocks";
import { BLOCK_LABEL, BLOCK_TEMPLATE, BLOCK_TYPES } from "../journey/blockTemplates";
import type { Journey, JourneyStage } from "../journey/journeyTypes";
import MaterialsDialog from "../journey/MaterialsDialog";
import ProductContent from "../journey/ProductContent";
import SectionDialog from "../journey/SectionDialog";
import StageDialog from "../journey/StageDialog";
import PreviewBadge from "@components/preview-badge/PreviewBadge";

const NODE = 30;

/** A stage's marker in the rail: the plane for the stage being read, a numbered diamond for the rest. */
function StageNode({ n, current }: { n: number; current: boolean }) {
  return (
    <Box aria-hidden sx={{ width: NODE, height: NODE, flexShrink: 0, display: "grid", placeItems: "center", position: "relative", fontFamily: HUD_MONO, fontSize: 12, color: current ? "#fff" : HUD,
      "&::before": { content: '""', position: "absolute", inset: 3, transform: "rotate(45deg)", border: `1px solid ${current ? FLIGHT.burner : "rgba(56,189,248,.55)"}`, bgcolor: current ? FLIGHT.burner : "rgba(6,11,23,.6)", boxShadow: current ? `0 0 14px ${FLIGHT.flare}` : "none" } }}>
      <Box sx={{ position: "relative", display: "grid", placeItems: "center" }}>{current ? <JetGlyph size={14} /> : n}</Box>
    </Box>
  );
}

/** The open dialog. Each belongs to the stage that opened it: it is not shown on any other stage, and what it saves goes only there. */
type Dialogs =
  | { kind: "section"; stageKey: string; id: number | null; title: string; block: Block; baseline: string; version: number }
  | { kind: "stage"; stageKey: string; stage: JourneyStage | null }
  | { kind: "materials"; stageKey: string }
  | { kind: "removeStage"; stageKey: string }
  | null;

/** A section as one comparable value: what the author started from, to tell whether someone else has changed it since. */
const snapshot = (title: string, block: unknown): string => JSON.stringify({ title, block });

const Shell = ({ children }: { children: React.ReactNode }) => <Box sx={{ flex: "1 0 auto", m: -3, p: 3, minWidth: 0, ...NIGHT_CANVAS_SX }}>{children}</Box>;

/** One journey page per product: switching product remounts it, so a dialog opened on one product never reaches another. */
export default function JourneyPage() {
  const { product = "" } = useParams();
  return <JourneyPageBody key={product} />;
}

function JourneyPageBody() {
  const { product = "", stage } = useParams();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const view = search.get("view") === "content" ? "content" : "journey";
  const gate = useFlightDeckAdminGate(true);
  const query = useJourney(product);
  const contents = useProductContents(product, view === "content");
  const editor = useJourneyEditor(product);
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [addMenu, setAddMenu] = useState<HTMLElement | null>(null);
  // Why the section being edited can't be saved as it is: someone else deleted it, or changed it, since it was opened.
  const [clash, setClash] = useState<"deleted" | "changed" | null>(null);
  const [firstStage, setFirstStage] = useState(false);

  if (query.isPending) return <Shell><Skeleton variant="rectangular" height={320} /></Shell>;
  if (query.isError) {
    return <Shell><Alert severity="warning" sx={{ maxWidth: 560, mx: "auto", mt: 8 }} action={<Button color="inherit" size="small" onClick={() => void query.refetch()}>Retry</Button>}>Couldn&apos;t load this journey.</Alert></Shell>;
  }
  const journey: Journey | null = query.data;
  if (!journey) {
    return (
      <Shell>
        <Alert severity="info" sx={{ maxWidth: 560, mx: "auto", mt: 8 }}>
          There is no sales journey here yet.
          <Button component={Link} to={SALES_FLIGHT_DECK_LIBRARY_PATH} sx={{ ml: 1 }}>Back to the Library</Button>
        </Alert>
      </Shell>
    );
  }
  if (journey.stages.length === 0) {
    // A journey whose last stage was removed: an admin can add a stage again, anyone else is told it is empty.
    return (
      <Shell>
        <Alert severity="info" sx={{ maxWidth: 560, mx: "auto", mt: 8 }}
          action={gate.isAdmin ? <Button color="inherit" size="small" startIcon={<PlusIcon size={14} />} onClick={() => setFirstStage(true)}>Add a stage</Button> : undefined}>
          {journey.name} has no stages yet.
          <Button component={Link} to={SALES_FLIGHT_DECK_LIBRARY_PATH} sx={{ ml: 1 }}>Back to the Library</Button>
        </Alert>
        {firstStage && (
          <StageDialog stage={null} taken={[]} saving={editor.pending} error={editor.error ? humanizeHttpError(editor.error) : null}
            onClose={() => { setFirstStage(false); editor.reset(); }}
            onSave={(d) => void editor.addStage({ key: d.key, number: d.number, title: d.title, question: d.question || undefined })
              .then(() => { setFirstStage(false); navigate(flightDeckJourneyPath(journey.code, d.key)); }, () => undefined)} />
        )}
      </Shell>
    );
  }
  const search1 = search.toString() ? `?${search.toString()}` : "";
  if (!stage) return <Navigate replace to={`${flightDeckJourneyPath(journey.code, journey.stages[0].key)}${search1}`} />;
  const index = journey.stages.findIndex((s) => s.key === stage);
  if (index < 0) return <Navigate replace to={`${flightDeckJourneyPath(journey.code, journey.stages[0].key)}${search1}`} />;

  const canEdit = gate.isAdmin;
  const edit = canEdit && editing;
  const current = journey.stages[index];
  const prev = journey.stages[index - 1];
  const next = journey.stages[index + 1];
  const sectionCount = journey.stages.reduce((n, s) => n + s.sections.length, 0);
  const materialCount = new Set(journey.stages.flatMap((s) => s.materials.map((m) => m.contentId))).size;
  const problem = editor.error ? humanizeHttpError(editor.error) : null;
  // Someone else changed the sections after this page read them: nothing was saved, and a reload brings the current list.
  const changedByOthers = editor.error instanceof HttpError && editor.error.status === 409;
  const reload = () => { editor.reset(); void query.refetch(); };
  const open = dialog && dialog.stageKey === current.key ? dialog : null;
  const close = () => { setDialog(null); setClash(null); editor.reset(); };
  const list: { id?: number; title: string; block: unknown }[] = current.sections.map((s) => ({ id: s.id, title: s.title, block: s.block }));
  // Only a save made from the section dialog closes it: a move or a remove must not close a dialog opened meanwhile.
  const saveList = (next: { id?: number; title: string; block: unknown }[], closeDialog = false) =>
    void editor.saveSections(current.key, next, current.sectionsRevision).then(() => { if (closeDialog) setDialog(null); }, () => undefined);
  const moveStage = (n: number, by: -1 | 1) => {
    const keys = journey.stages.map((s) => s.key);
    [keys[n], keys[n + by]] = [keys[n + by], keys[n]];
    void editor.orderStages(keys).catch(() => undefined);
  };

  return (
    <Shell>
      <Box component="nav" aria-label="Breadcrumb" sx={{ display: "flex", gap: 1, alignItems: "center", mb: 2, fontSize: 13 }}>
        <Box component={Link} to={SALES_FLIGHT_DECK_LIBRARY_PATH} sx={{ color: "#FF7300", textDecoration: "underline" }}>Content Library</Box>
        <Box component="span" aria-hidden sx={{ opacity: 0.6 }}>/</Box>
        <Box component="span" aria-current="page">{journey.name}</Box>
      </Box>
      <FlightHero
        eyebrow={view === "content" ? "Content library" : `${journey.name} sales journey`}
        title={journey.name}
        scene="hud"
        variant="panel"
        hud={[{ label: "Waypoint", value: `${index + 1}/${journey.stages.length}` }, { label: "Materials", value: materialCount }]}
        track={{ label: "Journey", value: index + 1, max: journey.stages.length }}
        stripe
      >
        {view === "journey" && current.question && <Typography sx={{ color: "rgba(248,250,252,.7)", mb: 3 }}>{current.question}</Typography>}
        <Box component="nav" aria-label="What to show for this product" sx={{ display: "inline-flex", gap: "4px", p: "4px", borderRadius: "999px", bgcolor: "rgba(0,0,0,.15)", border: "1px solid rgba(255,255,255,.12)" }}>
          {([["journey", "Sales journey"], ["content", "All content"]] as const).map(([v, label]) => (
            <Box key={v} component={Link} to={`${flightDeckJourneyPath(journey.code, current.key)}${v === "content" ? "?view=content" : ""}`} aria-current={view === v ? "page" : undefined}
              sx={{ px: "20px", py: "8px", borderRadius: "999px", fontWeight: 600, fontSize: 14, textDecoration: "none", color: view === v ? "#0D1A33" : "#fff", bgcolor: view === v ? "#E2E8F0" : "transparent", transition: "background-color 150ms ease", "&:hover": { bgcolor: view === v ? "#E2E8F0" : "rgba(255,255,255,.08)" } }}>
              {label}
            </Box>
          ))}
        </Box>
        <Stack direction="row" sx={{ mt: 2, flexWrap: "wrap", gap: "6px" }}>
          {(view === "content"
            ? [`${contents.data?.pages[0]?.total ?? 0} ${(contents.data?.pages[0]?.total ?? 0) === 1 ? "item" : "items"}`]
            : [`${journey.stages.length} stages`, `${sectionCount} ${sectionCount === 1 ? "section" : "sections"}`, `${materialCount} ${materialCount === 1 ? "material" : "materials"}`]
          ).map((label) => <Box key={label} component="span" sx={{ px: "10px", py: "3.2px", borderRadius: "999px", fontWeight: 500, fontSize: 12.5, color: "#fff", bgcolor: "rgba(0,0,0,.15)", border: "1px solid rgba(255,255,255,.12)" }}>{label}</Box>)}
        </Stack>
        {journey.status === "DRAFT" && <Chip size="small" color="warning" label="Draft: only Sales Admins can see this journey" sx={{ mt: 1.5 }} />}
      </FlightHero>

      {view === "content" ? (
        <ProductContent query={contents} name={journey.name} canAssign={canEdit} />
      ) : (
        <>
        {gate.isError && <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={gate.retry}>Retry</Button>}>Couldn&apos;t check whether you can edit this journey.</Alert>}
        {canEdit && (
          <Stack direction="row" spacing={1} sx={{ mb: 2, alignItems: "center", flexWrap: "wrap", gap: 1 }}>
            <Button size="small" variant={editing ? "contained" : "outlined"} startIcon={<PencilIcon size={14} />} aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? "Done editing" : "Edit this journey"}</Button>
            {edit && <Button size="small" variant="outlined" disabled={editor.pending} onClick={() => void editor.setStatus(journey.status === "DRAFT" ? "PUBLISHED" : "DRAFT").catch(() => undefined)}>{journey.status === "DRAFT" ? "Publish journey" : "Unpublish journey"}</Button>}
            {edit && !dialog && problem && (
              <Alert severity="error" sx={{ py: 0 }} action={changedByOthers ? <Button color="inherit" size="small" onClick={reload}>Reload the list</Button> : undefined}>{problem}</Alert>
            )}
          </Stack>
        )}

        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "290px minmax(0, 1fr)" }, gap: 4 }}>
          <Box component="nav" aria-label="Journey stages" sx={{ alignSelf: "start", position: { md: "sticky" }, top: 16 }}>
            <Card sx={{ p: 2 }} data-color-scheme="dark">
              <Eyebrow>Stages</Eyebrow>
              <Stack component="ol" spacing={0.5} sx={{ listStyle: "none", m: 0, p: 0, mt: 1.5 }}>
                {journey.stages.map((s, n) => (
                  <li key={s.key}>
                    <Stack direction="row" sx={{ alignItems: "center" }}>
                      <Box component={Link} to={flightDeckJourneyPath(journey.code, s.key)} aria-current={n === index ? "step" : undefined}
                        sx={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 1.25, py: 0.75, px: 0.5, textDecoration: "none", color: n === index ? "#F8FAFC" : "rgba(248,250,252,.7)", fontWeight: n === index ? 700 : 500, "&:hover": { color: "#F8FAFC" } }}>
                        <StageNode n={n + 1} current={n === index} />
                        <Typography component="span" sx={{ fontSize: 14, lineHeight: 1.25 }}>{s.title}</Typography>
                      </Box>
                      {edit && (
                        <Stack direction="row">
                          <Button size="small" sx={{ minWidth: 0, px: 0.5 }} aria-label={`Move stage ${s.title} up`} disabled={n === 0 || editor.pending} onClick={() => moveStage(n, -1)}><ArrowUpIcon size={14} /></Button>
                          <Button size="small" sx={{ minWidth: 0, px: 0.5 }} aria-label={`Move stage ${s.title} down`} disabled={n === journey.stages.length - 1 || editor.pending} onClick={() => moveStage(n, 1)}><ArrowDownIcon size={14} /></Button>
                        </Stack>
                      )}
                    </Stack>
                  </li>
                ))}
              </Stack>
              {edit && <Button size="small" variant="outlined" startIcon={<PlusIcon size={14} />} sx={{ mt: 1.5 }} onClick={() => setDialog({ kind: "stage", stageKey: current.key, stage: null })}>Add a stage</Button>}
            </Card>
          </Box>

          <Box component="article" sx={{ minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 2 }}>
              <Typography aria-hidden className="hud-num" sx={{ fontSize: { xs: 56, md: 96 }, lineHeight: 0.9, color: "transparent", WebkitTextStroke: `1.5px ${FLIGHT.burner}`, fontFamily: HUD_MONO }}>{current.number || index + 1}</Typography>
              <Box>
                <Typography component="h1" sx={{ fontSize: { xs: 26, md: 40 }, lineHeight: 1.05 }}>{current.title}<PreviewBadge feature="salesJourney" /></Typography>
                <DeckStripe />
              </Box>
            </Box>
            {current.question && <Typography sx={{ fontStyle: "italic", mt: 2 }}>{current.question}</Typography>}
            {current.summary && <Typography color="text.secondary" sx={{ mt: 0.5 }}>{current.summary}</Typography>}
            {edit && (
              <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
                <Button size="small" variant="outlined" startIcon={<PencilIcon size={14} />} disabled={editor.pending} onClick={() => setDialog({ kind: "stage", stageKey: current.key, stage: current })}>Stage details</Button>
                <Button size="small" variant="outlined" color="error" startIcon={<Trash2Icon size={14} />} disabled={editor.pending} onClick={() => setDialog({ kind: "removeStage", stageKey: current.key })}>Remove this stage</Button>
              </Stack>
            )}

            <Stack spacing={3} sx={{ mt: 3 }}>
              {(current.materials.length > 0 || edit) && (
                <Card component="section" aria-label="Materials" sx={{ p: { xs: 2, md: 3 } }}>
                  <Stack direction="row" sx={{ alignItems: "center", mb: 1.5 }}>
                    <Typography component="h2" className="deck-title" sx={{ fontSize: 20 }}>Materials</Typography>
                    {edit && <Button size="small" variant="outlined" sx={{ ml: "auto" }} disabled={editor.pending} onClick={() => setDialog({ kind: "materials", stageKey: current.key })}>Choose materials</Button>}
                  </Stack>
                  {current.materials.length === 0 ? <Typography variant="body2" color="text.secondary">No materials chosen yet.</Typography> : (
                    <Box component="ul" sx={{ m: 0, pl: 2.5 }}>
                      {current.materials.map((m) => (
                        <li key={m.contentId}>
                          <Typography variant="body2">
                            {m.contentLink ? <a href={m.contentLink} target="_blank" rel="noopener noreferrer">{m.name}</a> : m.name}
                            {m.note ? ` (${m.note})` : ""}
                          </Typography>
                        </li>
                      ))}
                    </Box>
                  )}
                </Card>
              )}

              {current.sections.length === 0 && !edit && current.materials.length === 0 && <Alert severity="info">Nothing has been added to this stage yet.</Alert>}
              {current.sections.map((sec, n) => (
                <Card key={sec.id} component="section" aria-label={sec.title} sx={{ p: { xs: 2, md: 3 }, ...riseIn(n) }}>
                  <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mb: 2 }}>
                    <Typography className="hud-num" sx={{ fontSize: 13, color: WARM_INK }}>{String(n + 1).padStart(2, "0")}</Typography>
                    <Typography component="h2" className="deck-title" sx={{ fontSize: 20 }}>{sec.title}</Typography>
                    {edit && (
                      <Stack direction="row" sx={{ ml: "auto" }}>
                        <Button size="small" aria-label={`Edit ${sec.title}`} disabled={!isBlock(sec.block) || editor.pending} onClick={() => isBlock(sec.block) && setDialog({ kind: "section", stageKey: current.key, id: sec.id, title: sec.title, block: sec.block, baseline: snapshot(sec.title, sec.block), version: 0 })}><PencilIcon size={16} /></Button>
                        <Button size="small" aria-label={`Move ${sec.title} up`} disabled={n === 0 || editor.pending} onClick={() => { const l = [...list]; [l[n - 1], l[n]] = [l[n], l[n - 1]]; saveList(l); }}><ArrowUpIcon size={16} /></Button>
                        <Button size="small" aria-label={`Move ${sec.title} down`} disabled={n === list.length - 1 || editor.pending} onClick={() => { const l = [...list]; [l[n + 1], l[n]] = [l[n], l[n + 1]]; saveList(l); }}><ArrowDownIcon size={16} /></Button>
                        <Button size="small" color="error" aria-label={`Remove ${sec.title}`} disabled={editor.pending} onClick={() => saveList(list.filter((_, i) => i !== n))}><Trash2Icon size={16} /></Button>
                      </Stack>
                    )}
                  </Stack>
                  <BlockView block={sec.block} />
                </Card>
              ))}
              {edit && (
                <Box>
                  <Button variant="outlined" startIcon={<PlusIcon size={16} />} aria-haspopup="menu" disabled={editor.pending} onClick={(e) => setAddMenu(e.currentTarget)}>Add a section</Button>
                  <Menu anchorEl={addMenu} open={Boolean(addMenu)} onClose={() => setAddMenu(null)}>
                    {BLOCK_TYPES.map((t) => <MenuItem key={t} onClick={() => { setAddMenu(null); setDialog({ kind: "section", stageKey: current.key, id: null, title: BLOCK_LABEL[t], block: structuredClone(BLOCK_TEMPLATE[t]), baseline: "", version: 0 }); }}>{BLOCK_LABEL[t]}</MenuItem>)}
                  </Menu>
                </Box>
              )}
            </Stack>

            <Stack direction="row" sx={{ mt: 4, justifyContent: "space-between" }}>
              {prev ? <Button component={Link} to={flightDeckJourneyPath(journey.code, prev.key)} startIcon={<ArrowLeftIcon size={16} />}>{prev.title}</Button> : <span />}
              {next && <Button component={Link} to={flightDeckJourneyPath(journey.code, next.key)} endIcon={<ArrowRightIcon size={16} />} variant="contained">{`${next.number} ${next.title}`}</Button>}
            </Stack>
          </Box>
        </Box>
        </>
      )}

      {open?.kind === "section" && (() => {
        // The section being edited, as it is now: found by id, since its position may have moved.
        const mine = open.id === null ? undefined : current.sections.find((s) => s.id === open.id);
        const actions: { label: string; onClick: () => void }[] = [];
        let message: string | null = problem;
        if (clash === "deleted") {
          message = "Someone else deleted this section. Your draft is kept here.";
          actions.push({ label: "Save as a new section", onClick: () => { setClash(null); setDialog({ ...open, id: null, baseline: "" }); } });
        } else if (clash === "changed" && mine) {
          message = "Someone else changed this section while you were editing. Your draft is kept here.";
          if (isBlock(mine.block)) {
            const theirs = mine.block;
            actions.push({ label: "Load their version", onClick: () => { setClash(null); setDialog({ ...open, title: mine.title, block: theirs, baseline: snapshot(mine.title, mine.block), version: open.version + 1 }); } });
          }
          actions.push({ label: "Keep mine", onClick: () => { setClash(null); setDialog({ ...open, baseline: snapshot(mine.title, mine.block) }); } });
        } else if (changedByOthers) {
          actions.push({ label: "Reload the list", onClick: reload });
        }
        return (
          <SectionDialog key={`${open.stageKey}-${open.version}`} initial={{ title: open.title, block: open.block }} saving={editor.pending} error={message} actions={actions} onClose={close}
            onSave={(d) => {
              if (open.id !== null && !mine) { setClash("deleted"); return; }
              // Changes to other sections are fine: the list sent is the current one with only this section replaced. A change
              // to this one is not: saving would silently replace it with the draft.
              if (mine && snapshot(mine.title, mine.block) !== open.baseline) { setClash("changed"); return; }
              setClash(null);
              saveList(open.id === null ? [...list, d] : list.map((s) => (s.id === open.id ? { id: s.id, ...d } : s)), true);
            }} />
        );
      })()}
      {open?.kind === "stage" && (
        <StageDialog stage={open.stage} taken={journey.stages.map((s) => s.key)} saving={editor.pending} error={problem} onClose={close}
          onSave={(d) => {
            const done = open.stage
              ? editor.updateStage(d.key, { number: d.number, title: d.title, question: d.question || null })
              : editor.addStage({ key: d.key, number: d.number, title: d.title, question: d.question || undefined }).then(() => navigate(flightDeckJourneyPath(journey.code, d.key)));
            void done.then(() => setDialog(null), () => undefined);
          }} />
      )}
      {open?.kind === "materials" && (
        <MaterialsDialog current={current.materials} saving={editor.pending} error={problem} onClose={close}
          onSave={(items) => void editor.setMaterials(current.key, items).then(() => setDialog(null), () => undefined)} />
      )}
      {open?.kind === "removeStage" && (
        <Dialog open onClose={close} aria-labelledby="remove-stage-title">
          <DialogTitle id="remove-stage-title">Remove {current.title}?</DialogTitle>
          <DialogContent>
            <Typography>This removes the stage with its materials list and its sections. The Library items themselves stay. It can&apos;t be undone.</Typography>
            {problem && <Alert severity="error" sx={{ mt: 2 }}>{problem}</Alert>}
          </DialogContent>
          <DialogActions>
            <Button onClick={close} disabled={editor.pending}>Cancel</Button>
            <Button color="error" variant="contained" disabled={editor.pending}
              onClick={() => void editor.removeStage(current.key).then(() => { setDialog(null); navigate(flightDeckJourneyPath(journey.code)); }, () => undefined)}>Remove stage</Button>
          </DialogActions>
        </Dialog>
      )}
    </Shell>
  );
}
