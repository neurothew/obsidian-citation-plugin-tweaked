import { copyAsPlainText } from '../plain-text';

test('copies citation aliases as prose and preserves grouped punctuation', () => {
  expect(
    copyAsPlainText(
      '[[Papers/A|Smith (2020)]] argued this ([[B|Jones, 2021]]; [[C|Ma et al., 2022]]).\n[[A|(Smith, 2020)]]',
    ),
  ).toBe(
    'Smith (2020) argued this (Jones, 2021; Ma et al., 2022).\n(Smith, 2020)',
  );
});

test('keeps unaliased note names and ordinary link labels without a database', () => {
  expect(
    copyAsPlainText(
      '[[Smith2020]] [[Papers/My note.md]] [a **paper**](https://example.org/a(b))',
    ),
  ).toBe('Smith2020 My note a paper');
});

test('preserves paragraph breaks, literal code, and underscores within words', () => {
  expect(
    copyAsPlainText(
      '# **Results**\n\n> _See_ ==this== and ~~that~~.\n- item_id `[[Key]]`\n```md\n**literal**\n```',
    ),
  ).toBe('Results\n\nSee this and that.\n• item_id [[Key]]\n**literal**');
});
