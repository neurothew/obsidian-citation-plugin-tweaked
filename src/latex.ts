export type CitationStyle = 'auto' | 'citet' | 'citep';

const wikiLink = /\[\[([^\]\n|#]+)(?:\|([^\]\n]*))?\]\]/;
const group = String.raw`\([ \t]*${wikiLink.source}(?:[ \t]*[,;][ \t]*${wikiLink.source})*[ \t]*\)`;
// Consume code, embeds and escaped links before matching citation links.
const tokens = new RegExp(
  [
    '(`+)[\\s\\S]*?\\1',
    '~{3,}[\\s\\S]*?~{3,}',
    String.raw`[!\\]${wikiLink.source}`,
    group,
    wikiLink.source,
  ].join('|'),
  'g',
);

export function copyAsLatexText(
  text: string,
  resolve: (target: string) => string | null,
  style: CitationStyle = 'auto',
): string {
  return text.replace(tokens, (token) => {
    const parenthetical = token.startsWith('(');
    if (!parenthetical && !token.startsWith('[[')) return token;

    const links = token.match(new RegExp(wikiLink.source, 'g'));
    const keys = links.map((link) => resolve(wikiLink.exec(link)[1].trim()));
    if (keys.some((key) => !key || /[\s{},]/.test(key))) return token;

    const alias = wikiLink.exec(links[0])[2]?.trim() ?? '';
    const useCitep =
      parenthetical || /^\(.+, (?:\d{4}[a-z]?|n\.d\.)\)$/.test(alias);
    const command = style === 'auto' ? (useCitep ? 'citep' : 'citet') : style;
    return `\\${command}{${keys.join(',')}}`;
  });
}
