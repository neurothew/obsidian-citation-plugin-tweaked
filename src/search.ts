import type { Entry } from './types';

type Reference = Pick<
  Entry,
  'id' | 'author' | 'authorString' | 'title' | 'year'
>;
const separators = /[^\p{L}\p{N}]+/gu;
const fold = (value: string) =>
  String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
const words = (value: string) => fold(value).split(separators).filter(Boolean);

function indexEntry<T extends Reference>(item: T) {
  const authors = item.author ?? [];
  const surnames = authors.map((a) => words(a.family || a.literal || ''));
  const families = surnames.flat();
  const names = words(item.authorString || '').concat(families);
  const title = words(item.title || '');
  return {
    item,
    key: fold(String(item.id)),
    year: String(item.year || ''),
    first: surnames[0] || [],
    families,
    names: [...new Set(names)],
    title,
  };
}

type Row = ReturnType<typeof indexEntry>;

// One insertion, deletion, substitution or adjacent transposition.
function near(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) {
    return a.length > b.length
      ? a.slice(i + 1) === b.slice(i)
      : b.slice(i + 1) === a.slice(i);
  }
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] &&
      a[i + 1] === b[i] &&
      a.slice(i + 2) === b.slice(i + 2))
  );
}

function weight(row: Row, term: string, fuzzy: boolean): number {
  if (row.year === term) return 70;
  if (row.first.includes(term)) return 80;
  if (row.families.includes(term)) return 60;
  if (row.title.includes(term)) return 45;
  if (row.names.includes(term)) return 40;
  if (row.first.some((w) => w.startsWith(term))) return 35;
  if (row.key.startsWith(term)) return 34;
  if (row.names.some((w) => w.includes(term))) return 30;
  if (row.title.some((w) => w.includes(term))) return 20;
  if (row.key.includes(term)) return 15;
  if (fuzzy && term.length >= 5 && !/\d/.test(term)) {
    if (row.first.some((w) => near(w, term))) return 10;
    if (
      row.names.some((w) => near(w, term)) ||
      row.title.some((w) => near(w, term))
    )
      return 5;
  }
  return 0;
}

export class ReferenceSearch<T extends Reference> {
  private rows: Array<Row & { item: T }>;

  constructor(entries: T[]) {
    this.rows = entries.map((item) => indexEntry(item));
  }

  search(query: string, limit = 50) {
    const raw = query.trim().replace(/^@/, '');
    const key = fold(raw);
    const terms = [...new Set(words(key))];
    const keyPrefix = /\d/.test(key) && /\p{L}/u.test(key) && !/\s/.test(key);
    const hits: { item: T; score: number }[] = [];
    if (!key)
      return this.rows.slice(0, limit).map(({ item }) => ({ item, score: 0 }));

    const collect = (fuzzy: boolean) => {
      for (const row of this.rows) {
        if (row.key === key) {
          hits.push({
            item: row.item,
            score:
              String(row.item.id) === raw
                ? Number.MAX_SAFE_INTEGER
                : Number.MAX_SAFE_INTEGER - 1,
          });
          continue;
        }
        if (!terms.length) continue;
        let score = 0;
        for (const term of terms) {
          const points = weight(row, term, fuzzy);
          if (!points) {
            score = 0;
            break;
          }
          score += points;
        }
        // Distinguish a typed citekey prefix from an ordinary surname query.
        if (score && keyPrefix && row.key.startsWith(key)) score += 90;
        if (score) hits.push({ item: row.item, score });
      }
    };
    collect(false);
    if (!hits.length && terms.some((t) => t.length >= 5 && !/\d/.test(t)))
      collect(true);
    return hits.sort((a, b) => b.score - a.score).slice(0, limit);
  }
}

// Map folded matches back to the original display text, including combining accents.
export function highlights(text: string, query: string): [number, number][] {
  const terms = words(query);
  if (!terms.length) return [];
  const ranges: [number, number][] = [];
  const normalized = fold(text);
  for (const term of terms) {
    for (
      let i = normalized.indexOf(term);
      i !== -1;
      i = normalized.indexOf(term, i + term.length)
    ) {
      ranges.push([i, i + term.length]);
    }
  }
  if (normalized.length !== text.length) {
    const offsets = [0];
    let pos = 0;
    for (const char of text) {
      pos += char.length;
      const length = fold(char).length;
      if (!length) offsets[offsets.length - 1] = pos;
      for (let i = 0; i < length; i++) offsets.push(pos);
    }
    return merge(ranges.map(([start, end]) => [offsets[start], offsets[end]]));
  }
  return merge(ranges);
}

function merge(ranges: [number, number][]) {
  const result: [number, number][] = [];
  for (const range of ranges.sort((a, b) => a[0] - b[0])) {
    const last = result[result.length - 1];
    if (last && last[1] >= range[0]) last[1] = Math.max(last[1], range[1]);
    else result.push(range);
  }
  return result;
}
