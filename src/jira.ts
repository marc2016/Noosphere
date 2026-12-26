/** Finds Jira tickets in texts. Free of VS Code and the DOM, so that every view can use it. */

export interface JiraSite {
  /** Address of Jira without a slash at the end. */
  url: string;
  /** Keys of the projects to link. Empty for all. */
  projects: string[];
}

export interface Ticket {
  key: string;
  url: string;
  /** Where the key stands in the text. */
  start: number;
  end: number;
}

/** Reads the values of the settings. Null without a usable address. */
export function jiraSite(address: unknown, projects: unknown): JiraSite | null {
  if (typeof address !== 'string' || !URL.canParse(address.trim())) return null;
  const { protocol, origin, pathname } = new URL(address.trim());
  if (protocol !== 'https:' && protocol !== 'http:') return null;
  // Someone may have copied the address of a ticket. A server can also be in a folder, such as /jira.
  const path = pathname.replace(/\/browse(\/.*)?$/, '').replace(/\/+$/, '');
  const keys = Array.isArray(projects) ? projects.filter((project) => typeof project === 'string').map((project) => project.trim()) : [];
  return { url: origin + path, projects: keys.filter(Boolean) };
}

export function findTickets(text: string, { url, projects }: JiraSite): Ticket[] {
  // Only a list of projects makes sure that "abc-123" is meant as a ticket.
  const project = projects.length ? `(?:${projects.map((key) => key.replace(/[^\p{L}\p{N}_]/gu, '\\$&')).join('|')})` : '[A-Z][A-Z0-9]+';
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${project}-[0-9]+(?![\\p{L}\\p{N}])`, projects.length ? 'giu' : 'gu');
  return Array.from(text.matchAll(pattern), ({ 0: match, index }) => {
    const key = match.toUpperCase();
    return { key, url: `${url}/browse/${key}`, start: index, end: index + match.length };
  });
}
