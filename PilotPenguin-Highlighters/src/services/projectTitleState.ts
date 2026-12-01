// src/services/projectTitleState.ts
// Pure helpers for deciding whether a project's title should be replaced with a fresh
// AI-generated title on back-to-back analyses (Proposal 0013 / ISS-001).

import { isGenericProjectTitle } from './subtitleRefineService.ts';

export interface TitleReplaceCheckInput {
  currentTitle: string | undefined;
  defaultTitle: string;
  lastAiGeneratedTitle: string | undefined;
  videoSetChanged: boolean;
}

/**
 * Computes a deterministic signature for the ordered set of video IDs being analyzed.
 * Used to detect when a user replaced or added/removed source videos between runs.
 */
export function computeVideoSetSignature(videoIds: readonly string[]): string {
  return videoIds.map((id) => id.trim()).filter(Boolean).join('|');
}

/**
 * Returns true when analysis should replace `currentTitle` with a freshly discovered
 * or AI-synthesized title instead of keeping the existing value.
 *
 * Rules:
 * - Empty, default placeholder, or generic titles are always replaceable.
 * - A title previously auto-filled by AI (`lastAiGeneratedTitle`) is always replaceable
 *   on subsequent runs (especially back-to-back video analyses), preventing stale reuse.
 * - A custom title explicitly typed by the user is preserved unless empty/generic.
 */
export function shouldReplaceProjectTitle({
  currentTitle,
  defaultTitle,
  lastAiGeneratedTitle,
  videoSetChanged,
}: TitleReplaceCheckInput): boolean {
  const cur = (currentTitle ?? '').trim();
  if (!cur) return true;
  if (cur === defaultTitle.trim()) return true;
  if (isGenericProjectTitle(cur)) return true;

  const prevAi = (lastAiGeneratedTitle ?? '').trim();
  if (prevAi && cur === prevAi) {
    return true;
  }

  // If the user hasn't typed a distinct custom title and the video set changed while
  // no previous AI title was recorded, only empty/generic titles above replace.
  void videoSetChanged;
  return false;
}
