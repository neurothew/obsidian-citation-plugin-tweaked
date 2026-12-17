import type { Entry } from './types';

export type ApaStyle = 'parenthetical' | 'narrative';
export type CitationOrder = 'alphabetical' | 'selection';
type Reference = Pick<Entry, 'id' | 'author' | 'year' | 'title'>;

function authorLabel(entry: Reference, parenthetical: boolean): string {
  const names = (entry.author ?? [])
    .map(
      (author) =>
        author.literal ||
        [author['non-dropping-particle'], author.family]
          .filter(Boolean)
          .join(' ') ||
        author.given,
    )
    .filter(Boolean);
  let label = names[0] || entry.title || entry.id;
  if (names.length === 2) label = names.join(parenthetical ? ' & ' : ' and ');
  if (names.length >= 3) label += ' et al.';
  return label.replace(/[\[\]|\r\n]+/g, ' ').trim();
}

export function citationLabel(entry: Reference): string {
  return `${authorLabel(entry, true)}, ${entry.year || 'n.d.'}`;
}

export function orderedReferences<T extends Reference>(
  entries: T[],
  order: CitationOrder,
): T[] {
  if (order === 'selection') return entries.slice();
  return entries
    .slice()
    .sort(
      (a, b) =>
        authorLabel(a, true).localeCompare(authorLabel(b, true), 'en', {
          sensitivity: 'base',
        }) || (a.year || 0) - (b.year || 0),
    );
}

export function apaGroup(entries: Reference[], targets: string[]): string {
  if (entries.length === 1)
    return apaLink(targets[0], entries[0], 'parenthetical');
  const links = entries.map(
    (entry, index) => `[[${targets[index]}|${citationLabel(entry)}]]`,
  );
  return '(' + links.join('; ') + ')';
}

export function apaLink(
  target: string,
  entry: Reference,
  style: ApaStyle,
): string {
  const year = entry.year || 'n.d.';
  const alias =
    style === 'parenthetical'
      ? `(${citationLabel(entry)})`
      : `${authorLabel(entry, false)} (${year})`;
  return `[[${target}|${alias}]]`;
}
