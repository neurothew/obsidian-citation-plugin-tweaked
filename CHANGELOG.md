# CitationsTweaked changelog

| Version | Changes |
| --- | --- |
| [0.9.0](#090) | Search by citation key or combine authors, publication years, and title words in any order. |
| [0.8.0](#080) | Copy selected prose as plain text and keep multiple selections visible in the citation picker. |
| [0.7.0](#070) | APA-style citation links, grouped references, and copying citations to LaTeX. |
| 0.6.1 | Fixed a plugin startup failure when Obsidian uses native JavaScript classes. |
| 0.6.0 | Added metadata refresh for existing literature notes, preserving the note body and unrelated properties. Renamed the fork CitationsTweaked. |
| 0.5.0 | Added author lists, Zotero tags, item types, publication and preprint details, and YAML-safe template values. |
| 0.4.5 | Original [Citations](https://github.com/hans/obsidian-citation-plugin) version this fork started from. |

## 0.9.0

### Added

- Search full or partial citation keys in every reference picker. Exact keys rank first, including when pasted with a leading `@`.
- See publication years and highlighted matches in titles, author names, years, and citation keys.
- Run `benchmark-search.js` locally to measure search speed and ranking on a bibliography.

### Changed

- Search now matches terms across fields in any order. Exact first-author surnames rank above co-author surnames and title words.
- Search ignores case and common Latin accents. When a query has no direct matches, the picker checks for single-character typos in author and title words of five or more characters without digits.
- The in-memory search index rebuilds when the bibliography loads or refreshes. No additional dependencies are required.

## 0.8.0

### Added

- Right-click a selection in the Markdown editor and choose **Copy as plain text**. The command keeps citation aliases, grouped punctuation, and paragraph breaks while removing common Markdown formatting. Links without aliases use the note name. It works without a loaded bibliography.

### Fixed

- Search results could squeeze the selected papers into a single clipped row and hide **Insert (n)**. Selections now wrap across rows and scroll independently, keeping the button visible.

## 0.7.0

### Added

- Insert narrative citation links with `Ctrl + Alt + E` and parenthetical links with `Ctrl + Shift + E`. Both commands create or reuse the linked literature note.
- Select multiple references in the parenthetical picker with Tab or the **+** button. Each paper keeps its own link. **Grouped citation order** defaults to alphabetical by author and also supports selection order.
- Right-click a selection and choose **Copy as LaTeX citations** to convert recognized links to `\citet` or `\citep` on the clipboard. A parenthesized group becomes one `\citep` command. The command palette also offers options to force either style.

### Changed

- `Ctrl + Shift + E` previously inserted a plain literature note link. **Insert plain literature note link** remains available in the command palette and can be assigned a shortcut under **Settings → Hotkeys**.

## 0.6.1 compatibility

The build now targets ES2015 instead of ES5 so the plugin can extend
Obsidian's native Plugin class. A regression test checks that the compiled
plugin can be instantiated. The manifest now lists Obsidian 0.15.9 as the
minimum, matching the compatibility table used since 0.4.5.
