// Convert selected prose locally, without rendering embeds or loading the bibliography.
export function copyAsPlainText(selection: string): string {
  // Protect literal content from subsequent Markdown replacements.
  const literals: string[] = [];
  let marker = '\uE000';
  while (selection.includes(marker)) marker += '\uE000';
  const keep = (value: string) => marker + (literals.push(value) - 1) + marker;
  const token = new RegExp(marker + '(\\d+)' + marker, 'g');
  const restore = (_: string, index: string) => literals[Number(index)];

  return selection
    .replace(
      /^ {0,3}(\x60{3,}|~{3,})[^\n]*\n([\s\S]*?)^ {0,3}\1[ \t]*\r?$/gm,
      (_, fence, body: string) => keep(body.replace(/\r?\n$/, '')),
    )
    .replace(/(\x60+)([^\n]*?)\1|\\([\\*_[\]~])/g, (_, ticks, code, escaped) =>
      keep(escaped ?? code),
    )
    .replace(
      /!?\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/g,
      (_, target: string, alias: string) => {
        const name = target.split('/').pop().replace(/\.md$/i, '');
        return keep((alias || name).replace(token, restore));
      },
    )
    .replace(/!?\[([^\]\n]*)\]\((?:[^()\n]|\([^()\n]*\))*\)/g, '$1')
    .replace(/^(?: {0,3}>[ \t]?)+/gm, '')
    .replace(/^ {0,3}#{1,6}[ \t]+/gm, '')
    .replace(/^([ \t]*)[-+*][ \t]+/gm, '$1• ')
    .replace(/(\*\*|~~|==)(?=\S)([^\n]*?\S)\1/g, '$2')
    .replace(/(^|[^\w])(__|_|\*)(?=\S)([^\n]*?\S)\2(?!\w)/gm, '$1$3')
    .replace(token, restore);
}
