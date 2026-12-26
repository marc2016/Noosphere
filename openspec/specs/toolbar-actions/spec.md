# toolbar-actions Specification

## Purpose

Defines the bar at the top of the view: what it shows about the checked-out branch and the Git actions it offers for the whole repository.

## Requirements

### Requirement: State of the checked-out branch
The top of every view SHALL show the checked-out branch and its upstream, how many commits of the upstream are missing locally, and how many local commits the remote does not have. It SHALL follow changes made outside of Noosphere without a manual refresh.

#### Scenario: Ahead and behind
- **WHEN** the upstream has two commits that are missing locally and the branch has one that the remote does not have
- **THEN** Pull shows 2 and Push shows 1

#### Scenario: Detached HEAD
- **WHEN** no branch is checked out
- **THEN** the bar says so, and Pull and Push are disabled

### Requirement: Buttons that cannot work
A button whose action cannot work in the current state SHALL be disabled and SHALL give the reason in its tooltip. While an action runs, all of them SHALL be disabled.

#### Scenario: No remote
- **WHEN** the repository has no remote
- **THEN** Fetch, Pull and Push are disabled

### Requirement: Fetch
The user SHALL be able to fetch from all remotes. Fetching SHALL change neither local branches nor files.

#### Scenario: New commits
- **WHEN** a remote has new commits and the user fetches
- **THEN** they appear in the graph and are counted on Pull

### Requirement: Pull
The user SHALL be able to bring the upstream's new commits into the checked-out branch. If both sides have new commits, Noosphere SHALL ask before it merges.

#### Scenario: Only behind
- **WHEN** the branch has no commits of its own and the user pulls
- **THEN** the branch is moved to the upstream's latest commit without a merge commit

#### Scenario: Diverged
- **WHEN** both sides have new commits and the user pulls
- **THEN** a question names both branches, and only a yes merges them

#### Scenario: Conflict
- **WHEN** the merge stops at a conflict
- **THEN** a message offers to open the Source Control view or to abort, which restores the state before

#### Scenario: Uncommitted changes in the way
- **WHEN** pulling would overwrite uncommitted changes
- **THEN** the branch and the changes stay as they are and Git's reason is shown

### Requirement: Push
The user SHALL be able to push the checked-out branch under the same rules as from the context menu of the graph.

#### Scenario: Branch that is not on the remote yet
- **WHEN** the user pushes a branch without an upstream and confirms
- **THEN** it exists on the remote and has it as its upstream

### Requirement: Create a branch
The user SHALL be able to create a branch at the checked-out commit and switch to it.

#### Scenario: New branch
- **WHEN** the user enters a valid name
- **THEN** the branch exists, is checked out and keeps uncommitted changes

### Requirement: Stash
The user SHALL be able to put all uncommitted changes aside, including untracked files, and to bring the latest ones back. The number of stashes SHALL be shown.

#### Scenario: Stash and pop
- **WHEN** the user stashes and then pops
- **THEN** the changes and the untracked files are back and the stash is gone

#### Scenario: Nothing to stash
- **WHEN** there are no uncommitted changes
- **THEN** a message says so and no stash is created

#### Scenario: Stash conflicts
- **WHEN** the stash conflicts with commits made since
- **THEN** a message says so and the stash is kept
