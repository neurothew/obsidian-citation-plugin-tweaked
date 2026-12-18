import {
  Events,
  FileSystemAdapter,
  MarkdownSourceView,
  MarkdownView,
  Menu,
  Notice,
  normalizePath,
  Plugin,
  TFile,
} from 'obsidian';
import * as path from 'path';
import * as chokidar from 'chokidar';
import * as CodeMirror from 'codemirror';

import {
  compile as compileTemplate,
  registerHelper,
  TemplateDelegate as Template,
} from 'handlebars';


import CitationEvents from './events';
import { apaGroup, apaLink, ApaStyle } from './apa';
import { CitationStyle, copyAsLatexText } from './latex';
import { copyAsPlainText } from './plain-text';
import { refreshTemplateFrontmatter } from './frontmatter';
import {
  InsertCitationModal,
  InsertNoteLinkModal,
  ParentheticalModal,
  InsertNoteContentModal,
  OpenNoteModal,
} from './modals';
import { VaultExt } from './obsidian-extensions.d';
import { CitationSettingTab, CitationsPluginSettings } from './settings';
import {
  Entry,
  EntryData,
  EntryBibLaTeXAdapter,
  EntryCSLAdapter,
  IIndexable,
  Library,
} from './types';
import {
  DISALLOWED_FILENAME_CHARACTERS_RE,
  Notifier,
  WorkerManager,
  WorkerManagerBlocked,
} from './util';
import LoadWorker from 'web-worker:./worker';

type SelectionEditor = { getSelection(): string };

function yamlScalar(value: unknown): string {
  if (value === null || value === undefined) return '""';
  return JSON.stringify(value.toString());
}

export default class CitationPlugin extends Plugin {
  settings: CitationsPluginSettings;
  library: Library;

  // Template compilation options
  private templateSettings = {
    noEscape: true,
  };

  private loadWorker = new WorkerManager(new LoadWorker(), {
    blockingChannel: true,
  });

  events = new CitationEvents();

  loadErrorNotifier = new Notifier(
    'Unable to load citations. Please update Citations plugin settings.',
  );
  literatureNoteErrorNotifier = new Notifier(
    'Unable to access literature note. Please check that the literature note folder exists, or update the Citations plugin settings.',
  );

  get editor(): CodeMirror.Editor {
    const view = this.app.workspace.activeLeaf.view;
    if (!(view instanceof MarkdownView)) return null;

    const sourceView = view.sourceMode;
    return (sourceView as MarkdownSourceView).cmEditor;
  }

