import { copyAsLatexText } from '../latex';

const key = 'Piantadosi2012CommunicativeFunctionAmbiguity';
const resolve = (name: string) =>
  name === 'Papers/A.md' ? 'A' : [key, 'A', 'B'].includes(name) ? name : null;

test('copies narrative and grouped parenthetical citations in one passage', () => {
  expect(
    copyAsLatexText(
      '[[' + key + ']] argued that…\n([[Papers/A.md|paper]]; [[B]]).',
      resolve,
    ),
  ).toBe('\\citet{' + key + '} argued that…\n\\citep{A,B}.');
});

test('allows either style to be forced', () => {
  expect(copyAsLatexText('[[A]]', resolve, 'citep')).toBe('\\citep{A}');
  expect(copyAsLatexText('([[B]])', resolve, 'citet')).toBe('\\citet{B}');
});

test('leaves other links, mixed groups, code and embeds alone', () => {
  const text =
    '[[notes]] ([[notes]], [[B]]) ![[A]] \\[[A]] [[A#section]] `[[A]]`\n~~~\n[[B]]\n~~~';
  expect(copyAsLatexText(text, resolve)).toBe(text);
});
