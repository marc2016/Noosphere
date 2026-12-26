import type { Commit, FromWebview, TicketRange } from '../types.ts';
import { S, format, h } from './dom.ts';
import { jiraState, nameOf, requestNames, ticketLink } from './tickets.ts';

interface Callbacks {
  send(message: FromWebview): void;
  /** Shows a commit, if the graph contains it. */
  openCommit(hash: string): void;
  hasCommit(hash: string): boolean;
  close(): void;
  /** Lists the tickets of the other side instead. */
  swap(): void;
}

/** The tickets between two commits, for the side pane. */
export function rangeContent(range: TicketRange | undefined, error: string | undefined, { send, openCommit, hasCommit, close, swap }: Callbacks): (Node | string)[] {
  const link = (hash: string, text: string) =>
    h('button', { type: 'button', className: 'link', title: text, disabled: !hasCommit(hash), onclick: () => openCommit(hash) }, text);
  const head = [
    h('button', { type: 'button', className: 'icon close', title: S.close, ariaLabel: S.close, onclick: close }, '✕'),
    h('h2', {}, S.ticketRange),
  ];
  if (!range) return [...head, h('p', { className: 'placeholder', role: 'status' }, error ?? S.loading)];

  const { from, to, diverged, commits, without, tickets } = range;
  const short = (hash: string) => hash.slice(0, 7);
  const copy = h('button', { type: 'button', className: 'primary' }, S.copyTickets);
  copy.addEventListener('click', async () => {
    await copyTickets(tickets, send);
    copy.textContent = S.copied;
  });
  requestNames(tickets, (keys) => send({ type: 'names', keys }));
  const { connected, problem } = jiraState();
  return [
    ...head,
    h('dl', {}, h('dt', {}, S.after), h('dd', {}, link(from, short(from))), h('dt', {}, S.upTo), h('dd', {}, link(to, short(to)))),
    ...(diverged ? [h('p', { className: 'meta' }, format(S.divergedRange, short(to), short(from)), ' ', h('button', { type: 'button', className: 'link', onclick: swap }, S.otherSide))] : []),
    h('p', { className: 'meta', role: 'status' }, format(S.rangeCount, tickets.length, commits, without)),
    ...(tickets.length ? [copy] : []),
    ...(problem ? [h('p', { className: 'notice error', role: 'alert' }, problem)] : []),
    ...(tickets.length && (!connected || problem) ? [h('p', {}, h('button', { type: 'button', className: 'link', onclick: () => send({ type: 'connectJira' }) }, S.connectJira))] : []),
    ...tickets.map((ticket) => h('div', { className: 'ticket-group' }, h('h3', {}, ticketLink(ticket, titleOf(ticket.key))), ...ticket.commits.map((commit: Commit) => link(commit.hash, commit.subject)))),
  ];
}

const titleOf = (key: string) => [key, nameOf(key)].filter(Boolean).join(' ');

/** Copies links for programs that know them, such as mail or Teams, and lines with addresses for all others. */
async function copyTickets(tickets: TicketRange['tickets'], send: Callbacks['send']): Promise<void> {
  const text = tickets.map(({ key, url }) => `${titleOf(key)} ${url}`).join('\n');
  const list = h('ul', {}, ...tickets.map(({ key, url }) => h('li', {}, h('a', { href: url }, titleOf(key)))));
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([list.outerHTML], { type: 'text/html' }) })]);
  } catch {
    send({ type: 'copy', text });
  }
}