  async loadSettings(): Promise<void> {
    this.settings = new CitationsPluginSettings();

    const loadedSettings = await this.loadData();
    if (!loadedSettings) return;

    const toLoad = [
      'citationExportPath',
      'citationExportFormat',
      'citationOrder',
      'literatureNoteTitleTemplate',
      'literatureNoteFolder',
      'literatureNoteContentTemplate',
      'markdownCitationTemplate',
      'alternativeMarkdownCitationTemplate',
    ];
    toLoad.forEach((setting) => {
      if (setting in loadedSettings) {
        (this.settings as IIndexable)[setting] = loadedSettings[setting];
      }
    });
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  onload(): void {
    registerHelper('yaml', yamlScalar);
    this.loadSettings().then(() => this.init());
  }

  async init(): Promise<void> {
    if (this.settings.citationExportPath) {
      // Load library for the first time
      this.loadLibrary();

      // Set up a watcher to refresh whenever the export is updated
      try {
        // Wait until files are finished being written before going ahead with
        // the refresh -- here, we request that `change` events be accumulated
        // until nothing shows up for 500 ms
        // TODO magic number
        const watchOptions = {
          awaitWriteFinish: {
            stabilityThreshold: 500,
          },
        };

        chokidar
          .watch(
            this.resolveLibraryPath(this.settings.citationExportPath),
            watchOptions,
          )
          .on('change', () => {
            this.loadLibrary();
          });
      } catch {
        this.loadErrorNotifier.show();
      }
    } else {
      // TODO show warning?
    }

    this.addCommand({
      id: 'open-literature-note',
      name: 'Open literature note',
      hotkeys: [{ modifiers: ['Ctrl', 'Shift'], key: 'o' }],
      callback: () => {
        const modal = new OpenNoteModal(this.app, this);
        modal.open();
      },
    });

    this.addCommand({
      id: 'update-bib-data',
      name: 'Refresh citation database',
      hotkeys: [{ modifiers: ['Ctrl', 'Shift'], key: 'r' }],
      callback: () => {
        this.loadLibrary();
      },
    });

    this.addCommand({
      id: 'refresh-literature-note-metadata',
      name: 'Refresh citation metadata in the current note',
      callback: () => {
        this.refreshActiveLiteratureNoteMetadata().catch(console.error);
      },
    });

    for (const style of ['parenthetical', 'narrative'] as const) {
      this.addCommand({
        id: 'insert-apa-' + style,
        name: 'Insert APA ' + style + ' citation link',
        hotkeys: [{
          modifiers: ['Ctrl', style === 'parenthetical' ? 'Shift' : 'Alt'],
          key: 'e',
        }],
        callback: () => {
          if (style === 'parenthetical') new ParentheticalModal(this.app, this).open();
          else new InsertNoteLinkModal(this.app, this, style).open();
        },
      });
    }

    this.addCommand({
      id: 'insert-citation',
      name: 'Insert plain literature note link',
      callback: () => {
        const modal = new InsertNoteLinkModal(this.app, this);
        modal.open();
      },
    });

    this.addCommand({
      id: 'insert-literature-note-content',
      name: 'Insert literature note content in the current pane',
      callback: () => {
        const modal = new InsertNoteContentModal(this.app, this);
        modal.open();
      },
    });

    this.addCommand({
      id: 'insert-markdown-citation',
      name: 'Insert Markdown citation',
      callback: () => {
        const modal = new InsertCitationModal(this.app, this);
        modal.open();
      },
    });

    for (const style of ['auto', 'citet', 'citep'] as const) {
      this.addCommand({
        id: 'copy-selection-as-latex-' + style,
        name: 'Copy selection as LaTeX citations (' + style + ')',
        callback: () => this.copyActiveSelection(style),
      });
    }

    // The pinned Workspace event overloads predate editor-menu.
    const events: Events = this.app.workspace;
    this.registerEvent(
      events.on('editor-menu', (menu: Menu, editor: SelectionEditor, info: { file?: TFile }) => {
        const selection = editor.getSelection();
        if (!selection) return;
        const sourcePath = info?.file?.path ?? '';
        menu.addItem((item) =>
          item
            .setTitle('Copy as LaTeX citations')
            .setIcon('copy')
            .onClick(() => this.copyLatexSelection(selection, sourcePath, 'auto')),
        );
        menu.addItem((item) =>
          item
            .setTitle('Copy as plain text')
            .setIcon('copy')
            .onClick(() => this.copyPlainSelection(selection)),
        );
      }),
    );

    this.addSettingTab(new CitationSettingTab(this.app, this));
  }

  private async copyPlainSelection(selection: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(copyAsPlainText(selection));
      new Notice('Copied as plain text.');
    } catch (error) {
      console.error(error);
      new Notice('Could not copy the selection to the clipboard.');
    }
  }

  private copyActiveSelection(style: CitationStyle): void {
    // The pinned Obsidian types only expose the legacy CodeMirror editor.
    const view = this.app.workspace.getActiveViewOfType(MarkdownView) as
      MarkdownView & { editor?: SelectionEditor };
    const selection = view && view.getMode() !== 'preview'
      ? (view.editor ?? this.editor)?.getSelection()
      : '';
    if (!selection) {
      new Notice('Select text in a Markdown editor first.');
      return;
    }
    this.copyLatexSelection(selection, view.file?.path ?? '', style);
  }

  private copyLatexSelection(selection: string, sourcePath: string, style: CitationStyle): void {
    this.writeLatexSelection(selection, sourcePath, style).catch((error) => {
      console.error(error);
      new Notice('Could not copy the selection to the clipboard.');
    });
  }

  private async writeLatexSelection(selection: string, sourcePath: string, style: CitationStyle): Promise<void> {
    if (!this.library) {
      new Notice('Load your citation database before copying LaTeX citations.');
      return;
    }

    const cache = this.app.metadataCache;
    const hasKey = (key: string) =>
      Object.prototype.hasOwnProperty.call(this.library.entries, key);
    const result = copyAsLatexText(selection, (target) => {
      const file = cache.getFirstLinkpathDest(target, sourcePath);
      if (file && file.extension !== 'md') return null;
      const key = file && cache.getFileCache(file)?.frontmatter?.citekey;
      if (typeof key === 'string' && hasKey(key)) return key;
      const name = file ? file.basename : target.replace(/\.md$/i, '');
      if (hasKey(name)) return name;
      if (this.settings.literatureNoteTitleTemplate === '@{{citekey}}' &&
          name.startsWith('@') && hasKey(name.slice(1))) return name.slice(1);
      return null;
    }, style);
    await navigator.clipboard.writeText(result);
    new Notice(result === selection
      ? 'Copied selection unchanged. No citation links recognized.'
      : 'Copied selection with LaTeX citations.');
  }

