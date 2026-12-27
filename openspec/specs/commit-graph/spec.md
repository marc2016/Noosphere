# commit-graph Specification

## Purpose

Defines what the commit graph shows, how it stays current, and what a selected commit shows.

## Requirements

### Requirement: Graph of all branches
The graph SHALL show the commits of all branches, remote branches and tags and of a detached HEAD, newest first, with lanes that connect each commit to its parents. Branches, remote branches and tags SHALL be shown at the commit they point to, with the checked-out one marked. Stashes SHALL NOT be shown.

#### Scenario: Unmerged branch
- **WHEN** a repository has a branch that is not merged into the checked-out one
- **THEN** the commits of both branches are in the graph

#### Scenario: Stash
- **WHEN** a repository has a stash
- **THEN** its commits are not in the graph

### Requirement: Graph limit
The graph SHALL show at most `noosphere.maxGraphCommits` commits, 50,000 by default, and SHALL say so when there are more.

#### Scenario: More commits than the limit
- **WHEN** a repository has more commits than the limit
- **THEN** the graph shows the newest ones up to the limit, and a notice says that the search still covers all of them

### Requirement: Graph stays current
The graph SHALL reload on its own when a branch, a tag or HEAD changes, and SHALL keep showing the old state until the new one is loaded.

#### Scenario: New commit
- **WHEN** a commit is made while the graph is open
- **THEN** the commit appears without a manual refresh

### Requirement: Commit details
Selecting a commit SHALL open a panel on the right with its title, author, age, date, short id, message and changed files. The user SHALL be able to close the panel. A merge SHALL be compared with its first parent. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Open a changed file
- **WHEN** the user clicks a changed file of a commit
- **THEN** the diff editor shows the file before and after that commit

#### Scenario: Close the panel
- **WHEN** the user closes the panel
- **THEN** no commit is selected and the graph uses the whole width

### Requirement: Shallow clones are pointed out
In a shallow clone, Noosphere SHALL say that older history is missing and how to fetch it.

#### Scenario: Shallow clone
- **WHEN** the opened repository is a shallow clone
- **THEN** a notice names `git fetch --unshallow`

### Requirement: Entry in the Source Control view
Noosphere SHALL add a section to VS Code's Source Control view with buttons that open the graph, the history search, the branch comparison and the changed files in the Noosphere editor tab.

#### Scenario: Open the graph
- **WHEN** the user clicks the button for the graph in the Source Control view
- **THEN** the graph opens as an editor tab

### Requirement: Graph columns
The graph SHALL show for each commit the lanes, the names of branches and tags, the first line of the message, the date with time, the author and the short commit ID. Where the tab is too narrow, the commit ID and then the author SHALL be left out. A text that is longer than its column SHALL be shortened instead of running into the next one.

#### Scenario: Wide tab
- **WHEN** the graph has enough room
- **THEN** all columns are visible under their titles

#### Scenario: English dates
- **WHEN** VS Code runs in English
- **THEN** date and author do not overlap

### Requirement: Branch filter
The user SHALL be able to limit the graph to one or more branches and remote branches. The graph SHALL then show only commits reachable from these, and SHALL show everything again when the filter is reset. Changing the repository SHALL reset the filter.

#### Scenario: One branch
- **WHEN** the user chooses one branch
- **THEN** commits that are not reachable from it are not shown

#### Scenario: Chosen branch deleted
- **WHEN** the only chosen branch is deleted
- **THEN** the graph shows all branches again

### Requirement: More details on request
The full date, the addresses of author and committer, the committer's date if it differs, the full id and the parents SHALL be shown on request. Once shown, they SHALL stay visible for other commits until the user hides them.

#### Scenario: Next commit
- **WHEN** the user has opened the further details and selects another commit
- **THEN** the further details of that commit are visible

### Requirement: Long messages are shortened
A message that needs more than two lines SHALL be shortened, and the user SHALL be able to show all of it.

#### Scenario: Short message
- **WHEN** the message fits into two lines
- **THEN** it is shown completely and nothing offers to show more

#### Scenario: Match in the message
- **WHEN** the message contains a match of the current search
- **THEN** it is shown completely

### Requirement: Changed files by folder
The commit details SHALL group the changed files by folder and SHALL show the number of files and the total of added and removed lines. The user SHALL be able to close a folder and to switch to a list without folders, which SHALL stay chosen for other commits.

#### Scenario: Files in several folders
- **WHEN** a commit changes `src/a.ts`, `src/b.ts` and `package.json`
- **THEN** `a.ts` and `b.ts` are listed under `src`, and `package.json` under the top level after them

#### Scenario: Plain list
- **WHEN** the user switches to the list and selects another commit
- **THEN** the files of that commit are listed without folders, each with its path

### Requirement: Where a commit is contained
The commit details SHALL name the first tag that contains the commit and the branches that contain it, the checked-out one first. The first tag SHALL be the one at the oldest commit. Further branches, remote branches and tags SHALL be shown on request. If no tag or no branch contains the commit, the details SHALL say so. The branch filter SHALL NOT limit this.

#### Scenario: Released commit
- **WHEN** the user selects a commit that is contained in the tags `v0.5.0` and `v0.6.0`
- **THEN** the details say that it was first in `v0.5.0`

#### Scenario: Old version tagged late
- **WHEN** an older commit that contains the selected one is tagged after a newer one
- **THEN** the tag at the older commit is named as the first

#### Scenario: Not merged yet
- **WHEN** the user selects a commit that is only on the branch `feature`
- **THEN** the details list `feature` and not `main`, and say that no tag contains it

#### Scenario: Branch merged while the details are open
- **WHEN** a branch with the selected commit is merged into `main`
- **THEN** the details list `main` without selecting the commit again

### Requirement: Several selected commits
The user SHALL be able to select several commits in the graph. A click with Ctrl, or Cmd on a Mac, SHALL add a commit to the selection or take it out. A click with Shift, or an arrow key with Shift, SHALL select everything from the commit chosen before up to the new one. A plain click SHALL select only that commit. The panel on the right SHALL list the selected commits, and the selection SHALL survive a reload of the graph.

#### Scenario: Separate commits
- **WHEN** the user clicks a commit and then another one with Ctrl or Cmd
- **THEN** both are selected, and those in between are not

#### Scenario: Range
- **WHEN** the user clicks a commit and then another one with Shift
- **THEN** both and all rows in between are selected

#### Scenario: Back to one
- **WHEN** several commits are selected and the user clicks one of them
- **THEN** only this one is selected and its details are shown

### Requirement: Difference between two selected commits
If exactly two commits are selected, the panel SHALL list the files that differ from the lower to the upper one in the graph. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Two commits
- **WHEN** two commits are selected
- **THEN** the panel shows the files that differ between them, with added and removed lines

#### Scenario: Three commits
- **WHEN** three commits are selected
- **THEN** the panel says that two are needed for a comparison
