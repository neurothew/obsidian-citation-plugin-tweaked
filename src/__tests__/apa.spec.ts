import { apaGroup, apaLink, orderedReferences } from '../apa';
import { copyAsLatexText } from '../latex';

const smith = { id: 'Smith2020', author: [{ family: 'Smith' }], year: 2020 };
const jones = { id: 'Jones2021', author: [{ family: 'Jones' }], year: 2021 };

test('groups separate wiki links into one citep in the displayed order', () => {
  const picks = [smith, jones];
  const sorted = orderedReferences(picks, 'alphabetical');
  const group = apaGroup(
    sorted,
    sorted.map((entry) => entry.id),
  );
  expect(group).toBe('([[Jones2021|Jones, 2021]]; [[Smith2020|Smith, 2020]])');
  expect(copyAsLatexText(group, (key) => key)).toBe(
    '\\citep{Jones2021,Smith2020}',
  );
  const original = orderedReferences(picks, 'selection');
  expect(
    copyAsLatexText(
      apaGroup(
        original,
        original.map((entry) => entry.id),
      ),
      (key) => key,
    ),
  ).toBe('\\citep{Smith2020,Jones2021}');
});

test('sorts matching authors by year and preserves the single-paper alias', () => {
  const earlier = { ...smith, id: 'Smith2017', year: 2017 };
  expect(orderedReferences([smith, earlier], 'alphabetical')).toEqual([
    earlier,
    smith,
  ]);
  expect(apaGroup([smith], ['Papers/Smith2020'])).toBe(
    '[[Papers/Smith2020|(Smith, 2020)]]',
  );
});

test.each([
  [['Smith'], '(Smith, 2012)', 'Smith (2012)'],
  [['Smith', 'Jones'], '(Smith & Jones, 2012)', 'Smith and Jones (2012)'],
  [
    ['Piantadosi', 'Tily', 'Gibson'],
    '(Piantadosi et al., 2012)',
    'Piantadosi et al. (2012)',
  ],
] as [string[], string, string][])(
  'formats and exports %j',
  (names, parenthetical, narrative) => {
    const entry = {
      id: 'Key',
      year: 2012,
      author: names.map((family) => ({ family })),
    };
    const p = apaLink('Papers/Key', entry, 'parenthetical');
    const t = apaLink('Papers/Key', entry, 'narrative');
    expect(p).toBe('[[Papers/Key|' + parenthetical + ']]');
    expect(t).toBe('[[Papers/Key|' + narrative + ']]');
    const resolve = (target: string) =>
      target === 'Papers/Key' ? 'Key' : null;
    expect(copyAsLatexText(t + ' argued this ' + p + '.', resolve)).toBe(
      '\\citet{Key} argued this \\citep{Key}.',
    );
    expect(copyAsLatexText(p, resolve, 'citet')).toBe('\\citet{Key}');
    expect(copyAsLatexText(t, resolve, 'citep')).toBe('\\citep{Key}');
  },
);

test('supports organizations, missing dates, name particles and missing authors', () => {
  const entry: Parameters<typeof apaLink>[1] = {
    id: 'Key',
    year: undefined,
    title: 'Study',
  };
  const link = apaLink(
    'Key',
    { ...entry, author: [{ literal: 'WHO' }] },
    'parenthetical',
  );
  expect(link).toBe('[[Key|(WHO, n.d.)]]');
  expect(copyAsLatexText(link, (name) => name)).toBe('\\citep{Key}');
  expect(
    apaLink(
      'Key',
      {
        ...entry,
        author: [{ family: 'Meer', 'non-dropping-particle': 'van der' }],
      },
      'narrative',
    ),
  ).toBe('[[Key|van der Meer (n.d.)]]');
  expect(apaLink('Key', entry, 'narrative')).toBe('[[Key|Study (n.d.)]]');
});