  /**
   * Resolve a provided library path, allowing for relative paths rooted at
   * the vault directory.
   */
  resolveLibraryPath(rawPath: string): string {
    const vaultRoot =
      this.app.vault.adapter instanceof FileSystemAdapter
        ? this.app.vault.adapter.getBasePath()
        : '/';
    return path.resolve(vaultRoot, rawPath);
  }

  async loadLibrary(): Promise<Library> {
    console.debug('Citation plugin: Reloading library');
    if (this.settings.citationExportPath) {
      const filePath = this.resolveLibraryPath(
        this.settings.citationExportPath,
      );

      // Unload current library.
      this.events.trigger('library-load-start');
      this.library = null;

      return FileSystemAdapter.readLocalFile(filePath)
        .then((buffer) => {
          // If there is a remaining error message, hide it
          this.loadErrorNotifier.hide();

          // Decode file as UTF-8.
          const dataView = new DataView(buffer);
          const decoder = new TextDecoder('utf8');
          const value = decoder.decode(dataView);

          return this.loadWorker.post({
            databaseRaw: value,
            databaseType: this.settings.citationExportFormat,
          });
        })
        .then((entries: EntryData[]) => {
          let adapter: new (data: EntryData) => Entry;
          let idKey: string;

          switch (this.settings.citationExportFormat) {
            case 'biblatex':
              adapter = EntryBibLaTeXAdapter;
              idKey = 'key';
              break;
            case 'csl-json':
              adapter = EntryCSLAdapter;
              idKey = 'id';
              break;
          }

          this.library = new Library(
            Object.fromEntries(
              entries.map((e) => [(e as IIndexable)[idKey], new adapter(e)]),
            ),
          );
          console.debug(
            `Citation plugin: successfully loaded library with ${this.library.size} entries.`,
          );

          this.events.trigger('library-load-complete');

          return this.library;
        })
        .catch((e) => {
          if (e instanceof WorkerManagerBlocked) {
            // Silently catch WorkerManager error, which will be thrown if the
            // library is already being loaded
            return;
          }

          console.error(e);
          this.loadErrorNotifier.show();

          return null;
        });
    } else {
      console.warn(
        'Citations plugin: citation export path is not set. Please update plugin settings.',
      );
    }
  }

  /**
   * Returns true iff the library is currently being loaded on the worker thread.
   */
  get isLibraryLoading(): boolean {
    return this.loadWorker.blocked;
  }

  get literatureNoteTitleTemplate(): Template {
    return compileTemplate(
      this.settings.literatureNoteTitleTemplate,
      this.templateSettings,
    );
  }

  get literatureNoteContentTemplate(): Template {
    return compileTemplate(
      this.settings.literatureNoteContentTemplate,
      this.templateSettings,
    );
  }

  get markdownCitationTemplate(): Template {
    return compileTemplate(
      this.settings.markdownCitationTemplate,
      this.templateSettings,
    );
  }

  get alternativeMarkdownCitationTemplate(): Template {
    return compileTemplate(
      this.settings.alternativeMarkdownCitationTemplate,
      this.templateSettings,
    );
  }

  getTitleForCitekey(citekey: string): string {
    const unsafeTitle = this.literatureNoteTitleTemplate(
      this.library.getTemplateVariablesForCitekey(citekey),
    );
    return unsafeTitle.replace(DISALLOWED_FILENAME_CHARACTERS_RE, '_');
  }

  getPathForCitekey(citekey: string): string {
    const title = this.getTitleForCitekey(citekey);
    // TODO escape note title
    return path.join(this.settings.literatureNoteFolder, `${title}.md`);
  }

  getInitialContentForCitekey(citekey: string): string {
    return this.literatureNoteContentTemplate(
      this.library.getTemplateVariablesForCitekey(citekey),
    );
  }

  private getCitekeyForLiteratureNote(file: TFile): string | null {
    const frontmatter = this.app.metadataCache.getFileCache(file)?.frontmatter;
    const citekey = frontmatter?.citekey;
    if (typeof citekey === 'string' && this.library.entries[citekey]) {
      return citekey;
    }

    if (this.library.entries[file.basename]) return file.basename;

    return (
      Object.keys(this.library.entries).find(
        (key) => normalizePath(this.getPathForCitekey(key)) === file.path,
      ) ?? null
    );
  }

  async refreshActiveLiteratureNoteMetadata(): Promise<void> {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== 'md') {
      new Notice('Open a Markdown literature note before refreshing metadata.');
      return;
    }

