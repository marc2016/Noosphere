import type { ChangedFile, Commit, CommitDetail, Containing, FromWebview, Hit, HitFile } from '../types.ts';
import { ContainingView } from './containingView.ts';
import { S, dayAndTime, format, h, highlight, icon, minute } from './dom.ts';
import { fileIcon } from './fileIcon.ts';
import { compactFileList } from './files.ts';
import { initials, timeAgo, totals } from './summary.ts';
import { hasJira, linked, nameOf, requestNames, ticketLink, ticketsIn } from './tickets.ts';

interface Callbacks {
  send(message: FromWebview): void;
  /** Shows another commit, if the graph contains it. */
  openCommit(hash: string): void;
  hasCommit(hash: string): boolean;
  /** Names of the branches and tags at a commit. */
  refNames(hash: string): string[];
  close(): void;
  /** Starts to look for tickets from this commit on, or shows them up to it. */
  startRange(commit: Commit): void;
  finishRange(commit: Commit): void;
  /** Goes back to the list of tickets between two commits. */
  showRange(): void;
}

/** What the pane knows about a list of tickets between two commits. */
interface RangeState {
  /** The first commit, while the second one is still missing. */
  start: Commit | undefined;
  /** Whether there is a list to go back to. */
  open: boolean;
}

const ICONS = {
  more: 'M3.5 8h.01M8 8h.01M12.5 8h.01',
  commit: 'M8 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 1.5v4M8 10.5v4',
  copy: 'M5.5 5.5h8v8h-8ZM10.5 5.5v-3h-8v8h3',
  chevron: 'M4 6l4 4 4-4',
  ticket: 'M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM8 8h.01',
  folders: 'M2 3.5h12M5.5 8H14M5.5 12.5H14',
};

/** Side pane with one commit: message, tickets, matches of the search, changed files. */
export class DetailView {
  readonly element = h('aside', { className: 'detail', hidden: true });
  private readonly callbacks: Callbacks;
  private readonly containing = new ContainingView();
  /** What the user chose for all commits. */
  private moreDetails = false;
  private grouped = true;
  /** What the user opened or closed for this commit. */
  private hash = '';
  private wholeMessage = false;
  private closedFolders = new Set<string>();
  /** Whether a message is cut depends on the width of the pane. */
  private readonly resized = new ResizeObserver(() => this.measureMessage());
  private measureMessage = () => {};

  constructor(callbacks: Callbacks) {
    this.callbacks = callbacks;
  }

  clear(): void {
    this.element.hidden = true;
    this.element.replaceChildren();
    this.resized.disconnect();
  }

  /** Shows something else than a commit. */
  show(content: (Node | string)[]): void {
    this.element.hidden = false;
    this.element.replaceChildren(...content);
    this.resized.disconnect();
  }

  render(commit: Commit, detail: CommitDetail | undefined, containing: Containing | undefined, hit: Hit | undefined, pattern: RegExp | undefined, range: RangeState): void {
    const { send, refNames, close } = this.callbacks;
    if (commit.hash !== this.hash) {
      this.hash = commit.hash;
      this.wholeMessage = false;
      this.closedFolders.clear();
    }
    const [, ...rest] = (detail?.message ?? '').split('\n');
    const body = rest.join('\n').trim();
    const marks = hit?.kind === 'commit' ? pattern : undefined;
    const tickets = ticketsIn([detail?.message ?? commit.subject, ...refNames(commit.hash)]);
    requestNames(tickets, (keys) => send({ type: 'names', keys }));
    this.containing.update(commit.hash, containing);
    const { scrollTop } = this.element;
    this.resized.disconnect();
    this.element.hidden = false;
    this.element.replaceChildren(
      h(
        'div',
        { className: 'detail-head' },
        h('h2', {}, ...linked(commit.subject, marks)),
        ...this.menu(commit, detail, range),
        h('button', { type: 'button', className: 'icon', title: S.close, ariaLabel: S.close, onclick: close }, '✕'),
      ),
      h(
        'div',
        { className: 'byline' },
        h('span', { className: 'avatar', ariaHidden: 'true' }, initials(commit.author)),
        h('div', {}, h('strong', {}, commit.author), h('div', { className: 'meta' }, `${timeAgo(commit.date, Date.now() / 1000, document.documentElement.lang)} · ${minute(commit.date)}`)),
      ),
      ...this.facts(commit, detail),
      ...this.rangeState(commit, range),
      ...(body ? this.message(linked(body, marks), !!marks && body.search(marks) >= 0) : []),
      ...(tickets.length
        ? [
            h(
              'div',
              { className: 'tickets' },
              ...tickets.map((ticket) => h('div', {}, icon(ICONS.ticket), ticketLink(ticket, ticket.key), h('span', { title: nameOf(ticket.key) ?? '' }, nameOf(ticket.key) ?? ''))),
            ),
          ]
        : []),
      this.containing.element,
      ...(detail && hit?.files.length ? this.matches(detail, hit, pattern!) : []),
      ...(detail ? this.files(commit, detail) : [h('p', { className: 'placeholder' }, S.loading)]),
    );
    this.measureMessage();
    this.element.scrollTop = scrollTop;
  }

