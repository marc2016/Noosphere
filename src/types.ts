/** Data and messages shared by the extension host and the webview. */

import type { JiraSite } from './jira.ts';

export interface Commit {
  hash: string;
  parents: string[];
  author: string;
  /** Author date, seconds since the epoch. */
  date: number;
  subject: string;
}

export type RefKind = 'head' | 'branch' | 'remote' | 'tag';

export interface Ref {
  kind: RefKind;
  /** Full name, e.g. refs/heads/main, or HEAD when detached. */
  id: string;
  name: string;
  hash: string;
  /** True for the checked-out branch (or a detached HEAD). */
  current: boolean;
}

/** What a right-click in the graph was made on. The "when" clauses in package.json read it. */
export interface MenuContext {
  noosphereTarget: 'commit' | 'commits' | 'branch' | 'remote' | 'tag';
  /** The commit of the row. */
  hash: string;
  /** All selected commits, newest first, if there are several. */
  hashes?: string[];
  /** Whether a merge is among the commits. */
  merge: boolean;
  /** Whether a branch is checked out, not only a commit. */
  onBranch: boolean;
  /** Id of the branch or tag. */
  ref?: string;
  /** True for the checked-out branch. */
  current?: boolean;
}

/** What can be done with several commits at once. */
export type CommitsAction = 'cherryPickAll' | 'revertAll' | 'copyHashes' | 'copyMessages';

/** The buttons of the bar at the top. */
export type ToolbarAction = 'fetch' | 'pull' | 'push' | 'branch' | 'stash' | 'popStash';

/** What the bar at the top shows. Counts are as of the last fetch. */
export interface RepoState {
  hasCommits: boolean;
  hasRemote: boolean;
  /** The checked-out branch. Missing when HEAD is detached. */
  branch?: string;
  /** Missing if the branch has none or it does not exist (any more). The remote is missing if it is a local branch. */
  upstream?: { id: string; name: string; remote?: string };
  /** Commits of the upstream that the branch does not have. */
  incoming: number;
  /** Whether the branch and its upstream both have commits of their own. */
  diverged: boolean;
  /** Commits that a push would bring to the remote, null if the branch is not there yet. Missing if the remote is not clear. */
  outgoing?: number | null;
  stashes: number;
}

/** Limits a search to some commits and files. Several files or authors mean any of them. */
export interface SearchFilters {
  /** Folders, files or patterns such as *.ts. */
  files?: string[];
  /** Parts of a name or an email address. */
  authors?: string[];
  /** Author dates in seconds since the epoch: from "since" on and before "until". */
  since?: number;
  until?: number;
}

export interface SearchOptions extends SearchFilters {
  query: string;
  /** 'commit' looks at the message, the author and the commit id. */
  scope: 'content' | 'commit';
  matchCase: boolean;
  wholeWord: boolean;
}

/** A search as it was typed. */
export interface RecentSearch {
  text: string;
  matchCase: boolean;
  wholeWord: boolean;
}

export interface HitLine {
  sign: '+' | '-';
  /** Line number in the new file for '+', in the old file for '-'. */
  line: number;
  /** Where to jump to in the new file. */
  target: number;
  text: string;
}

export interface HitFile {
  path: string;
  oldPath?: string;
  /** How many occurrences this commit added to / removed from the file. */
  added: number;
  removed: number;
  /** Git treats the file as binary, so occurrences cannot be counted. */
  binary?: 'added' | 'removed' | 'changed';
  lines: HitLine[];
}

export type HitKind = 'added' | 'removed' | 'moved' | 'commit';

export interface Hit {
  commit: Commit;
  kind: HitKind;
  added: number;
  removed: number;
  files: HitFile[];
}

/** First and last line, counted from 1. */
export interface LineRange {
  start: number;
  end: number;
}

/** What a commit changed in the lines or the file whose history is shown. */
export interface FileChange {
  commit: Commit;
  path: string;
  oldPath?: string;
  /** Git status letter: A, M, D, R. */
  status: string;
  binary: boolean;
  added: number;
  removed: number;
  /** The first changed lines. */
  lines: HitLine[];
}

/** How often the word occurs in the files of a commit. */
export interface Presence {
  files: number;
  lines: number;
}

/** What a search found on one side of a comparison. */
export interface SideHits {
  /** Missing for a search of commits. */
  presence: Presence | null;
  /** Commits that the other side does not have, newest first. */
  hits: Hit[];
}

export interface SidesResult {
  a: SideHits;
  b: SideHits;
}

export interface ChangedFile {
  /** Git status letter: A, M, D, R, C, T. */
  status: string;
  path: string;
  oldPath?: string;
  /** null for binary files. */
  added: number | null;
  removed: number | null;
}

/** A picture, or a character of a font. */
export type FileIcon = { url: string } | { character: string; font?: string; color?: string; size?: string };

/** The file icons chosen in VS Code. Names and extensions are in lower case and lead to the id of an icon. */
export interface FileIcons {
  icons: Record<string, FileIcon>;
  /** Id of the icon for files that nothing else fits. */
  file?: string;
  /** Tables of the theme itself, then of the languages. */
  names: Record<string, string>[];
  extensions: Record<string, string>[];
  /** The source is written as in CSS. */
  fonts: { id: string; src: string; weight?: string; style?: string }[];
}

export interface DiffRequest {
  from: string;
  to: string;
  path: string;
  oldPath?: string;
  /** Git status letter. A file that was added or deleted has only one side. */
  status: string;
  line?: number;
  labels?: [string, string];
}

export interface CommitDetail {
  hash: string;
  message: string;
  email: string;
  committer: string;
  committerEmail: string;
  /** Seconds since the epoch. */
  committerDate: number;
  /** The tree the files were compared with. */
  base: string;
  files: ChangedFile[];
}

