import type { MouseEvent } from "react";

/**
 * True for an unmodified primary-button click. Modified clicks (new tab/window,
 * download, etc.) must be left to the browser's default link behaviour.
 */
export function isPlainLeftClick(e: MouseEvent): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}
