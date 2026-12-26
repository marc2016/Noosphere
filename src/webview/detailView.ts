import type { Commit, CommitDetail, FromWebview, Hit, HitFile } from '../types.ts';
import { S, dayAndTime, format, h, highlight } from './dom.ts';
import { fileList } from './files.ts';
import { linked, ticketLink, ticketsIn } from './tickets.ts';

interface Callbacks {
  send(message: FromWebview): void;
  /** Shows another commit, if the graph contains it. */
  openCommit(hash: string): void;
  hasCommit(hash: string): boolean;
  /** Names of the branches and tags at a commit. */
  refNames(hash: string): string[];
  close(): void;
}

/** Side pane with one commit: message, matches of the search, changed files. */
export class DetailView {
  readonly element = h('aside', { className: 'detail', hidden: true });
  private readonly callbacks: Callbacks;

  constructor(callbacks: Callbacks) {
    this.callbacks = callbacks;
  }

  clear(): void {
    this.element.hidden = true;
    this.element.replaceChildren();
  }

  render(commit: Commit, detail: CommitDetail | undefined, hit: Hit | undefined, pattern: RegExp | undefined): void {
    const { send, openCommit, hasCommit, refNames, close } = this.callbacks;
    const [, ...body] = (detail?.message ?? '').split('\n');
    const mark = (text: string) => linked(text, hit?.kind === 'commit' ? pattern : undefined);
    const tickets = ticketsIn([detail?.message ?? commit.subject, ...refNames(commit.hash)]);
    const { scrollTop } = this.element;
    const person = (name: string, email: string | undefined) => `${name}${email ? ` <${email}>` : ''}`;
    const entry = (label: string, ...content: (Node | string)[]) => [h('dt', {}, label), h('dd', {}, ...content)];
    this.element.hidden = false;
    this.element.replaceChildren(
      h('button', { type: 'button', className: 'icon close', title: S.close, ariaLabel: S.close, onclick: close }, '✕'),
      h('h2', {}, ...mark(commit.subject)),
      ...(body.join('\n').trim() ? [h('pre', { className: 'message' }, ...mark(body.join('\n').trim()))] : []),
      h(
        'dl',
        {},
        ...(tickets.length ? entry(S.tickets, ...tickets.flatMap((ticket) => [ticketLink(ticket, ticket.key), ' '])) : []),
        ...entry(S.date, dayAndTime(commit.date)),
        ...entry(S.author, person(commit.author, detail?.email)),
        ...(detail ? entry(S.committer, person(detail.committer, detail.committerEmail), ...(detail.committerDate !== commit.date ? [h('br'), dayAndTime(detail.committerDate)] : [])) : []),
        ...entry(S.commit, h('button', { type: 'button', className: 'link', title: S.copyHash, onclick: () => send({ type: 'copy', text: commit.hash }) }, `${commit.hash.slice(0, 10)} ⧉`)),
        ...(commit.parents.length
          ? entry(
              S.parents,
              ...commit.parents.flatMap((parent) => [
                h('button', { type: 'button', className: 'link', disabled: !hasCommit(parent), onclick: () => openCommit(parent) }, parent.slice(0, 7)),
                ' ',
              ]),
            )
          : []),
      ),
      ...(detail && hit?.files.length ? this.matches(detail, hit, pattern!) : []),
      ...(detail
        ? [
            h('h3', {}, format(S.changedFiles, detail.files.length)),
            commit.parents.length > 1 ? h('p', { className: 'meta' }, S.mergeNote) : '',
            fileList(detail.files, (file) => send({ type: 'openDiff', from: detail.base, to: detail.hash, ...diffTarget(file) })),
          ]
        : [h('p', { className: 'placeholder' }, S.loading)]),
    );
    this.element.scrollTop = scrollTop;
  }

  private matches(detail: CommitDetail, hit: Hit, pattern: RegExp): HTMLElement[] {
    const open = (file: HitFile, line?: number) => {
      const status = detail.files.find((f) => f.path === file.path)?.status ?? 'M';
      this.callbacks.send({ type: 'openDiff', from: detail.base, to: detail.hash, ...diffTarget({ ...file, status }), ...(line && { line }) });
    };
    return [
      h('h3', {}, S.matches),
      ...hit.files.map((file) =>
        h(
          'div',
          { className: 'match-file' },
          h('button', { type: 'button', className: 'link path', title: file.path, onclick: () => open(file) }, file.path),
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

const diffTarget = ({ path, oldPath, status }: { path: string; oldPath?: string; status: string }) => ({ path, status, ...(oldPath && { oldPath }) });
