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

import MentionTextField from "./MentionTextField";
import { MENTION_MAX, visibleText } from "../util/mentions";
import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router";
import {
  Avatar,
  Box,
  Button,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  Link,
  TextField,
  Tooltip,
  Typography,
} from "@wso2/oxygen-ui";
import { CheckIcon, GlobeIcon, ImageIcon, InfoIcon, XIcon } from "@wso2/oxygen-ui-icons-react";
import { dialogPaperSx } from "@components/confirmation-dialog/dialogPaperSx";
import { AMPLIFY_MY_POINTS_PATH } from "@constants/perspectives";
import { useAmplifyCategories, useAmplifyMe, useMyOwnPosts, usePointValues } from "../api/useAmplifyData";
import { useAmplifyPeople } from "../api/useAmplifyPeople";
import { useWriteOwnPost } from "../api/useWriteOwnPost";
import {
  DEFAULT_OWN_POST_RULES,
  megabytes,
  ownPostAwards,
  ownPostProblem,
  photoLimits,
  photoProblem,
  postLength,
  postsLeftThisWeek,
  tooManyPhotosMessage,
  typeNames,
  whatYouCanPost,
} from "../util/ownPosts";
import { ClosableDialogTitle } from "./ShareDialog";
import { amplifyRadiusSx } from "../util/radius";
import {
  readOwnPostDraft,
  readOwnPostDraftCategory,
  writeOwnPostDraft,
  writeOwnPostDraftCategory,
} from "../util/ownPostDraft";
import CategoryPicker from "./CategoryPicker";
import { keepDraftPhotos, readDraftPhotoList, readDraftPhotos } from "../util/ownPostDraftPhotos";

/** Under the composer: whose name the post goes out under. */
export const POSTS_AS_YOU_NOTE = "Amplify posts this on your LinkedIn, as you, for everyone to see.";

/** Under the box: how hashtags work. */
export const DRAFT_KEPT_NOTE = "Your draft is kept until you post it or discard it.";

/** The question above the category chips: the same categories the PO team gives campaign posts. */
export const CATEGORY_QUESTION = "What is your post about?";

/** Why "Anyone" can't be changed: Amplify posts are always public (amplify-api sends `visibility: PUBLIC`). */
export const ALWAYS_PUBLIC_NOTE = "Amplify posts are always public, so anyone on LinkedIn can see them.";

export const HASHTAG_HINT = "A #tag becomes a LinkedIn hashtag.";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1][0] ?? "") : "")).toUpperCase() || "?";
}

/** A local preview URL for a chosen photo, or null where the browser can't make one (tests). */
function previewOf(file: File): string | null {
  return typeof URL.createObjectURL === "function" ? URL.createObjectURL(file) : null;
}

function release(url: string | null) {
  if (url && typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url);
}

/** One photo in the draft: the file, its local preview and its alt text. */
interface DraftPhoto {
  key: string;
  file: File;
  url: string | null;
  alt: string;
}

/**
 * "Write a post", laid out like LinkedIn's composer: the employee's avatar and name, a borderless box that grows
 * with the text, up to `own_post.max_photos` photos (JPEG or PNG up to 5 MB each, with alt text), the PO team's rules as
 * chips, and "What you can post". Amplify uploads each photo to LinkedIn when the employee posts
 * (POST /own-posts/photos), then queues the post with the photos' ids (POST /own-posts); its points come once
 * LinkedIn has it, with no review. Post stays off until the text meets the rules; amplify-api still decides.
 *
 * Each draft carries one request id, kept across retries until a post succeeds, so a retry after a lost answer
 * replays the first post instead of posting twice. The toasts come from `useWriteOwnPost`, so they show even if the
 * dialog is gone by the time LinkedIn's answer comes.
 */
