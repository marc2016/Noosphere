# Noosphere

A VS Code extension for exploring the history of a Git repository.

- **Graph:** the commits of all branches, remotes and tags, with date, author and commit ID. It can be limited to some branches and updates itself when a branch moves. A search started here marks the hits and jumps between them.
- **History search:** type `code:` and a word, such as `code:discount`, and see every commit, on any branch, that added it or removed it, with date, author and the affected lines. The summary tells when it was first added, when it was last removed, and whether it is in the checked-out version. Without `code:`, the search looks at message, author and commit ID. It can be [limited to files, authors and dates](#narrowing-the-search).
- **History of lines and files:** select lines in the editor and see every commit that changed them, listed in the sidebar with the changes. Without a selection, it is the history of the whole file.
- **Branch comparison:** the commits that exist only on one side, and the files that differ, either since the common ancestor or directly. Commits that make the same change on both sides, such as cherry-picks, are marked with `=` and not counted. A search in the comparison shows on which side a word occurs and [which commits made the difference](#searching-in-the-comparison). *Files* shows only the files that differ. Before you merge, the comparison names the files that would conflict, without touching the repository (needs Git 2.38 or newer).
- **Fetch, pull and push:** the bar at the top shows the checked-out branch and how many commits are waiting on either side. It also creates branches and stashes changes.
- **Actions in the graph:** right-click a commit, branch or tag to switch branches, create branches and tags, merge, cherry-pick, revert, rename, delete or push.
- **Jira links:** ticket keys such as `ABC-123` in commit messages and branch names open the ticket in the browser, once you have [set the address of Jira](#jira-links).

Clicking a commit opens a panel on the right with its message, author, date, tickets and changed files, grouped by folder. *More details* adds the committer, the full commit ID and the parents. The panel also names the branches that contain the commit and the first tag it was in. Clicking a file or a matching line opens VS Code's diff editor.

Files carry the same icons as in the Explorer: Noosphere uses the file icon theme that you chose in VS Code (`Preferences: File Icon Theme`).

To select several commits, click them with Ctrl (Cmd on a Mac), or with Shift for everything in between. For two commits, the panel shows the files that differ between them. All selected commits can be cherry-picked, reverted or copied at once.

## Installation

Download `noosphere-<version>.vsix` from the [latest release](https://github.com/marc2016/Noosphere/releases/latest). In VS Code, run `Extensions: Install from VSIX...` and choose the file, or use the command line:

```sh
code --install-extension noosphere-<version>.vsix
```

## Usage

Open it from the "Noosphere" section or the title bar of the Source Control view, from the status bar, or with these commands:

| Command | |
| --- | --- |
| `Noosphere: Open Git Graph` | Show the graph |
| `Noosphere: Search Complete History` | Go to the search |
| `Noosphere: Search Selection in Git History` | Also in the editor's context menu |
| `Noosphere: History of These Lines` | Also in the editor's context menu, for the selected lines |
| `Noosphere: History of This File` | Also in the editor's context menu, when nothing is selected |
| `Noosphere: Compare Two Branches` | Choose two branches or tags |
| `Noosphere: Show Changed Files Between Two Branches` | Only the files |

### Bar at the top

| Button | |
| --- | --- |
| Fetch | Get the news of all remotes. Your branches and files stay as they are. |
| Pull | Fetch, then bring the upstream's new commits into the checked-out branch. If both sides have new commits, Noosphere asks before it merges. It never rebases. |
| Push | Push the checked-out branch after a confirmation. A branch without an upstream gets one. |
| Branch | Create a branch at the checked-out commit and switch to it |
| Stash | Put all uncommitted changes aside, with untracked files |
| Pop | Bring the latest stash back. If it conflicts, the stash is kept. |

The numbers on Pull and Push are as of the last fetch.

### Context menu of the graph

| Right-click on | |
| --- | --- |
| Commit | Create a branch or tag here, check it out, cherry-pick, revert, copy ID or message |
| Several selected commits | Cherry-pick or revert all of them, copy their IDs or messages |
| Branch | Switch to it, merge it into the current branch, rename, push, delete, copy name |
| Remote branch | Switch to it as a local branch, merge it into the current branch, copy name |
| Tag | Check it out, push, delete, copy name |

Noosphere asks before it merges, cherry-picks, reverts, deletes or pushes. It never pushes by force and never deletes anything on a remote. If a merge, cherry-pick or revert stops at a conflict, it can be aborted. With several commits, you can also continue with the rest once the conflict is resolved, and aborting undoes all of them.

### Narrowing the search

Click into the search field to see all keywords and your last ten searches. Pick with the mouse or with the arrow keys and Enter.

| Keyword | Limits the search to | Examples |
| --- | --- | --- |
| `file:` | A folder, a file or a pattern | `file:src/`, `file:search.ts`, `file:*.ts` |
| `author:` | A part of the name or email address | `author:Ben`, `author:"Ben Vogt"` |
| `since:`, `until:` | A year, a month or a day, which is included | `since:2026`, `until:2026-01-31` |

The keywords can be combined and stand in front of `code:`, because everything after it is searched literally: `file:src/ author:Ben since:2026-01 code:discount`. They also work without `code:`, for the search in commit messages, and without any text. Several files or several authors mean any of them. A path with a slash starts at the root of the repository, while a name without one is found in every folder. Dates are compared with the author date.

First added, last added and last removed then only refer to what the search covers, which a line above the result names. A word that moved from another folder into the chosen one counts as added there.

Recent searches are kept per workspace on your computer. Remove them with ✕, the Delete key or *Remove all*.

### Searching in the comparison

A search started in *Compare* stays there and covers the two chosen sides. With `code:discount`, it shows for each side in how many lines and files the word occurs, and lists only the commits that added or removed it since the two went separate ways. Without `code:`, it lists the commits of both sides whose message, author or ID matches. The filters work as everywhere else. Empty the search field to see all commits again.

### Jira links

Enter the address of your Jira in the settings, for example:

```json
"noosphere.jira.url": "https://example.atlassian.net",
"noosphere.jira.projects": ["ABC"]
```

Keys in commit messages and in the names of branches and tags become links, and the commit details list all tickets of a commit. The list of projects is optional. Without it, everything that looks like a key in capital letters is linked, which includes `UTF-8`. With it, only these projects are linked, also in small letters as in `feature/abc-123`. For the links, Noosphere only opens the address and never talks to Jira itself.

To see which tickets were worked on between two commits, open one of them, choose *Jira tickets up to another commit…* in the menu `⋯` of its details and click the other. Or select both and choose *Jira tickets between the two*. Noosphere lists every ticket named after the older commit up to and including the newer one, with its commits, and copies the list on request, as links where the target knows them. For two branches or tags, use the button *Jira tickets* in the comparison.

To see the names of the tickets as well, run `Noosphere: Connect to Jira`:

- **Jira Cloud** asks for your email address and an [API token](https://id.atlassian.com/manage-profile/security/api-tokens). A token with the scope `read:jira-work` is enough.
- **Jira Data Center** asks for a personal access token from your profile in Jira.

VS Code keeps the token in the secret storage of your system. Noosphere only reads the names of tickets and changes nothing in Jira. `Noosphere: Remove Login to Jira` removes the token.

The interface is available in English and German and follows VS Code's display language.

### History of lines and files

The history appears as a section in the Source Control sidebar and starts at the checked-out commit. Click a commit to open the diff of the file, or a changed line to open it there. Renames are followed, and lines that you moved without committing are still found. For a merge of changes from both sides, Git does not show which lines the merge itself changed.

## What counts as a hit

A commit is listed when it changed how often the word occurs in a file. Commits that only edited a line around the word are left out. If a word left one file and appeared in another in the same commit, the hit is marked as *moved*. Merge commits are listed only for changes made in the merge itself. Stashes are not searched. While the branch filter is set, only those branches are searched.

`noosphere.maxGraphCommits` (default 50,000) limits the graph only, never the search.

## Development

What is planned or being worked on is kept in [GitHub Issues](https://github.com/marc2016/Noosphere/issues). Every task is done as an [OpenSpec](https://github.com/Fission-AI/OpenSpec) change linked to its issue; [`openspec/specs/`](openspec/specs/) describes what Noosphere does today. [`AGENTS.md`](AGENTS.md) explains how the two fit together.

Requires Node.js 22.18 or newer and Git 2.31 or newer.

```sh
npm install
npm run check     # types
npm test          # tests against temporary Git repositories
npm run build     # bundle into dist/, then press F5 in VS Code
npm run package   # noosphere.vsix
```

Install the package you built with `code --install-extension noosphere.vsix`.
