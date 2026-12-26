import { findTickets, type JiraSite, type Ticket } from '../jira.ts';
import { S, format, h } from './dom.ts';

let site: JiraSite | null = null;
let connected = false;
/** Names from Jira by key, and the tickets that were asked for already. */
let names = new Map<string, string>();
let asked = new Set<string>();
let problem = '';

export function setJira(next: JiraSite | null, isConnected: boolean): void {
  site = next;
  connected = isConnected;
  names = new Map();
  asked = new Set();
  problem = '';
}

export function setNames(url: string, found: Record<string, string>, error = ''): void {
  if (url !== site?.url) return;
  for (const [key, name] of Object.entries(found)) names.set(key, name);
  problem = error;
}

export const nameOf = (key: string) => names.get(key);
export const jiraState = () => ({ connected, problem });

/** Asks Jira for the names that are not known yet. */
export function requestNames(tickets: { key: string }[], ask: (keys: string[]) => void): void {
  if (!connected) return;
  const keys = tickets.map(({ key }) => key).filter((key) => !asked.has(key));
  for (const key of keys) asked.add(key);
  if (keys.length) ask(keys);
}

/** Whether tickets are linked at all. */
export const hasJira = () => site !== null;

/** The tickets named in the texts, each once. */
export function ticketsIn(texts: string[]): Ticket[] {
  const tickets = texts.flatMap((text) => (site ? findTickets(text, site) : []));
  return [...new Map(tickets.map((ticket) => [ticket.key, ticket])).values()];
}

/** A link that VS Code opens in the browser. */
export function ticketLink({ key, url }: Pick<Ticket, 'key' | 'url'>, ...content: (Node | string)[]): HTMLAnchorElement {
  return h('a', { className: 'ticket', href: url, title: [names.get(key), format(S.openTicket, key)].filter(Boolean).join('\n') }, ...content);
}

/** The text with its tickets as links and every match of the pattern in <mark>. */
export function linked(text: string, pattern?: RegExp): (Node | string)[] {
  const tickets = site ? findTickets(text, site) : [];
  const marks = pattern ? Array.from(text.matchAll(pattern), ({ 0: match, index }) => ({ start: index, end: index + match.length })) : [];
  // A match may begin inside a ticket and end behind it, so each piece takes its share of the matches.
  const piece = (from: number, to: number): (Node | string)[] => {
    const parts: (Node | string)[] = [];
    let at = from;
    for (const { start, end } of marks) {
      if (end <= from || start >= to) continue;
      parts.push(text.slice(at, Math.max(start, from)), h('mark', {}, text.slice(Math.max(start, from), Math.min(end, to))));
      at = Math.min(end, to);
    }
    return [...parts, text.slice(at, to)];
  };
  const parts: (Node | string)[] = [];
  let at = 0;
  for (const ticket of tickets) {
    parts.push(...piece(at, ticket.start), ticketLink(ticket, ...piece(ticket.start, ticket.end)));
    at = ticket.end;
  }
  return [...parts, ...piece(at, text.length)];
}
