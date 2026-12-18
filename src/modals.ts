import {
  App,
  EventRef,
  FuzzyMatch,
  FuzzySuggestModal,
  Notice,
  renderMatches,
  Scope,
  SearchMatches,
  SearchMatchPart,
} from 'obsidian';
import CitationPlugin from './main';
import { ApaStyle, citationLabel, orderedReferences } from './apa';
import { Entry } from './types';

// Stub some methods we know are there..
interface FuzzySuggestModalExt<T> extends FuzzySuggestModal<T> {
  chooser: ChooserExt;
}
interface ChooserExt {
  useSelectedItem(evt: MouseEvent | KeyboardEvent): void;
}

class SearchModal extends FuzzySuggestModal<Entry> {
  plugin: CitationPlugin;
  limit = 50;

  loadingEl: HTMLElement;

  eventRefs: EventRef[];

  constructor(app: App, plugin: CitationPlugin) {
    super(app);
    this.plugin = plugin;

    this.resultContainerEl.addClass('zoteroModalResults');

    this.inputEl.setAttribute('spellcheck', 'false');

    this.loadingEl = this.resultContainerEl.parentElement.createEl('div', {
      cls: 'zoteroModalLoading',
    });
    this.loadingEl.createEl('div', { cls: 'zoteroModalLoadingAnimation' });
    this.loadingEl.createEl('p', {
      text: 'Loading citation database. Please wait...',
    });
  }

  onOpen() {
    super.onOpen();

    this.eventRefs = [
      this.plugin.events.on('library-load-start', () => {
        this.setLoading(true);
      }),

      this.plugin.events.on('library-load-complete', () => {
        this.setLoading(false);
      }),
    ];

    this.setLoading(this.plugin.isLibraryLoading);
    this.bindInputKeys();
  }

  protected bindInputKeys() {
    // Don't immediately register keyevent listeners. If the modal was triggered
    // by an "Enter" keystroke (e.g. via the Obsidian command dialog), this event
    // will be received here erroneously.
    setTimeout(() => {
      this.inputEl.addEventListener('keydown', (ev) => this.onInputKeydown(ev));
      this.inputEl.addEventListener('keyup', (ev) => this.onInputKeyup(ev));
    }, 200);
  }

  onClose() {
    this.eventRefs?.forEach((e) => this.plugin.events.offref(e));
  }

  getItems(): Entry[] {
    if (this.plugin.isLibraryLoading) {
      return [];
    }

    return Object.values(this.plugin.library.entries);
  }

  getItemText(item: Entry): string {
    return `${item.title} ${item.authorString} ${item.year}`;
  }

