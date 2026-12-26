import { findTickets, type JiraSite, type Ticket } from '../jira.ts';
import { S, format, h } from './dom.ts';

let site: JiraSite | null = null;

export function setJira(next: JiraSite | null): void {
  site = next;
}

/** The tickets named in the texts, each once. */
export function ticketsIn(texts: string[]): Ticket[] {
  const tickets = texts.flatMap((text) => (site ? findTickets(text, site) : []));
  return [...new Map(tickets.map((ticket) => [ticket.key, ticket])).values()];
}

/** A link that VS Code opens in the browser. */
export function ticketLink({ key, url }: Ticket, ...content: (Node | string)[]): HTMLAnchorElement {
  return h('a', { className: 'ticket', href: url, title: format(S.openTicket, key) }, ...content);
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
