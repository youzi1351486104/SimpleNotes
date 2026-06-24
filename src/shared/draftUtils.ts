import type { DraftMeta } from './types';

const DEFAULT_TITLE = '未命名草稿';
const WINDOWS_FORBIDDEN = /[<>:"/\\|?*\u0000-\u001f]/g;

function stripMarkdownMarks(line: string): string {
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*+]\s+/, '')
    .replace(/^>\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^\[[ xX]\]\s+/, '')
    .trim();
}

export function deriveDraftTitle(content: string): string {
  const firstLine = content
    .split(/\r?\n/)
    .map(stripMarkdownMarks)
    .find((line) => line.length > 0);

  return firstLine ? firstLine.slice(0, 60) : DEFAULT_TITLE;
}

export function previewDraft(content: string): string {
  const lines = content
    .split(/\r?\n/)
    .map(stripMarkdownMarks)
    .filter((line) => line.length > 0);

  const [, second] = lines;
  return (second ?? lines[0] ?? '').slice(0, 90);
}

export function sanitizeFilePart(value: string): string {
  const sanitized = value.replace(WINDOWS_FORBIDDEN, ' ').replace(/\s+/g, ' ').trim();
  return sanitized.length > 0 ? sanitized : DEFAULT_TITLE;
}

export function sortDraftsForList(drafts: DraftMeta[]): DraftMeta[] {
  return [...drafts].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
}
