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

// The documents a template asks new joiners for: one row per document, in the
// order they upload them. Rows are renamed in place, removed, added at the
// end, and moved by their handle (by mouse or keyboard).

import { useState } from "react";
import { Box, Button, IconButton, Stack, TextField, Tooltip, Typography } from "@wso2/oxygen-ui";
import { GripVerticalIcon, PlusIcon, TrashIcon } from "@wso2/oxygen-ui-icons-react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MAX_REQUIRED_DOCUMENTS, TOO_MANY_REQUIRED_DOCUMENTS, requiredDocumentProblems } from "./templateBody";

interface RowProps {
  id: number;
  index: number;
  name: string;
  problem: string | null;
  focus: boolean;
  disabled: boolean;
  onRename: (name: string) => void;
  onRemove: () => void;
}

function Row({ id, index, name, problem, focus, disabled, onRename, onRemove }: RowProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const label = name.trim() || `document ${index + 1}`;
  return (
    <Box
      ref={setNodeRef}
      role="listitem"
      sx={{
        display: "flex",
        alignItems: "flex-start",
        gap: 1,
        position: "relative",
        zIndex: isDragging ? 2 : 0,
        bgcolor: "background.paper",
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    >
      <Box
        component="button"
        type="button"
        aria-label={`Move ${label}`}
        disabled={disabled}
        {...attributes}
        {...listeners}
        sx={{
          display: "grid",
          placeItems: "center",
          mt: 1,
          p: 0.5,
          border: 0,
          bgcolor: "transparent",
          color: "text.secondary",
          cursor: disabled ? "default" : "grab",
          touchAction: "none",
          borderRadius: 1,
          "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main" },
        }}
      >
        <GripVerticalIcon size={18} aria-hidden />
      </Box>
      <TextField
        size="small"
        fullWidth
        value={name}
        disabled={disabled}
        autoFocus={focus}
        error={problem !== null}
        helperText={problem ?? undefined}
        onChange={(e) => onRename(e.target.value)}
        slotProps={{ htmlInput: { "aria-label": `Required document ${index + 1}` } }}
      />
      <Tooltip title="Remove">
        <span>
          <IconButton aria-label={`Remove ${label}`} disabled={disabled} onClick={onRemove} sx={{ mt: 0.25 }}>
            <TrashIcon size={18} />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
}

export default function RequiredDocumentsField({
  value,
  onChange,
  disabled = false,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  // A stable id for each row, held beside the names, so a row keeps its text
  // box (and its caret) when the rows around it move or go.
  const [ids, setIds] = useState<number[]>(() => value.map((_, i) => i));
  const [nextId, setNextId] = useState(value.length);
  // The row added last, which takes the cursor.
  const [added, setAdded] = useState<number | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // A list replaced from outside gets fresh ids. (The page remounts the field
  // on Reload, so this is only a safeguard.)
  if (ids.length !== value.length) {
    setIds(value.map((_, i) => nextId + i));
    setNextId(nextId + value.length);
  }
  const rows = ids.length === value.length ? ids : value.map((_, i) => nextId + i);
  const problems = requiredDocumentProblems(value);
  const full = value.length >= MAX_REQUIRED_DOCUMENTS;

  const change = (names: string[], rowIds: number[]) => {
    setIds(rowIds);
    onChange(names);
  };

  const add = () => {
    setNextId(nextId + 1);
    setAdded(nextId);
    change([...value, ""], [...rows, nextId]);
  };

  const onDragEnd = (event: DragEndEvent) => {
    if (!event.over) return;
    const from = rows.indexOf(Number(event.active.id));
    const to = rows.indexOf(Number(event.over.id));
    if (from < 0 || to < 0 || from === to) return;
    change(arrayMove(value, from, to), arrayMove(rows, from, to));
  };

  return (
    <Box>
      <Typography variant="subtitle2" component="h3">
        Required documents
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        New joiners upload one file for each, in this order.
      </Typography>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={rows} strategy={verticalListSortingStrategy}>
          <Stack role="list" aria-label="Required documents" spacing={1}>
            {value.map((name, index) => (
              <Row
                key={rows[index]}
                id={rows[index]}
                index={index}
                name={name}
                problem={problems[index]}
                focus={rows[index] === added}
                disabled={disabled}
                onRename={(next) => change(value.map((n, i) => (i === index ? next : n)), rows)}
                onRemove={() =>
                  change(
                    value.filter((_, i) => i !== index),
                    rows.filter((_, i) => i !== index),
                  )
                }
              />
            ))}
          </Stack>
        </SortableContext>
      </DndContext>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", mt: 1 }}>
        <Button size="small" startIcon={<PlusIcon size={16} />} disabled={disabled || full} onClick={add}>
          Add document
        </Button>
        {full && (
          <Typography variant="caption" color="text.secondary">
            {TOO_MANY_REQUIRED_DOCUMENTS}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
