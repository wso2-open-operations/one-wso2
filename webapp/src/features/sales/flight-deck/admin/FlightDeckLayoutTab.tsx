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

import { isPreviewEnabled } from "@config/previewFeatures";
import { useState } from "react";
import { Alert, Autocomplete, Box, Button, Card, Chip, IconButton, Menu, MenuItem, Skeleton, Stack, Switch, TextField, Tooltip, Typography } from "@wso2/oxygen-ui";
import { ChevronDownIcon, ChevronUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "@wso2/oxygen-ui-icons-react";
import { useHomeLayout, usePublishHomeLayout, type PublishedHomeLayout } from "../api/useHomeLayout";
import { useRoutes } from "../api/useFlightDeckPages";
import { useLocalToday } from "../util/useLocalToday";
import HomePreview from "../components/HomePreview";
import type { FlightDeckRoute } from "../api/flightDeckTypes";
import {
  canAddCard,
  CARD_LABEL,
  cardLive,
  materialHidden,
  freshCardId,
  layoutsEqual,
  moved,
  newCard,
  QUICK_EXTRA_MAX,
  readLayout,
  scheduleLabel,
  SECTION_LABEL,
  withBanner,
  withCards,
  withQuickExtra,
  withSections,
  type CardType,
  type HomeCard,
  type HomeLayout,
} from "../layout/homeLayout";
import { formatFlightDeckDate } from "../util/contentLook";
import { findRoute, flattenRoutes } from "../util/routeTree";
import BannerEditorDialog from "./BannerEditorDialog";
import CardEditorDialog from "./CardEditorDialog";
import { matchLabels, pageChoices } from "./pageAdmin";
import { HttpError } from "@api/http";
import { serverReason } from "./serverReason";

type Notify = (message: string, severity: "success" | "error") => void;

const panelSx = { p: 2.5, mb: 3 } as const;
const rowSx = { display: "flex", alignItems: "center", gap: 1, py: 1, borderTop: 1, borderColor: "divider", minHeight: 52 } as const;

function Panel({ title, sub, action, children }: { title: string; sub?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card variant="outlined" sx={panelSx}>
      <Stack direction="row" sx={{ alignItems: "flex-start", justifyContent: "space-between", mb: 1.5, gap: 1 }}>
        <Box>
          <Typography component="h2" variant="h6" sx={{ fontWeight: 700 }}>{title}</Typography>
          {sub && <Typography variant="body2" color="text.secondary">{sub}</Typography>}
        </Box>
        {action}
      </Stack>
      {children}
    </Card>
  );
}

function MoveButtons({ label, index, count, onMove }: { label: string; index: number; count: number; onMove: (by: number) => void }) {
  return (
    <Stack>
      <IconButton size="small" aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => onMove(-1)} sx={{ p: 0.25 }}><ChevronUpIcon size={16} /></IconButton>
      <IconButton size="small" aria-label={`Move ${label} down`} disabled={index === count - 1} onClick={() => onMove(1)} sx={{ p: 0.25 }}><ChevronDownIcon size={16} /></IconButton>
    </Stack>
  );
}

function cardName(card: HomeCard, tree: readonly FlightDeckRoute[] | undefined): string {
  if (card.title) return card.title;
  if (card.type === "featured" && card.pagePath) return findRoute(tree, card.pagePath)?.menuItem ?? card.pagePath;
  if (card.type === "material" && card.material) return card.material.title;
  return card.eyebrow ?? CARD_LABEL[card.type].label;
}

const isSetUp = (card: HomeCard): boolean => (card.type === "featured" ? Boolean(card.pagePath) : card.type === "material" ? Boolean(card.material) : true);