/** Names of the branches and tags whose history includes a commit. */
export interface Containing {
  hash: string;
  /** The checked-out branch, if it contains the commit. */
  current?: string;
  /** The checked-out branch comes first. */
  branches: string[];
  remotes: string[];
  /** The oldest comes first. */
  tags: string[];
}

export interface Comparison {
  /** Commit ids of the two sides. */
  a: string;
  b: string;
  mergeBase: string | null;
  onlyA: Commit[];
  onlyB: Commit[];
  /** Changes on b since the common ancestor. Empty without one. */
  filesSinceBase: ChangedFile[];
  /** Direct difference between the two tips. */
  filesDirect: ChangedFile[];
}

/** A file that would conflict if b were merged into a. */
export interface Conflict {
  path: string;
  kind: 'bothChanged' | 'bothAdded' | 'deletedInA' | 'deletedInB' | 'other';
  /** Conflicting places in the text. 0 if there are none to count, as in binary files. */
  places: number;
}

/** What would happen if b were merged into a. */
export interface ConflictCheck {
  /** 'merged' if a already contains b, 'unrelated' without a common ancestor, 'unsupported' if Git is too old to tell. */
  state: 'clean' | 'conflicts' | 'merged' | 'unrelated' | 'unsupported';
  conflicts: Conflict[];
}

/** The tickets of all commits that "to" contains and "from" does not. */
export interface TicketRange {
  from: string;
  to: string;
  /** Neither contains the other, so the other direction has commits too. */
  diverged: boolean;
  /** Number of commits, and of those that name no ticket. */
  commits: number;
  without: number;
  tickets: { key: string; url: string; commits: Commit[] }[];
}

export interface Repo {
  root: string;
  name: string;
}

export type View = 'graph' | 'hits' | 'compare' | 'files';

export type ToWebview =
  | { type: 'repos'; repos: Repo[]; current: string | null }
  | { type: 'graphStart'; root: string; refs: Ref[]; filter: string[]; shallow: boolean }
  | { type: 'state'; state: RepoState }
  /** Where tickets are linked to, or null for no links. */
  | { type: 'jira'; site: JiraSite | null; connected: boolean }
  /** The file icons, or null for none. */
  | { type: 'fileIcons'; icons: FileIcons | null }
  /** Names of tickets in the Jira with that address. */
  | { type: 'names'; url: string; names: Record<string, string>; error?: string }
  /** Whether a button of the bar at the top is running. */
  | { type: 'busy'; action: ToolbarAction | null }
  | { type: 'commits'; commits: Commit[] }
  | { type: 'graphDone'; truncated: boolean }
  | { type: 'show'; view: View; search?: string }
  /** The last searches, newest first. */
  | { type: 'recent'; searches: RecentSearch[] }
  | { type: 'hits'; id: number; hits: Hit[] }
  | { type: 'searchDone'; id: number; presence: Presence | null; error?: string }
  | { type: 'detail'; detail: CommitDetail }
  | { type: 'containing'; containing: Containing }
  | { type: 'tickets'; id: number; range?: TicketRange; error?: string }
  /** Files that differ between two commits. */
  | { type: 'difference'; id: number; files?: ChangedFile[]; error?: string }
  | { type: 'comparison'; id: number; comparison?: Comparison; error?: string }
  | { type: 'conflicts'; id: number; check?: ConflictCheck; error?: string }
  | { type: 'sides'; id: number; result?: SidesResult; error?: string }
  /** Commits of the comparison that make the same change on both sides, each with its counterpart. */
  | { type: 'equal'; id: number; equal: Record<string, string> }
  | { type: 'error'; message: string };

export type FromWebview =
  | { type: 'ready' }
  | { type: 'selectRepo'; root: string }
  | { type: 'refresh' }
  | { type: 'action'; action: ToolbarAction }
  /** Ids of the branches to show and search. Empty for everything. */
  | { type: 'filter'; refs: string[] }
  /** Starts a search. The text is what was typed. */
  | { type: 'search'; id: number; options: SearchOptions; text: string }
  /** Removes a recent search, or all of them. */
  | { type: 'forget'; text?: string }
  | { type: 'cancelSearch' }
  | { type: 'detail'; hash: string }
  /** Asks which branches and tags contain a commit. */
  | { type: 'containing'; hash: string }
  /** Asks for the tickets between two commits. */
  | { type: 'tickets'; id: number; a: string; b: string }
  /** Asks which files differ between two commits. */
  | { type: 'difference'; id: number; from: string; to: string }
  /** The commits are given newest first. */
  | { type: 'commitsAction'; action: CommitsAction; hashes: string[] }
  /** Asks for the names of tickets. */
  | { type: 'names'; keys: string[] }
  | { type: 'connectJira' }
  | { type: 'compare'; id: number; a: string; b: string }
  /** Asks what would conflict if b were merged into a. */
  | { type: 'conflicts'; id: number; a: string; b: string }
  /** Searches both sides of a comparison. The text is what was typed, and missing when a search is repeated. */
  | { type: 'searchSides'; id: number; options: SearchOptions; a: string; b: string; text?: string }
  | { type: 'cancelSides' }
  | ({ type: 'openDiff' } & DiffRequest)
  | { type: 'copy'; text: string };

/** Messages of the history in the sidebar. */
export type ToHistory =
  /** Text that names the file and the lines, and the full path. */
  | { type: 'start'; title: string; path: string; ofLines: boolean }
  | { type: 'changes'; changes: FileChange[] }
  | { type: 'done'; note: string };

export type FromHistory =
  | { type: 'ready' }
  /** Opens the diff of a listed change, at a line of the new version. */
  | { type: 'open'; index: number; line?: number };
