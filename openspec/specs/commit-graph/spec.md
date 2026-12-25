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
Selecting a commit SHALL show its message, author, date, id, parents and changed files. A merge SHALL be compared with its first parent. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Open a changed file
- **WHEN** the user clicks a changed file of a commit
- **THEN** the diff editor shows the file before and after that commit

### Requirement: Shallow clones are pointed out
In a shallow clone, Noosphere SHALL say that older history is missing and how to fetch it.

#### Scenario: Shallow clone
- **WHEN** the opened repository is a shallow clone
- **THEN** a notice names `git fetch --unshallow`