function Preview({ layout, today }: { layout: HomeLayout; today: string }) {
  // On a wide screen the card fills its column, which is as tall as the settings beside it; its own contents scroll when they are longer,
  // and that scrolling stays inside the card.
  return (
    <Card variant="outlined" sx={{ p: 2.5, display: "flex", flexDirection: "column", height: { lg: "100%" }, minHeight: 0 }}>
      <Typography component="h2" variant="h6" sx={{ fontWeight: 600 }}>Preview</Typography>
      <Typography variant="body2" sx={{ mb: 2, color: "var(--fd-muted)" }}>Home as people will see it. The feed and customers show sample content; Recently viewed and Must-reads are real.</Typography>
      <Box sx={{ flex: { lg: 1 }, minHeight: { lg: 0 }, overflowY: { lg: "auto" }, overscrollBehavior: "contain" }}>
        <HomePreview layout={layout} today={today} />
      </Box>
    </Card>
  );
}

/** `reload` reads the published layout again and gives back the latest one held, which is the last one read even when this read failed. */
function LayoutEditor({ published, onMessage, reload }: { published: PublishedHomeLayout; onMessage: Notify; reload: () => Promise<PublishedHomeLayout | undefined> }) {
  const [draft, setDraft] = useState<HomeLayout>(published.layout);
  const [editing, setEditing] = useState<{ card: HomeCard; isNew: boolean } | null>(null);
  const [editingBanner, setEditingBanner] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const today = useLocalToday();
  const routes = useRoutes();
  // The layout this editor started from: a publish is refused if someone else has published since.
  const [basedOn] = useState(published.publishedAt);
  const publish = usePublishHomeLayout(basedOn);
  const tree = routes.data;
  const dirty = !layoutsEqual(draft, published.layout);

  // Every page of the navigation, folders and sub-folders alike, to choose quick links from. A hidden page can't show on
  // Home, so it is listed but can't be chosen. Pages already chosen that have gone stay visible.
  const pageOptions = pageChoices(tree);
  const rootOptions = [...pageOptions, ...draft.quick.extra.filter((p) => !pageOptions.some((o) => o.path === p)).map((p) => ({ path: p, label: `${p} (not found)`, hidden: false }))];
  const chosen = draft.quick.extra.map((p) => rootOptions.find((o) => o.path === p) ?? { path: p, label: p, hidden: false });
  const pageCount = flattenRoutes(tree).length;
  const atQuickLimit = draft.quick.extra.length >= QUICK_EXTRA_MAX;
  const [quickText, setQuickText] = useState("");

  const setCard = (id: string, patch: Partial<HomeCard>) => setDraft((d) => withCards(d, d.today.map((c) => (c.id === id ? { ...c, ...patch } : c))));
  const addCard = (type: CardType) => {
    setMenu(null);
    const card = newCard(type, freshCardId(draft.today.map((c) => c.id)));
    if (type === "featured" || type === "material") setEditing({ card, isNew: true });
    else setDraft((d) => withCards(d, [...d.today, card]));
  };
  const saveCard = (card: HomeCard, isNew: boolean) =>
    setDraft((d) => withCards(d, isNew ? [...d.today, card] : d.today.map((c) => (c.id === card.id ? card : c))));

  const doPublish = async () => {
    try {
      await publish.mutateAsync(draft);
      onMessage("Published. Everyone sees the new Home now.", "success");
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        // The newer layout is only called loaded once the editor holds it. That is judged by the layout held, not by whether this one read worked:
        // an earlier read may have brought it in even though this one failed.
        const latest = await reload();
        const loaded = latest !== undefined && latest.publishedAt !== basedOn;
        onMessage(loaded ? "Someone else published a newer Home layout. It is loaded now, so make your changes again." : "Someone else published a newer Home layout, but it couldn't be loaded. Use Reload above, then make your changes again.", "error");
        return;
      }
      onMessage(serverReason(error, "Couldn't publish. Try again."), "error");
    }
  };

  const by = published.publishedBy ? `Published by ${published.publishedBy}${formatFlightDeckDate(published.publishedAt) ? ` on ${formatFlightDeckDate(published.publishedAt)}` : ""}.` : "Nothing has been published yet, so people see the standard Home.";

  return (
    <Box>
      <Card variant="outlined" sx={{ p: 2, mb: 3, display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap", position: "sticky", top: 0, zIndex: 3 }}>
        <Box sx={{ flex: 1, minWidth: 240 }}>
          <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>Flight Deck layout</Typography>
          <Typography variant="body2" color="text.secondary">{by} {dirty ? "You have changes people don't see yet." : "Nothing has changed since then, so there is nothing to publish."}</Typography>
        </Box>
        <Tooltip title={dirty ? "" : "Nothing has changed yet"}><span><Button disabled={!dirty || publish.isPending} onClick={() => setDraft(published.layout)}>Discard changes</Button></span></Tooltip>
        <Tooltip title={dirty ? "" : "Nothing has changed yet, so there is nothing to publish"}><span><Button variant="contained" disabled={!dirty || publish.isPending} onClick={() => void doPublish()}>{publish.isPending ? "Publishing…" : "Publish"}</Button></span></Tooltip>
      </Card>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "minmax(0, 0.8fr) minmax(0, 1.2fr)" }, gap: 3, alignItems: "stretch", height: { lg: "calc(100vh - 220px)" }, minHeight: { lg: 520 } }}>
        {/* The settings and the preview each scroll on their own, and both end on the same line. The rest of the page scrolls from anywhere else. */}
        <Box sx={{ minHeight: 0, overflowY: { lg: "auto" }, overscrollBehavior: "contain", pr: { lg: 0.5 }, "& > :last-child": { mb: 0 } }}>
          <Panel title="Hero banner" sub="A short message above the Ask Wingman text, with one link that opens in a new tab.">
            {draft.banner ? (
              <Box sx={{ ...rowSx, flexWrap: "wrap" }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>{draft.banner.tag ? `${draft.banner.tag} · ` : ""}{draft.banner.text}</Typography>
                  <Typography variant="caption" color="text.secondary">{draft.banner.available === false ? "What it opens is gone or hidden, so it isn't shown." : draft.banner.kind === "page" ? "Opens a page" : draft.banner.kind === "material" ? "Opens a piece of content" : "Opens a web address"}</Typography>
                </Box>
                <Switch checked={draft.banner.visible} onChange={(e) => setDraft((d) => (d.banner ? withBanner(d, { ...d.banner, visible: e.target.checked }) : d))} slotProps={{ input: { "aria-label": "Show the banner" } }} />
                <Button size="small" onClick={() => setEditingBanner(true)}>Edit</Button>
                <Button size="small" color="error" onClick={() => setDraft((d) => withBanner(d, undefined))}>Remove</Button>
              </Box>
            ) : (
              <Box sx={rowSx}>
                <Box sx={{ flex: 1 }}><Typography variant="body2" color="text.secondary">No banner.</Typography></Box>
                <Button size="small" variant="outlined" onClick={() => setEditingBanner(true)}>Add a banner</Button>
              </Box>
            )}
          </Panel>

          <Panel title="Home sections" sub="The Ask bar stays at the top. Then these, in this order.">
            {draft.sections.map((s, i) => (
              <Box key={s.id} sx={rowSx}>
                <MoveButtons label={SECTION_LABEL[s.id].label} index={i} count={draft.sections.length} onMove={(by) => setDraft((d) => withSections(d, moved(d.sections, i, by)))} />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>{SECTION_LABEL[s.id].label}</Typography>
                  <Typography variant="caption" color="text.secondary">{SECTION_LABEL[s.id].hint}</Typography>
                </Box>
                <Switch checked={s.visible} onChange={(e) => setDraft((d) => withSections(d, d.sections.map((x) => (x.id === s.id ? { ...x, visible: e.target.checked } : x))))} slotProps={{ input: { "aria-label": `Show ${SECTION_LABEL[s.id].label}` } }} />
              </Box>
            ))}
          </Panel>

          <Panel
            title="Today's briefing"
            sub="Cards on a 3-column grid, in this order. The grid fills in by itself when a card is hidden, added or removed."
            action={<Button size="small" startIcon={<PlusIcon size={14} />} onClick={(e) => setMenu(e.currentTarget)}>Add card</Button>}
          >
            <Menu anchorEl={menu} open={Boolean(menu)} onClose={() => setMenu(null)}>
              {(Object.keys(CARD_LABEL) as CardType[]).map((type) => (
                <MenuItem key={type} disabled={!canAddCard(draft, type)} onClick={() => addCard(type)}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{CARD_LABEL[type].label}</Typography>
                    <Typography variant="caption" color="text.secondary">{CARD_LABEL[type].once && draft.today.some((c) => c.type === type) ? "Already on the briefing" : type === "journey" && isPreviewEnabled("aiSalesJourney") ? "A path for each product" : CARD_LABEL[type].hint}</Typography>
                  </Box>
                </MenuItem>
              ))}
            </Menu>
            {draft.today.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No cards, so Today's briefing is left out of Home.</Typography>}
            {draft.today.map((c, i) => {
              const name = cardName(c, tree);
              return (
                <Box key={c.id} sx={rowSx}>
                  <MoveButtons label={name} index={i} count={draft.today.length} onMove={(by) => setDraft((d) => withCards(d, moved(d.today, i, by)))} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{name}</Typography>
                    <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap", mt: 0.25 }}>
                      <Chip size="small" variant="outlined" label={CARD_LABEL[c.type].label} />
                      {!CARD_LABEL[c.type].once && <Chip size="small" variant="outlined" label={c.size} />}
                      {!isSetUp(c) && <Chip size="small" color="warning" variant="outlined" label="Not set up: shows Coming soon" />}
                      {scheduleLabel(c) && <Chip size="small" variant="outlined" label={scheduleLabel(c)} />}
                      {c.visible && materialHidden(c) && <Chip size="small" color="warning" variant="outlined" label="Its material is hidden, so Home leaves it out" />}
                      {c.visible && !materialHidden(c) && !cardLive(c, today) && <Chip size="small" color="warning" variant="outlined" label="Not showing today" />}
                      {!c.visible && <Chip size="small" label="Hidden" />}
                    </Stack>
                  </Box>
                  {(c.type === "featured" || c.type === "material") && (
                    <Tooltip title="Edit"><IconButton size="small" aria-label={`Edit ${name}`} onClick={() => setEditing({ card: c, isNew: false })}><PencilIcon size={16} /></IconButton></Tooltip>
                  )}
                  <Tooltip title="Delete"><IconButton size="small" aria-label={`Delete ${name}`} onClick={() => setDraft((d) => withCards(d, d.today.filter((x) => x.id !== c.id)))}><Trash2Icon size={16} /></IconButton></Tooltip>
                  <Switch checked={c.visible} onChange={(e) => setCard(c.id, { visible: e.target.checked })} slotProps={{ input: { "aria-label": `Show ${name}` } }} />
                </Box>
              );
            })}
          </Panel>

          <Panel title="Quick links" sub="The tiles under the Ask bar. My Board and Sales journeys are always there.">
            <Box sx={rowSx}>
              <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 600 }}>My Board</Typography><Typography variant="caption" color="text.secondary">Always shown, first</Typography></Box>
            </Box>
            <Box sx={rowSx}>
              <Box sx={{ flex: 1 }}><Typography sx={{ fontWeight: 600 }}>Sales journeys</Typography><Typography variant="caption" color="text.secondary">{isPreviewEnabled("aiSalesJourney") ? "Always shown, last. Opens the Sales journeys." : "Always shown, last. Coming soon."}</Typography></Box>
            </Box>
            <Box sx={{ ...rowSx, display: "block", pt: 2 }}>
              {routes.isError ? (
                <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void routes.refetch()}>Retry</Button>}>Couldn&apos;t load the navigation.</Alert>
              ) : routes.isPending ? (
                <Skeleton variant="rectangular" height={40} sx={{ borderRadius: "12px" }} />
              ) : (
                <Autocomplete
                  multiple
                  size="small"
                  options={rootOptions}
                  value={chosen}
                  getOptionLabel={(o) => o.label}
                  isOptionEqualToValue={(a, b) => a.path === b.path}
                  filterOptions={(options, { inputValue }) => matchLabels(options, inputValue).filter((o) => !draft.quick.extra.includes(o.path))}
                  inputValue={quickText}
                  onInputChange={(_, text, reason) => setQuickText(reason === "reset" ? "" : text)}
                  getOptionDisabled={(o) => (o.hidden && !draft.quick.extra.includes(o.path)) || (atQuickLimit && !draft.quick.extra.includes(o.path))}
                  noOptionsText={atQuickLimit ? `You've chosen the most (${QUICK_EXTRA_MAX}). Remove one to choose another.` : quickText.trim() ? "No page matches that." : "Every page is already chosen."}
                  onChange={(_, value) => setDraft((d) => withQuickExtra(d, value.map((v) => v.path)))}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Other tiles"
                      placeholder={chosen.length === 0 ? "Search or choose a page" : atQuickLimit ? "" : "Search for another page"}
                      color={atQuickLimit ? "warning" : undefined}
                      focused={atQuickLimit ? true : undefined}
                      helperText={`Up to ${QUICK_EXTRA_MAX}, from any page of the navigation, sub-folders too. ${draft.quick.extra.length} of ${QUICK_EXTRA_MAX} chosen.${atQuickLimit ? " That's the most: remove one to choose another." : ""}`}
                    />
                  )}
                />
              )}
            </Box>
          </Panel>
        </Box>

        <Preview layout={draft} today={today} />
      </Box>

      {editingBanner && <BannerEditorDialog banner={draft.banner} onClose={() => setEditingBanner(false)} onSave={(banner) => setDraft((d) => withBanner(d, banner))} />}
      {editing && (
        <CardEditorDialog
          key={editing.card.id}
          card={editing.card}
          isNew={editing.isNew}
          taken={{
            pagePaths: draft.today.filter((c) => c.id !== editing.card.id && c.pagePath).map((c) => c.pagePath as string),
            materialIds: draft.today.filter((c) => c.id !== editing.card.id && c.material).map((c) => (c.material as { contentId: number }).contentId),
          }}
          open
          onClose={() => setEditing(null)}
          onSave={(card) => saveCard(card, editing.isNew)}
        />
      )}
      {pageCount === 0 && !routes.isPending && !routes.isError && <Alert severity="info" sx={{ mt: 2 }}>Flight Deck's navigation has no pages yet, so there is nothing to link to.</Alert>}
    </Box>
  );
}

export default function FlightDeckLayoutTab({ onMessage }: { onMessage: Notify }) {
  const published = useHomeLayout();
  if (published.isError && !published.data) {
    return <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void published.refetch()}>Retry</Button>}>Couldn&apos;t load the Home layout.</Alert>;
  }
  if (!published.data) {
    return <Box aria-busy="true" aria-label="Loading the layout"><Skeleton variant="rectangular" height={120} sx={{ borderRadius: "14px", mb: 2 }} /><Skeleton variant="rectangular" height={300} sx={{ borderRadius: "14px" }} /></Box>;
  }
  const reload = async () => (await published.refetch()).data;
  return (
    <>
      {published.isError && <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => void published.refetch()}>Reload</Button>}>Couldn&apos;t load the newest Home layout, so what you see may be out of date.</Alert>}
      <LayoutEditor key={`${published.data.publishedAt ?? "default"}-${JSON.stringify(readLayout(published.data.layout)).length}`} published={published.data} onMessage={onMessage} reload={reload} />
    </>
  );
}
