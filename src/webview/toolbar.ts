import type { RepoState, ToolbarAction } from '../types.ts';
import { S, format, h } from './dom.ts';
import { linked } from './tickets.ts';

const SVG = 'http://www.w3.org/2000/svg';

/** Drawn on a grid of 16 by 16. */
const ICONS: Record<ToolbarAction, string> = {
  fetch: 'M4.5 10.5a3 3 0 0 1-.3-6 4 4 0 0 1 7.6.6 2.7 2.7 0 0 1 .2 5.4M8 7.5v6M5.8 11.4 8 13.6l2.2-2.2',
  pull: 'M8 2v8.5M4.5 7 8 10.5 11.5 7M3 13.5h10',
  push: 'M8 13.5V5M4.5 8.5 8 5l3.5 3.5M3 2h10',
  branch: 'M4.5 5.5v5M4.5 5.5a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM4.5 13.9a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM11.5 7.5a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM11.5 7.5c0 2-7 1-7 3',
  stash: 'M2 9.5v4h12v-4M2 9.5h3.5l1 1.5h3l1-1.5H14M8 1.5v6M5.8 5.4 8 7.6l2.2-2.2',
  popStash: 'M2 9.5v4h12v-4M2 9.5h3.5l1 1.5h3l1-1.5H14M8 7.6v-6M5.8 3.8 8 1.6l2.2 2.2',
};

interface Button {
  element: HTMLButtonElement;
  count: HTMLElement;
}

/** What a button offers now: a reason disables it. */
interface Offer {
  hint: string;
  reason?: string | false | undefined;
  count?: number;
}

/** The checked-out branch and the actions on the whole repository. */
export class Toolbar {
  readonly element: HTMLElement;
  private readonly branch = h('strong');
  private readonly upstream = h('span', { className: 'meta' });
  private readonly buttons: Record<ToolbarAction, Button>;
  private state: RepoState | undefined;
  private busy: ToolbarAction | null = null;

  constructor(run: (action: ToolbarAction) => void) {
    const button = (action: ToolbarAction): Button => {
      const count = h('span', { className: 'count', hidden: true });
      const element = h('button', { type: 'button', className: 'action', onclick: () => run(action) }, icon(ICONS[action]), S[action], count);
      return { element, count };
    };
    this.buttons = { fetch: button('fetch'), pull: button('pull'), push: button('push'), branch: button('branch'), stash: button('stash'), popStash: button('popStash') };
    const { fetch, pull, push, branch, stash, popStash } = this.buttons;
    this.element = h(
      'div',
      { className: 'toolbar', role: 'toolbar', ariaLabel: S.actions, hidden: true },
      h('div', { className: 'where' }, this.branch, this.upstream),
      fetch.element,
      pull.element,
      push.element,
      h('span', { className: 'separator' }),
      branch.element,
      stash.element,
      popStash.element,
    );
  }

  /** Without a state there is no repository, or it is still being read. */
  setState(state: RepoState | undefined): void {
    this.state = state;
    this.render();
  }

  setBusy(action: ToolbarAction | null): void {
    this.busy = action;
    this.render();
  }

  render(): void {
    const { state } = this;
    this.element.hidden = !state;
    if (!state) return;
    this.branch.title = state.branch ?? S.detached;
    this.branch.replaceChildren(...(state.branch ? linked(state.branch) : [S.detached]));
    this.upstream.textContent = this.upstream.title = state.upstream?.name ?? (state.branch ? S.unpublished : '');
    const offers = offersFor(state);
    for (const [action, { element, count }] of Object.entries(this.buttons) as [ToolbarAction, Button][]) {
      const offer = offers[action];
      element.disabled = !!offer.reason || !!this.busy;
      element.title = offer.reason || offer.hint;
      element.classList.toggle('running', this.busy === action);
      count.hidden = !offer.count;
      count.textContent = (offer.count ?? 0).toLocaleString(document.documentElement.lang);
    }
  }
}

function offersFor({ branch, upstream, incoming, outgoing, hasCommits, hasRemote, stashes }: RepoState): Record<ToolbarAction, Offer> {
  const noCommits = !hasCommits && S.noCommits;
  const noRemote = !hasRemote && S.noRemote;
  const noBranch = !branch && S.noBranch;
  const waiting = (count: number) => (count ? `\n${format(S.waiting, count)}` : '');
  return {
    fetch: { hint: S.fetchHint, reason: noRemote },
    pull: {
      hint: format(S.pullHint, upstream?.name ?? '', branch ?? '') + waiting(incoming),
      // The upstream may be a local branch, so a remote is not needed.
      reason: noCommits || noBranch || (!upstream && (noRemote || S.noUpstream)),
      count: incoming,
    },
    push: {
      hint: format(S.pushHint, branch ?? '') + (outgoing === null ? `\n${format(S.pushNew, branch ?? '')}` : waiting(outgoing ?? 0)),
      reason: noCommits || noBranch || noRemote,
      count: outgoing ?? 0,
    },
    branch: { hint: S.branchHint, reason: noCommits },
    stash: { hint: S.stashHint, reason: noCommits },
    popStash: { hint: format(S.popHint, stashes), reason: !stashes && S.noStash, count: stashes },
  };
}

function icon(path: string): Element {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', path);
  svg.append(shape);
  return svg;
}