  setLoading(loading: boolean): void {
    if (loading) {
      this.loadingEl.removeClass('d-none');
      this.inputEl.disabled = true;
      this.resultContainerEl.empty();
    } else {
      this.loadingEl.addClass('d-none');
      this.inputEl.disabled = false;
      this.inputEl.focus();

      // @ts-ignore: not exposed in API.
      this.updateSuggestions();
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onChooseItem(item: Entry, evt: MouseEvent | KeyboardEvent): void {
    this.plugin.openLiteratureNote(item.id, false).catch(console.error);
  }

  renderSuggestion(match: FuzzyMatch<Entry>, el: HTMLElement): void {
    el.empty();
    const entry = match.item;
    const entryTitle = entry.title || '';

    const container = el.createEl('div', { cls: 'zoteroResult' });
    const titleEl = container.createEl('span', {
      cls: 'zoteroTitle',
    });
    container.createEl('span', { cls: 'zoteroCitekey', text: entry.id });

    const authorsCls = entry.authorString
      ? 'zoteroAuthors'
      : 'zoteroAuthors zoteroAuthorsEmpty';
    const authorsEl = container.createEl('span', {
      cls: authorsCls,
    });

    // Prepare to highlight string matches for each part of the search item.
    // Compute offsets of each rendered element's content within the string
    // returned by `getItemText`.
    const allMatches = match.match.matches;
    const authorStringOffset = 1 + entryTitle.length;

    // Filter a match list to contain only the relevant matches for a given
    // substring, and with match indices shifted relative to the start of that
    // substring
    const shiftMatches = (
      matches: SearchMatches,
      start: number,
      end: number,
    ) => {
      return matches
        .map((match: SearchMatchPart) => {
          const [matchStart, matchEnd] = match;
          return [
            matchStart - start,
            Math.min(matchEnd - start, end),
          ] as SearchMatchPart;
        })
        .filter((match: SearchMatchPart) => {
          const [matchStart, matchEnd] = match;
          return matchStart >= 0;
        });
    };

    // Now highlight matched strings within each element
    renderMatches(
      titleEl,
      entryTitle,
      shiftMatches(allMatches, 0, entryTitle.length),
    );
    if (entry.authorString) {
      renderMatches(
        authorsEl,
        entry.authorString,
        shiftMatches(
          allMatches,
          authorStringOffset,
          authorStringOffset + entry.authorString.length,
        ),
      );
    }
  }

  onInputKeydown(ev: KeyboardEvent) {
    if (ev.key == 'Tab') {
      ev.preventDefault();
    }
  }

  onInputKeyup(ev: KeyboardEvent) {
    if (ev.key == 'Enter' || ev.key == 'Tab') {
      ((this as unknown) as FuzzySuggestModalExt<Entry>).chooser.useSelectedItem(
        ev,
      );
    }
  }
}

export class OpenNoteModal extends SearchModal {
  constructor(app: App, plugin: CitationPlugin) {
    super(app, plugin);

    this.setInstructions([
      { command: '↑↓', purpose: 'to navigate' },
      { command: '↵', purpose: 'to open literature note' },
      { command: 'ctrl ↵', purpose: 'to open literature note in a new pane' },
      { command: 'tab', purpose: 'open in Zotero' },
      { command: 'shift tab', purpose: 'open PDF' },
      { command: 'esc', purpose: 'to dismiss' },
    ]);
  }

  onChooseItem(item: Entry, evt: MouseEvent | KeyboardEvent): void {
    if (evt instanceof MouseEvent || evt.key == 'Enter') {
      const newPane =
        evt instanceof KeyboardEvent && (evt as KeyboardEvent).ctrlKey;
      this.plugin.openLiteratureNote(item.id, newPane);
    } else if (evt.key == 'Tab') {
      if (evt.shiftKey) {
        const files = item.files || [];
        const pdfPaths = files.filter((path) =>
          path.toLowerCase().endsWith('pdf'),
        );
        if (pdfPaths.length == 0) {
          new Notice('This reference has no associated PDF files.');
        } else {
          open(`file://${pdfPaths[0]}`);
        }
      } else {
        open(item.zoteroSelectURI);
      }
    }
  }
}

export class ParentheticalModal extends SearchModal {
  private selected = new Map<string, Entry>();
  private tray: HTMLElement;
  private submitted = false;

  constructor(app: App, plugin: CitationPlugin) {
    super(app, plugin);
    this.tray = this.resultContainerEl.parentElement.createEl('div', {
      cls: 'citation-selection',
    });
    this.resultContainerEl.before(this.tray);
    this.setInstructions([
      { command: 'Tab', purpose: 'toggle reference' },
      { command: '↵', purpose: 'insert' },
      { command: 'Backspace', purpose: 'undo last pick' },
      { command: 'Esc', purpose: 'cancel' },
    ]);
  }

  protected bindInputKeys() {
    // Keep the picker open on Tab instead of calling useSelectedItem.
    const { scope } = this as this & { scope: Scope };
    scope.register([], 'Tab', (event) => {
      if (!event.repeat) {
        const row = this.resultContainerEl.querySelector<HTMLElement>(
          '[data-citekey].is-selected',
        );
        const chooser = (this as this & {
          chooser?: { values: FuzzyMatch<Entry>[]; selectedItem: number };
        }).chooser;
        const entry = row
          ? this.plugin.library.entries[row.dataset.citekey]
          : chooser?.values?.[chooser.selectedItem]?.item;
        if (entry) this.toggle(entry);
      }
      return false;
    });
    scope.register([], 'Backspace', (event) => {
      if (this.inputEl.value || !this.selected.size) return;
      if (!event.repeat) this.toggle(Array.from(this.selected.values()).pop());
      return false;
    });
    // Also allow submission when the current search has no results.
    scope.register([], 'Enter', (event) => {
      if (!this.selected.size || event.isComposing) return;
      this.submit();
      return false;
    });
  }

  private ordered(): Entry[] {
    return orderedReferences(
      Array.from(this.selected.values()),
      this.plugin.settings.citationOrder,
    );
  }

  private toggle(entry: Entry) {
    const added = !this.selected.delete(entry.id);
    if (added) this.selected.set(entry.id, entry);
    const previousTop = this.tray.firstElementChild?.scrollTop ?? 0;
    this.tray.empty();
    if (this.selected.size) {
      const list = this.tray.createEl('div', { cls: 'citation-selection-list' });
      let newest: HTMLElement;
      for (const picked of this.ordered()) {
        const chip = list.createEl('button', {
          text: citationLabel(picked) + ' ×',
        });
        chip.type = 'button';
        chip.title = 'Remove ' + picked.id;
        chip.onclick = () => this.toggle(picked);
        if (picked.id === entry.id) newest = chip;
      }
      const insert = this.tray.createEl('button', {
        cls: 'mod-cta',
        text: 'Insert (' + this.selected.size + ')',
      });
      insert.type = 'button';
      insert.onclick = () => this.submit();
      list.scrollTop = previousTop;
      newest?.scrollIntoView({ block: 'nearest' });
    }
    this.inputEl.value = '';
    this.inputEl.dispatchEvent(
      new this.inputEl.ownerDocument.defaultView.Event('input', {
        bubbles: true,
      }),
    );
    this.inputEl.focus();
  }

  renderSuggestion(match: FuzzyMatch<Entry>, el: HTMLElement) {
    super.renderSuggestion(match, el);
    el.dataset.citekey = match.item.id;
    const picked = this.selected.has(match.item.id);
    const button = el.createEl('button', {
      cls: 'citation-toggle',
      text: picked ? '✓' : '+',
    });
    button.type = 'button';
    button.tabIndex = -1;
    button.setAttribute(
      'aria-label',
      (picked ? 'Remove ' : 'Add ') + match.item.id,
    );
    button.setAttribute('aria-pressed', String(picked));
    button.onmousedown = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    button.onclick = (event) => {
      event.stopPropagation();
      this.toggle(match.item);
    };
  }

  onChooseItem(item: Entry) {
    this.submit(item);
  }

  private submit(highlighted?: Entry) {
    if (this.submitted) return;
    const entries = this.ordered();
    if (!entries.length && highlighted) entries.push(highlighted);
    if (!entries.length) return;
    this.submitted = true;
    if (!highlighted) this.close();
    this.plugin
      .insertApaReferences(entries, 'parenthetical')
      .catch(console.error);
  }
}

export class InsertNoteLinkModal extends SearchModal {
  constructor(app: App, plugin: CitationPlugin, private style?: ApaStyle) {
    super(app, plugin);

    this.setInstructions([
      { command: '↑↓', purpose: 'to navigate' },
      { command: '↵', purpose: 'to insert literature note reference' },
      { command: 'esc', purpose: 'to dismiss' },
    ]);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onChooseItem(item: Entry, evt: unknown): void {
    this.plugin.insertLiteratureNoteLink(item.id, this.style).catch(console.error);
  }
}

export class InsertNoteContentModal extends SearchModal {
  constructor(app: App, plugin: CitationPlugin) {
    super(app, plugin);

    this.setInstructions([
      { command: '↑↓', purpose: 'to navigate' },
      {
        command: '↵',
        purpose: 'to insert literature note content in active pane',
      },
      { command: 'esc', purpose: 'to dismiss' },
    ]);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onChooseItem(item: Entry, evt: unknown): void {
    this.plugin.insertLiteratureNoteContent(item.id).catch(console.error);
  }
}

export class InsertCitationModal extends SearchModal {
  constructor(app: App, plugin: CitationPlugin) {
    super(app, plugin);

    this.setInstructions([
      { command: '↑↓', purpose: 'to navigate' },
      { command: '↵', purpose: 'to insert Markdown citation' },
      { command: 'shift ↵', purpose: 'to insert secondary Markdown citation' },
      { command: 'esc', purpose: 'to dismiss' },
    ]);
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onChooseItem(item: Entry, evt: MouseEvent | KeyboardEvent): void {
    const isAlternative = evt instanceof KeyboardEvent && evt.shiftKey;
    this.plugin
      .insertMarkdownCitation(item.id, isAlternative)
      .catch(console.error);
  }
}
