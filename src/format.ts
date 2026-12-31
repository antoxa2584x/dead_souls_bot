import type { PersonRow } from './db/queries.js';

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function displayName(p: Partial<PersonRow> & { user_id?: number }): string {
  if (p.username) return `@${p.username}`;
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
  if (name) return name;
  return p.user_id ? `user ${p.user_id}` : 'unknown';
}

/** Truncate to `max` display columns so monospace tables stay aligned. */
export function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}

export function padEnd(s: string, width: number): string {
  return s.length >= width ? s : s + ' '.repeat(width - s.length);
}

export function padStart(s: string, width: number): string {
  return s.length >= width ? s : ' '.repeat(width - s.length) + s;
}

const BLOCKS = ['', '▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];

/** Sparkline over a series of counts. */
export function sparkline(values: number[]): string {
  const max = Math.max(...values, 0);
  if (max === 0) return '·'.repeat(values.length);
  return values
    .map((v) => {
      if (v === 0) return '·';
      const idx = Math.max(1, Math.round((v / max) * (BLOCKS.length - 1)));
      return BLOCKS[idx];
    })
    .join('');
}

/**
 * Horizontal bar of fixed width, proportional to `value / max`.
 *
 * A bar only fills completely when the value actually reaches the target —
 * otherwise rounding makes 96% look finished. The same applies at the bottom:
 * any progress at all shows at least one block.
 */
export function bar(value: number, max: number, width = 12): string {
  if (max <= 0) return '█'.repeat(width);
  if (value >= max) return '█'.repeat(width);

  let filled = Math.round((value / max) * width);
  if (filled >= width) filled = width - 1;
  if (filled === 0 && value > 0) filled = 1;

  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

/** Wrap pre-aligned text in a Telegram <pre> block. Still used where rich messages can't go. */
export function codeBlock(lines: string[]): string {
  return `<pre>${escapeHtml(lines.join('\n'))}</pre>`;
}

export type Align = 'left' | 'center' | 'right';

export interface TableSpec {
  head?: string[];
  rows: string[][];
  /** Per-column alignment; columns without an entry use the client default. */
  align?: Align[];
  caption?: string;
}

/**
 * A native Telegram table for rich messages. Cells are plain text and get
 * escaped here, so callers never hand-build markup for them.
 */
export function richTable({ head, rows, align = [], caption }: TableSpec): string {
  const cell = (tag: 'th' | 'td', text: string, i: number) => {
    const a = align[i];
    return `<${tag}${a ? ` align="${a}"` : ''}>${escapeHtml(text)}</${tag}>`;
  };
  const tr = (tag: 'th' | 'td', cells: string[]) =>
    `<tr>${cells.map((text, i) => cell(tag, text, i)).join('')}</tr>`;

  return [
    '<table bordered striped>',
    caption ? `<caption>${escapeHtml(caption)}</caption>` : '',
    head ? tr('th', head) : '',
    ...rows.map((row) => tr('td', row)),
    '</table>',
  ].join('');
}

/**
 * Rich-message heading; `html` is already-formatted inline markup. Titles in
 * the dictionaries carry <b> for plain-HTML use, which a heading makes redundant.
 */
export function heading(html: string, level = 3): string {
  return `<h${level}>${html.replace(/<\/?b>/g, '')}</h${level}>`;
}

/** Bulleted list of already-formatted inline items. */
export function list(items: string[]): string {
  return `<ul>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
}

/** Collapsed block; `body` is rich content (tables, lists, paragraphs). */
export function details(summary: string, body: string): string {
  return `<details><summary>${summary}</summary>${body}</details>`;
}

/**
 * Assemble a rich-message HTML body. Rich HTML is block-based, so loose
 * inline lines are wrapped in paragraphs while blocks pass through untouched.
 * Empty strings are dropped — spacing comes from the blocks themselves.
 */
export function richDoc(parts: string[]): string {
  return parts
    .filter(Boolean)
    .map((part) =>
      /^<(table|pre|p|h\d|hr|ul|ol|details|blockquote)\b/.test(part) ? part : `<p>${part}</p>`,
    )
    .join('');
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
