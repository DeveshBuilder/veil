import type { DetectedEntity } from '../engine/types.ts';

export interface HighlightSegment {
  key: string;
  text: string;
  entity?: DetectedEntity;
}

/** Format a byte count into human-readable B, KB, or MB units. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Trigger a client-side file download from an in-memory string using Blob. */
export function downloadBlob(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Infer supported export format from an uploaded filename. */
export function getExtensionFromFileName(
  name: string
): 'txt' | 'csv' | 'log' | 'json' {
  const lower = name.toLowerCase();
  if (lower.endsWith('.csv')) return 'csv';
  if (lower.endsWith('.log')) return 'log';
  if (lower.endsWith('.json')) return 'json';
  return 'txt';
}

/** Build highlighted text segments for the Original Input diff pane. */
export function buildOriginalSegments(
  sliceText: string,
  sliceStartOffset: number,
  entities: DetectedEntity[]
): HighlightSegment[] {
  const sliceEndOffset = sliceStartOffset + sliceText.length;
  const segments: HighlightSegment[] = [];
  let cursor = sliceStartOffset;

  for (const ent of entities) {
    if (ent.end <= sliceStartOffset) continue;
    if (ent.start >= sliceEndOffset) break;

    const clampedStart = Math.max(ent.start, sliceStartOffset);
    const clampedEnd = Math.min(ent.end, sliceEndOffset);

    if (clampedStart > cursor) {
      segments.push({
        key: `p-${cursor}`,
        text: sliceText.slice(
          cursor - sliceStartOffset,
          clampedStart - sliceStartOffset
        ),
      });
    }

    segments.push({
      key: `e-${ent.id}`,
      text: sliceText.slice(
        clampedStart - sliceStartOffset,
        clampedEnd - sliceStartOffset
      ),
      entity: ent,
    });
    cursor = clampedEnd;
  }

  if (cursor < sliceEndOffset) {
    segments.push({
      key: `p-end-${cursor}`,
      text: sliceText.slice(cursor - sliceStartOffset),
    });
  }

  return segments;
}

/** Build highlighted replacement segments for the Sanitized Output diff pane. */
export function buildSanitizedSegments(
  sourceText: string,
  sliceStartOffset: number,
  sliceEndOffset: number,
  entities: DetectedEntity[]
): HighlightSegment[] {
  const segments: HighlightSegment[] = [];
  let cursor = sliceStartOffset;

  for (const ent of entities) {
    if (ent.end <= sliceStartOffset) continue;
    if (ent.start >= sliceEndOffset) break;

    const clampedStart = Math.max(ent.start, sliceStartOffset);
    const clampedEnd = Math.min(ent.end, sliceEndOffset);

    if (clampedStart > cursor) {
      segments.push({
        key: `sp-${cursor}`,
        text: sourceText.slice(cursor, clampedStart),
      });
    }

    segments.push({
      key: `se-${ent.id}`,
      text: ent.replacement,
      entity: ent,
    });
    cursor = clampedEnd;
  }

  if (cursor < sliceEndOffset) {
    segments.push({
      key: `sp-end-${cursor}`,
      text: sourceText.slice(cursor, sliceEndOffset),
    });
  }

  return segments;
}