  /** What is needed now and then. */
  private menu(commit: Commit, detail: CommitDetail | undefined, { start }: RangeState): HTMLElement[] {
    const { send, startRange } = this.callbacks;
    const entry = (text: string, onclick: () => void) =>
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            menu.hidePopover();
            onclick();
          },
        },
        text,
      );
    const menu: HTMLElement = h(
      'div',
      { className: 'menu', popover: 'auto' },
      entry(S.copyMessage, () => send({ type: 'copy', text: detail?.message.trim() ?? commit.subject })),
      hasJira() && !start && entry(S.findTickets, () => startRange(commit)),
    );
    const button = h('button', { type: 'button', className: 'icon', title: S.moreActions, ariaLabel: S.moreActions, popoverTargetElement: menu }, icon(ICONS.more));
    menu.addEventListener('beforetoggle', () => {
      const { bottom, right } = button.getBoundingClientRect();
      menu.style.top = `${bottom + 2}px`;
      menu.style.right = `${document.documentElement.clientWidth - right}px`;
    });
    return [button, menu];
  }

  /** The way on while tickets between two commits are looked for, and the way back to their list. */
  private rangeState(commit: Commit, { start, open }: RangeState): HTMLElement[] {
    const { finishRange, showRange } = this.callbacks;
    const button = (text: string, onclick: () => void) => h('p', {}, h('button', { type: 'button', className: 'link', onclick }, text));
    return [
      ...(open ? [button(`← ${S.ticketRange}`, showRange)] : []),
      ...(start?.hash === commit.hash ? [h('p', { className: 'pick', role: 'status' }, S.pickCommit)] : []),
      ...(start && start.hash !== commit.hash ? [button(format(S.ticketsWith, start.hash.slice(0, 7)), () => finishRange(commit))] : []),
    ];
  }

  /** The commit id, and everything else about the commit on request. */
  private facts(commit: Commit, detail: CommitDetail | undefined): HTMLElement[] {
    const { send, openCommit, hasCommit } = this.callbacks;
    const copy = () => send({ type: 'copy', text: commit.hash });
    const person = (name: string, email: string | undefined) => `${name}${email ? ` <${email}>` : ''}`;
    const entry = (label: string, ...content: (Node | string)[]) => [h('dt', {}, label), h('dd', {}, ...content)];
    const list = h(
      'dl',
      { hidden: !this.moreDetails },
      ...entry(S.date, dayAndTime(commit.date)),
      ...entry(S.author, person(commit.author, detail?.email)),
      ...(detail ? entry(S.committer, person(detail.committer, detail.committerEmail), ...(detail.committerDate !== commit.date ? [h('br'), dayAndTime(detail.committerDate)] : [])) : []),
      ...entry(S.commit, h('span', { className: 'full-hash' }, commit.hash)),
      ...(commit.parents.length
        ? entry(
            S.parents,
            ...commit.parents.flatMap((parent) => [
              h('button', { type: 'button', className: 'link', disabled: !hasCommit(parent), onclick: () => openCommit(parent) }, parent.slice(0, 7)),
              ' ',
            ]),
          )
        : []),
    );
    const toggle = h('button', { type: 'button', className: 'link expander', ariaExpanded: String(this.moreDetails) }, S.moreDetails, icon(ICONS.chevron));
    toggle.addEventListener('click', () => {
      this.moreDetails = !this.moreDetails;
      list.hidden = !this.moreDetails;
      toggle.ariaExpanded = String(this.moreDetails);
    });
    return [
      h(
        'div',
        { className: 'facts' },
        h('button', { type: 'button', className: 'commit-id', title: S.copyHash, ariaLabel: `${S.copyHash} ${commit.hash.slice(0, 7)}`, onclick: copy }, icon(ICONS.commit), commit.hash.slice(0, 7), icon(ICONS.copy)),
        toggle,
      ),
      list,
    ];
  }

  /** The message below the title. A match must not be hidden, so it opens the message. */
  private message(content: (Node | string)[], hasMatch: boolean): HTMLElement[] {
    const text = h('div', { className: 'message' }, ...content);
    const toggle = h('button', { type: 'button', className: 'link', hidden: true });
    let open = this.wholeMessage || hasMatch;
    const update = () => {
      text.classList.toggle('short', !open);
      toggle.textContent = open ? S.lessMessage : S.wholeMessage;
      toggle.ariaExpanded = String(open);
    };
    this.measureMessage = () => {
      // Only a shortened text shows whether it is too long.
      text.classList.add('short');
      toggle.hidden = text.scrollHeight <= text.clientHeight + 1;
      update();
    };
    toggle.addEventListener('click', () => {
      this.wholeMessage = open = !open;
      update();
    });
    this.resized.observe(this.element);
    return [text, toggle];
  }

  private files(commit: Commit, detail: CommitDetail): HTMLElement[] {
    const { added, removed } = totals(detail.files);
    const list = () => compactFileList(detail.files, (file) => this.openDiff(detail, file), this.grouped, this.closedFolders);
    const content = h('div', {}, list());
    const toggle = h('button', { type: 'button', className: 'icon toggle', title: S.byFolder, ariaLabel: S.byFolder, ariaPressed: String(this.grouped) }, icon(ICONS.folders));
    toggle.addEventListener('click', () => {
      this.grouped = !this.grouped;
      toggle.ariaPressed = String(this.grouped);
      content.replaceChildren(list());
    });
    return [
      h(
        'div',
        { className: 'files-head' },
        h('h3', {}, S.files),
        h('span', { className: 'count' }, detail.files.length.toLocaleString(document.documentElement.lang)),
        h('span', { className: 'plus' }, `+${added}`),
        h('span', { className: 'minus' }, `−${removed}`),
        toggle,
      ),
      ...(commit.parents.length > 1 ? [h('p', { className: 'meta' }, S.mergeNote)] : []),
      content,
    ];
  }

  private openDiff(detail: CommitDetail, { path, oldPath, status }: Pick<ChangedFile, 'path' | 'oldPath' | 'status'>, line?: number): void {
    this.callbacks.send({ type: 'openDiff', from: detail.base, to: detail.hash, path, status, ...(oldPath && { oldPath }), ...(line && { line }) });
  }

  private matches(detail: CommitDetail, hit: Hit, pattern: RegExp): HTMLElement[] {
    const open = (file: HitFile, line?: number) => {
      const status = detail.files.find((f) => f.path === file.path)?.status ?? 'M';
      this.openDiff(detail, { ...file, status }, line);
    };
    return [
      h('h3', {}, S.matches),
      ...hit.files.map((file) =>
        h(
          'div',
          { className: 'match-file' },
          h('button', { type: 'button', className: 'link path', title: file.path, onclick: () => open(file) }, fileIcon(file.path), file.path),
          file.binary && h('p', { className: 'meta' }, S.binary),
          ...file.lines.map((line) =>
            h(
              'button',
              { type: 'button', className: `match-line ${line.sign === '+' ? 'plus' : 'minus'}`, onclick: () => open(file, line.target) },
              h('span', { className: 'line-number' }, `${line.line} ${line.sign === '+' ? '+' : '−'}`),
              h('code', {}, ...highlight(line.text.trim(), pattern)),
            ),
          ),
        ),
      ),
    ];
  }
}