    const library = await this.loadLibrary();
    if (!library) {
      new Notice('Citation data is still loading. Please try again in a moment.');
      return;
    }

    const citekey = this.getCitekeyForLiteratureNote(file);
    if (!citekey) {
      new Notice(
        'Cannot identify this note\'s citation. Name it with its citekey or add a citekey frontmatter field.',
      );
      return;
    }

    const existingContent = await this.app.vault.read(file);
    const updatedContent = refreshTemplateFrontmatter(
      existingContent,
      this.getInitialContentForCitekey(citekey),
    );
    if (!updatedContent) {
      new Notice(
        'Cannot refresh metadata because this note or its template has no YAML frontmatter.',
      );
      return;
    }

    await this.app.vault.modify(file, updatedContent);
    new Notice(`Refreshed citation metadata for ${citekey}.`);
  }

  getMarkdownCitationForCitekey(citekey: string): string {
    return this.markdownCitationTemplate(
      this.library.getTemplateVariablesForCitekey(citekey),
    );
  }

  getAlternativeMarkdownCitationForCitekey(citekey: string): string {
    return this.alternativeMarkdownCitationTemplate(
      this.library.getTemplateVariablesForCitekey(citekey),
    );
  }

  /**
   * Run a case-insensitive search for the literature note file corresponding to
   * the given citekey. If no corresponding file is found, create one.
   */
  async getOrCreateLiteratureNoteFile(citekey: string): Promise<TFile> {
    const path = this.getPathForCitekey(citekey);
    const normalizedPath = normalizePath(path);

    let file = this.app.vault.getAbstractFileByPath(normalizedPath);
    if (file == null) {
      // First try a case-insensitive lookup.
      const matches = this.app.vault
        .getMarkdownFiles()
        .filter((f) => f.path.toLowerCase() == normalizedPath.toLowerCase());
      if (matches.length > 0) {
        file = matches[0];
      } else {
        try {
          file = await this.app.vault.create(
            path,
            this.getInitialContentForCitekey(citekey),
          );
        } catch (exc) {
          this.literatureNoteErrorNotifier.show();
          throw exc;
        }
      }
    }

    return file as TFile;
  }

  async openLiteratureNote(citekey: string, newPane: boolean): Promise<void> {
    this.getOrCreateLiteratureNoteFile(citekey)
      .then((file: TFile) => {
        this.app.workspace.getLeaf(newPane).openFile(file);
      })
      .catch(console.error);
  }

  async insertApaReferences(entries: Entry[], style: ApaStyle): Promise<void> {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView) as
      MarkdownView & { editor?: { replaceSelection(text: string): void } };
    if (!view || !entries.length) return;
    const editor = view.editor ?? this.editor;
    const source = view.file?.path ?? '';
    const files = await Promise.all(entries.map(entry => this.getOrCreateLiteratureNoteFile(entry.id)));
    if (view.file?.path !== source) {
      new Notice('The active note changed. Citations were not inserted.');
      return;
    }
    const targets = files.map(file => this.app.metadataCache.fileToLinktext(file, source, true));
    editor.replaceSelection(style === 'parenthetical'
      ? apaGroup(entries, targets)
      : apaLink(targets[0], entries[0], style));
  }

  async insertLiteratureNoteLink(citekey: string, style?: ApaStyle): Promise<void> {
    if (style) return this.insertApaReferences([this.library.entries[citekey]], style);
    return this.getOrCreateLiteratureNoteFile(citekey)
      .then((file: TFile) => {
        const useMarkdown: boolean = (<VaultExt>this.app.vault).getConfig(
          'useMarkdownLinks',
        );
        const title = this.getTitleForCitekey(citekey);

        let linkText: string;
        if (useMarkdown) {
          const uri = encodeURI(
            this.app.metadataCache.fileToLinktext(file, '', false),
          );
          linkText = `[${title}](${uri})`;
        } else {
          linkText = `[[${title}]]`;
        }

        this.editor.replaceSelection(linkText);
      })
      .catch(console.error);
  }

  /**
   * Format literature note content for a given reference and insert in the
   * currently active pane.
   */
  async insertLiteratureNoteContent(citekey: string): Promise<void> {
    const content = this.getInitialContentForCitekey(citekey);
    this.editor.replaceRange(content, this.editor.getCursor());
  }

  async insertMarkdownCitation(
    citekey: string,
    alternative = false,
  ): Promise<void> {
    const func = alternative
      ? this.getAlternativeMarkdownCitationForCitekey
      : this.getMarkdownCitationForCitekey;
    const citation = func.bind(this)(citekey);

    this.editor.replaceRange(citation, this.editor.getCursor());
  }
}
