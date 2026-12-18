import { ReferenceSearch, highlights } from '../search';
import { Library, EntryCSLAdapter } from '../types';

function paper(id: string, title: string, year: number, ...authors: string[]) {
  return {
    id,
    title,
    year,
    author: authors.map((family) => ({ family })),
    authorString: authors.join(', '),
  };
}

const target = paper(
  'Piantadosi2012CommunicativeFunctionAmbiguity',
  'The communicative function of ambiguity in language',
  2012,
  'Piantadosi',
  'Tily',
  'Gibson',
);
const other = paper(
  'Other',
  'Piantadosi and ambiguity',
  2021,
  'Gibson',
  'Piantadosi',
);
const search = new ReferenceSearch([
  paper('Book', 'Gibson', 2010),
  target,
  other,
  paper(
    '6853678',
    'pYIN: A fundamental frequency estimator',
    2014,
    'Mauch',
    'Dixon',
  ),
]);
const ids = (q: string) => search.search(q).map((hit) => hit.item.id);

test('ranks first author before coauthor then title', () => {
  expect(ids('Gibson')).toEqual(['Other', target.id, 'Book']);
  expect(ids('Piantadosi')[0]).toBe(target.id);
});

test('combines every keyword independently of order, spelling case and punctuation', () => {
  for (const q of [
    '2012 piantadosi',
    'Piantadosi, 2012 ambiguity',
    'ambiguity language communicative',
    'PIANTADOSI (2012)',
    '2012 2012 tily',
  ]) {
    expect(ids(q)).toEqual([target.id]);
  }
  expect(ids('2010 ambiguity')).toEqual([]);
  expect(ids('pyin mauch')).toEqual(['6853678']);
});

test('supports full, partial, numeric and punctuated citation keys', () => {
  expect(ids('@' + target.id)).toEqual([target.id]);
  expect(ids('Piantadosi2012')[0]).toBe(target.id);
  expect(ids('6853678')).toEqual(['6853678']);
  const keys = ['Smith:2024-a', 'Smith:2024', 'smith:2024'];
  const keyed = new ReferenceSearch(keys.map((k) => paper(k, '', 2024)));
  expect(keyed.search('smith:2024')[0].item.id).toBe('smith:2024');
});

test('uses single-edit fallback only without stronger results and never guesses a year', () => {
  for (const q of [
    'piantadsoi',
    'piantados',
    'piantdosi',
    'piantadose',
    'piantaddosi',
  ])
    expect(ids(q + ' 2012')).toEqual([target.id]);
  expect(ids('piantadosi 2013')).toEqual([]);
  const exact = paper('Exact', 'Piantadsoi', 2012);
  expect(
    new ReferenceSearch([exact, target])
      .search('piantadsoi')
      .map((r) => r.item.id),
  ).toEqual(['Exact']);
});

test('preserves accents in highlights and merges overlapping ranges', () => {
  expect(highlights('García', 'garcia gar')).toEqual([[0, 6]]);
  expect(highlights('Mu\u0308ller', 'muller')).toEqual([[0, 7]]);
  expect(highlights('speech and speech', 'SPEECH')).toEqual([
    [0, 6],
    [11, 17],
  ]);
  expect(ids('unknown')).toEqual([]);
});

test('rebuilding the library refreshes authorless and organization records', () => {
  const entry = new EntryCSLAdapter({
    id: 'a',
    title: '音樂',
    type: 'book',
    author: [{ literal: 'Café Society' }],
  });
  const lib = new Library({ a: entry });
  expect(lib.searchIndex.search('cafe 音樂')[0].item).toBe(entry);
  expect(new Library({}).searchIndex.search('cafe')).toEqual([]);
  expect(ids('undefined')).toEqual([]);
});

test('caps common results and preserves export order on empty queries', () => {
  const records = Array.from({ length: 75 }, (_, n) =>
    paper(String(n), 'music', 2020),
  );
  const index = new ReferenceSearch(records);
  expect(index.search('music')).toHaveLength(50);
  expect(index.search(' ', 2).map((h) => h.item.id)).toEqual(['0', '1']);
});
