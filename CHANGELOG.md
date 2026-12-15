# CitationsTweaked changelog

| Version | Changes |
| --- | --- |
| 0.6.1 | Fixed a plugin startup failure when Obsidian uses native JavaScript classes. |
| 0.6.0 | Added metadata refresh for existing literature notes, preserving the note body and unrelated properties. Renamed the fork CitationsTweaked. |
| 0.5.0 | Added author lists, Zotero tags, item types, publication and preprint details, and YAML-safe template values. |
| 0.4.5 | Original [Citations](https://github.com/hans/obsidian-citation-plugin) version this fork started from. |

## 0.6.1 compatibility

The build now targets ES2015 instead of ES5 so the plugin can extend
Obsidian's native Plugin class. A regression test checks that the compiled
plugin can be instantiated. The manifest now lists Obsidian 0.15.9 as the
minimum, matching the compatibility table used since 0.4.5.