export default function WriteOwnPostDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const write = useWriteOwnPost();
  const mine = useMyOwnPosts();
  const me = useAmplifyMe().data?.employee;
  const people = useAmplifyPeople();
  const awards = ownPostAwards(usePointValues().data);
  // The draft survives Close and a reload in this tab; it goes when posted or discarded.
  const [text, setTextState] = useState(readOwnPostDraft);
  const setText = (next: string) => {
    setTextState(next);
    writeOwnPostDraft(next);
  };
  // What the post is about (GET /categories), kept with the draft like its text.
  const [category, setCategoryState] = useState(readOwnPostDraftCategory);
  const setCategory = (next: string) => {
    setCategoryState(next);
    writeOwnPostDraftCategory(next);
  };
  const [touched, setTouched] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  // Preview URLs are made when a photo is added and released when it is removed or the dialog goes, never in an
  // effect: StrictMode re-runs effects, which would revoke a URL a preview still shows.
  const [photos, setPhotos] = useState<DraftPhoto[]>([]);
  const photosRef = useRef<DraftPhoto[]>([]);
  // Every change is kept with the draft (files in IndexedDB, order and alt text with the text), so the photos come
  // back on another page or after a reload.
  const keepPhotos = (next: DraftPhoto[]) => {
    photosRef.current = next;
    setPhotos(next);
    void keepDraftPhotos(next.map((p) => ({ key: p.key, name: p.file.name, type: p.file.type, alt: p.alt, file: p.file })));
  };
  useEffect(() => () => photosRef.current.forEach((p) => release(p.url)), []);
  // Opening with no photos in memory (another page, a reload) brings back the draft's kept photos. A photo added
  // while they load wins: the kept ones are only used if the draft still has none.
  useEffect(() => {
    if (!open || photosRef.current.length > 0 || readDraftPhotoList().length === 0) return;
    let current = true;
    void readDraftPhotos().then((kept) => {
      if (!current || photosRef.current.length > 0 || kept.length === 0) return;
      const restored = kept.map((p) => ({ key: p.key, file: p.file, url: previewOf(p.file), alt: p.alt }));
      photosRef.current = restored;
      setPhotos(restored);
    });
    return () => {
      current = false;
    };
  }, [open]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [showSupport, setShowSupport] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const rules = mine.data?.rules ?? DEFAULT_OWN_POST_RULES;
  const limits = photoLimits(rules);
  const support = whatYouCanPost(rules);
  const left = postsLeftThisWeek(rules);
  // Rules and lengths count what readers see: a tag counts as the name (ADR-052).
  const shown = visibleText(text);
  const problem = ownPostProblem(shown, rules);
  const busy = write.isPending;
  const altTooLong = photos.some((p) => [...p.alt.trim()].length > limits.altMax);
  const tooManyMessage = tooManyPhotosMessage(photos.length, limits.max);
  const tooManyPhotos = tooManyMessage !== null;
  // Only a category the picker lists: a code restored from the draft may have been retired, or the list not loaded.
  const categories = useAmplifyCategories();
  const categoryOffered = categories.data?.some((c) => c.code === category) ?? false;
  const canPost = problem === null && categoryOffered && left !== 0 && !busy && !altTooLong && !tooManyPhotos;
  const length = postLength(shown);
  const person = me ? people.get(me.email.toLowerCase()) : undefined;
  const name = person?.name || me?.displayName || "You";
  const roomForPhotos = Math.max(0, limits.max - photos.length);

  const resetInput = () => {
    if (fileInput.current) fileInput.current.value = "";
  };

  const removePhoto = (key: string) => {
    const gone = photosRef.current.find((p) => p.key === key);
    release(gone?.url ?? null);
    keepPhotos(photosRef.current.filter((p) => p.key !== key));
    setPhotoError(null);
  };

  const setAlt = (key: string, alt: string) =>
    keepPhotos(photosRef.current.map((p) => (p.key === key ? { ...p, alt } : p)));

  // A new draft gets a new request id; a retry of the same draft keeps it.
  // Close keeps the draft (text, tags and photos); Discard and a successful post clear it.
  const close = () => {
    setTouched(false);
    setPhotoError(null);
    setShowSupport(false);
    onClose();
  };
  const discard = () => {
    setText("");
    setCategory("");
    photosRef.current.forEach((p) => release(p.url));
    keepPhotos([]);
    resetInput();
    setRequestId(crypto.randomUUID());
    close();
  };
  const hasDraft = text.trim() !== "" || photos.length > 0;

  // Adds the chosen files in order while there is room; the first one that can't be used says why.
  const choose = (files: FileList | null | undefined) => {
    const chosen = files ? Array.from(files) : [];
    resetInput();
    if (chosen.length === 0) return;
    const added: DraftPhoto[] = [];
    let why: string | null = null;
    for (const file of chosen) {
      if (photosRef.current.length + added.length >= limits.max) {
        why = limits.max === 1 ? "You can add 1 photo to a post." : `You can add up to ${limits.max} photos to a post.`;
        break;
      }
      const problemWithFile = photoProblem(file, limits);
      if (problemWithFile) {
        why = why ?? problemWithFile;
        continue;
      }
      added.push({ key: crypto.randomUUID(), file, url: previewOf(file), alt: "" });
    }
    setPhotoError(why);
    if (added.length) keepPhotos([...photosRef.current, ...added]);
  };

  const post = () => {
    if (!canPost) return;
    write.mutate(
      {
        text: text.trim(),
        requestId,
        categoryCode: category,
        ...(photos.length
          ? {
              photoRules: { types: limits.types, maxBytes: limits.maxBytes },
              photos: photos.map((p) => {
                const alt = p.alt.trim();
                return { file: p.file, ...(alt ? { altText: alt } : {}) };
              }),
            }
          : {}),
      },
      { onSuccess: discard },
    );
  };

  const chips: string[] = [];
  if (rules.minLength > 0) chips.push(`At least ${rules.minLength} characters`);
  if (rules.requiredText) chips.push(`Include ${rules.requiredText}`);
  if (left !== null) chips.push(`${left} of ${rules.weeklyLimit} posts left this week`);

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : close}
      maxWidth="sm"
      fullWidth
      slotProps={{ paper: { sx: { ...dialogPaperSx, ...amplifyRadiusSx } } }}
    >
      <ClosableDialogTitle onClose={close} disabled={busy}>
        Write a post
      </ClosableDialogTitle>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Avatar src={person?.photoUrl ?? undefined} alt="" sx={{ width: 48, height: 48 }}>
              {initials(name)}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700 }} noWrap>
                {name}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                Post to LinkedIn ·{" "}
                <Tooltip title={ALWAYS_PUBLIC_NOTE}>
                  <Box component="span" tabIndex={0} sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
                    <GlobeIcon size={12} aria-hidden="true" /> Anyone
                  </Box>
                </Tooltip>
              </Typography>
            </Box>
          </Box>

          <MentionTextField
            value={text}
            onChange={setText}
            onBlur={() => setTouched(true)}
            label="Your post"
            required
            maxTags={rules.maxMentions ?? MENTION_MAX}
            placeholder="What do you want to talk about?"
            variant="bare"
            fontSize={17}
            minRows={4}
            maxRows={16}
            disabled={busy}
            error={touched && problem !== null}
            describedBy="own-post-text-help"
          />

          {photos.length > 0 && (
            <Box
              component="ul"
              aria-label="Photos"
              sx={{
                listStyle: "none",
                p: 0,
                m: 0,
                display: "grid",
                gap: 1.5,
                gridTemplateColumns: photos.length === 1 ? "1fr" : { xs: "1fr 1fr", sm: "repeat(3, 1fr)" },
              }}
            >
              {photos.map((p, i) => {
                const label = photos.length === 1 ? "photo" : `photo ${i + 1}`;
                const tooLong = [...p.alt.trim()].length > limits.altMax;
                return (
                  <Box component="li" key={p.key} sx={{ display: "flex", flexDirection: "column", gap: 0.75, minWidth: 0 }}>
                    <Box
                      sx={{
                        position: "relative",
                        borderRadius: 2,
                        overflow: "hidden",
                        border: "1px solid",
                        borderColor: "divider",
                        bgcolor: "action.hover",
                        minHeight: 64,
                      }}
                    >
                      {p.url ? (
                        <Box
                          component="img"
                          src={p.url}
                          alt={p.alt.trim() || `Your ${label}`}
                          sx={
                            photos.length === 1
                              ? { display: "block", width: "100%", maxHeight: 320, objectFit: "contain" }
                              : { display: "block", width: "100%", aspectRatio: "1 / 1", objectFit: "cover" }
                          }
                        />
                      ) : (
                        <Typography variant="body2" sx={{ p: 2, overflowWrap: "anywhere" }}>
                          {p.file.name}
                        </Typography>
                      )}
                      <IconButton
                        aria-label={`Remove ${label}`}
                        onClick={() => removePhoto(p.key)}
                        disabled={busy}
                        size="small"
                        sx={{ position: "absolute", top: 6, right: 6, bgcolor: "background.paper", "&:hover": { bgcolor: "background.paper" } }}
                      >
                        <XIcon size={16} />
                      </IconButton>
                    </Box>
                    <TextField
                      size="small"
                      label={photos.length === 1 ? "Add alt text" : `Alt text ${i + 1}`}
                      value={p.alt}
                      onChange={(e) => setAlt(p.key, e.target.value)}
                      disabled={busy}
                      error={tooLong}
                      helperText={
                        tooLong
                          ? `At most ${limits.altMax} characters.`
                          : photos.length === 1
                            ? "Describe the photo for people who can't see it."
                            : undefined
                      }
                      fullWidth
                    />
                  </Box>
                );
              })}
            </Box>
          )}

          {(tooManyMessage ?? photoError) && (
            <Typography variant="body2" color="error" role="alert">
              {tooManyMessage ?? photoError}
            </Typography>
          )}

          <Box id="own-post-text-help" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2 }}>
            {touched && problem ? (
              <Typography variant="body2" color="error">
                {problem}
              </Typography>
            ) : (
              <Typography variant="caption" color="text.secondary">
                {HASHTAG_HINT}
              </Typography>
            )}
            <Typography
              variant="caption"
              color={length > rules.maxLength ? "error" : "text.secondary"}
              sx={{ flexShrink: 0 }}
              aria-label={`${length} of ${rules.maxLength} characters`}
            >
              {length} / {rules.maxLength}
            </Typography>
          </Box>

          <Box>
            <Typography id="own-post-category-label" variant="body2" sx={{ fontWeight: 700, mb: 0.75 }}>
              {CATEGORY_QUESTION}
            </Typography>
            <CategoryPicker value={category} onChange={setCategory} disabled={busy} />
          </Box>

          {chips.length > 0 && (
            <Box component="ul" aria-label="Post rules" sx={{ listStyle: "none", p: 0, m: 0, display: "flex", flexWrap: "wrap", gap: 0.75 }}>
              {chips.map((c) => (
                <Box component="li" key={c}>
                  <Chip size="small" variant="outlined" label={c} color={left === 0 && c.includes("left") ? "error" : "default"} />
                </Box>
              ))}
            </Box>
          )}

          <Box>
            <Button
              size="small"
              color="inherit"
              startIcon={<InfoIcon size={16} />}
              onClick={() => setShowSupport((v) => !v)}
              aria-expanded={showSupport}
              aria-controls="own-post-support"
              sx={{ px: 0.5, color: "text.secondary" }}
            >
              What you can post
            </Button>
            <Collapse in={showSupport} unmountOnExit>
              <Box
                id="own-post-support"
                sx={{ mt: 1, p: 1.5, borderRadius: 2, bgcolor: "action.hover", display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}
              >
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    You can post
                  </Typography>
                  <Box component="ul" aria-label="Supported" sx={{ listStyle: "none", p: 0, m: 0, display: "grid", gap: 0.5 }}>
                    {support.supported.map((line) => (
                      <Box component="li" key={line} sx={{ display: "flex", gap: 0.75, alignItems: "flex-start" }}>
                        <Box component="span" sx={{ color: "success.main", display: "inline-flex", mt: 0.25 }}>
                          <CheckIcon size={14} aria-hidden="true" />
                        </Box>
                        <Typography variant="body2">{line}</Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
                <Box>
                  <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                    Not yet
                  </Typography>
                  <Box component="ul" aria-label="Not supported yet" sx={{ listStyle: "none", p: 0, m: 0, display: "grid", gap: 0.5 }}>
                    {support.notYet.map((line) => (
                      <Box component="li" key={line} sx={{ display: "flex", gap: 0.75, alignItems: "flex-start" }}>
                        <Box component="span" sx={{ color: "text.disabled", display: "inline-flex", mt: 0.25 }}>
                          <XIcon size={14} aria-hidden="true" />
                        </Box>
                        <Typography variant="body2" color="text.secondary">
                          {line}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Box>
              </Box>
            </Collapse>
          </Box>

          <Typography variant="body2" color="text.secondary">
            {POSTS_AS_YOU_NOTE} You get{" "}
            <Box component="strong" sx={{ color: "text.primary" }}>
              +{awards.approved}
            </Box>{" "}
            once it&apos;s posted; the points show in{" "}
            {busy ? (
              "My points & Coins"
            ) : (
              <Link component={RouterLink} to={AMPLIFY_MY_POINTS_PATH} onClick={close}>
                My points &amp; Coins
              </Link>
            )}
            .
          </Typography>
        </Box>
        {hasDraft && (
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            {DRAFT_KEPT_NOTE}
          </Typography>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.5, gap: 1, justifyContent: "space-between", borderTop: "1px solid", borderColor: "divider", pt: 1.5 }}>
        <Box>
          <input
            ref={fileInput}
            type="file"
            accept={limits.types.join(",")}
            multiple={limits.max > 1}
            hidden
            data-testid="own-post-photo-input"
            onChange={(e) => choose(e.target.files)}
          />
          {/* Photos off (max 0): no Add a photo; photos already attached stay listed so they can be removed. */}
          {limits.max > 0 && (
            <Tooltip
              title={
                roomForPhotos === 0
                  ? `${limits.max} of ${limits.max} photos added`
                  : `${limits.max === 1 ? "1 photo" : `Up to ${limits.max} photos`} (${typeNames(limits.types)}, up to ${megabytes(limits.maxBytes)} each)`
              }
            >
              <span>
                <Button
                  color="inherit"
                  startIcon={<ImageIcon size={18} />}
                  onClick={() => fileInput.current?.click()}
                  disabled={busy || roomForPhotos === 0}
                >
                  {photos.length > 0 && limits.max > 1 ? `Add a photo (${photos.length}/${limits.max})` : "Add a photo"}
                </Button>
              </span>
            </Tooltip>
          )}
        </Box>
        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
          {hasDraft && (
            <Button onClick={discard} disabled={busy} color="error">
              Discard draft
            </Button>
          )}
          <Button onClick={close} disabled={busy} color="inherit">
            {hasDraft ? "Keep as draft" : "Cancel"}
          </Button>
          <Button variant="contained" onClick={post} disabled={!canPost} sx={{ borderRadius: 999, px: 3 }}>
            {busy ? "Posting…" : "Post"}
          </Button>
        </Box>
      </DialogActions>
    </Dialog>
  );
}
