// Run with node --expose-gc benchmark-search.js path/to/export.bib
const fs = require('fs');
const ts = require('typescript');
const { performance } = require('perf_hooks');
require.extensions['.ts'] = (module, file) => {
  const source = fs.readFileSync(file, 'utf8');
  module._compile(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2015,
      },
    }).outputText,
    file,
  );
};
const {
  loadEntries,
  EntryBibLaTeXAdapter,
  EntryCSLAdapter,
  Library,
} = require('./src/types.ts');
const path = process.argv[2];
if (!path) throw new Error('Provide a .bib or .json export path');
const json = /\.json$/i.test(path);
const Adapter = json ? EntryCSLAdapter : EntryBibLaTeXAdapter;
const raw = fs.readFileSync(path, 'utf8');
const data = loadEntries(raw, json ? 'csl-json' : 'biblatex');
const entries = Object.fromEntries(
  data.map((d) => {
    const entry = new Adapter(d);
    return [entry.id, entry];
  }),
);
global.gc?.();
const heap = process.memoryUsage().heapUsed;
const start = performance.now();
const library = new Library(entries);
const indexTime = performance.now() - start;
global.gc?.();
console.log({
  parsed: data.length,
  indexed: library.size,
  indexMs: indexTime.toFixed(1),
  heapDeltaMiB: global.gc
    ? ((process.memoryUsage().heapUsed - heap) / 1048576).toFixed(2)
    : 'use --expose-gc',
});
const search = (q) => library.searchIndex.search(q);
const p = 'Piantadosi2012CommunicativeFunctionAmbiguity';
const queries = [
  ['p'],
  ['ma'],
  ['2020'],
  ['speech'],
  ['piantadosi', p],
  ['piantadosi 2012', p],
  ['2012 piantadosi', p],
  ['piantadosi ambiguity', p],
  ['ambiguity 2012 piantadosi', p],
  ['communicative ambiguity language', p],
  ['Piantadosi2012', p],
  [p, p],
  ['pyin mauch', '6853678'],
  ['6853678', '6853678'],
  ['cortical tracking speech'],
  ['piantadsoi', p],
  ['zzzzzzzzzzzz'],
  ['speech 2012 zzzzzzzzzzzz'],
];
const samples = queries.map(() => []);
for (let round = -5; round < 50; round++) {
  for (let i = 0; i < queries.length; i++) {
    const t = performance.now();
    search(queries[i][0]);
    if (round >= 0) samples[i].push(performance.now() - t);
  }
}
function stats(times) {
  times.sort((a, b) => a - b);
  return [0.5, 0.95, 1]
    .map((q) => times[Math.ceil(q * times.length) - 1].toFixed(2))
    .join(' / ');
}
console.log('Query | hits (max 50) | expected rank | median / p95 / max ms');
queries.forEach(([q, expected], i) => {
  const hits = search(q);
  const rank = hits.findIndex((h) => h.item.id === expected) + 1;
  console.log(
    [q, hits.length, expected ? rank || 'miss' : '-', stats(samples[i])].join(
      ' | ',
    ),
  );
});
console.log('All queries:', stats(samples.flat()));
const keys = Object.keys(entries);
const subset = keys.filter((_, i) => i % Math.ceil(keys.length / 200) === 0);
console.log(
  'Exact keys ranked first:',
  subset.filter((k) => search(k)[0]?.item.id === k).length,
  '/',
  subset.length,
);

// Sample across the export without printing personal reference metadata.
function evaluate(label, makeQuery) {
  const ranks = [];
  for (const id of subset) {
    const query = makeQuery(entries[id]);
    if (!query) continue;
    ranks.push(search(query).findIndex((hit) => hit.item.id === id) + 1);
  }
  const counts = [1, 5, 50].map(
    (n) => ranks.filter((rank) => rank > 0 && rank <= n).length,
  );
  console.log(
    label,
    'eligible',
    ranks.length,
    'top 1 / 5 / 50',
    counts.join(' / '),
  );
}
evaluate('first author + year', (e) => {
  const surname = e.author?.[0]?.family;
  return surname && e.year ? surname + ' ' + e.year : '';
});
evaluate('three longest distinct title words reversed', (e) => {
  const words = [
    ...new Set((e.title || '').toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []),
  ];
  return words.length >= 3
    ? words
        .sort((a, b) => b.length - a.length)
        .slice(0, 3)
        .reverse()
        .join(' ')
    : '';
});
