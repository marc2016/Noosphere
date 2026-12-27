# graph-actions Specification

## Purpose

Defines the Git actions that the graph offers for commits, branches and tags, and how it protects the user from losing work.

## Requirements

### Requirement: Context menu that fits its target
A right-click in the graph SHALL open a menu with the actions for the branch, remote branch or tag under the pointer, and otherwise for the commit of that row. Actions that cannot apply to the target SHALL be left out.

#### Scenario: Branch under the pointer
- **WHEN** the user right-clicks the name of a branch that is not checked out
- **THEN** the menu offers to switch to it, merge it, rename it, push it, delete it and copy its name

#### Scenario: Checked-out branch
- **WHEN** the user right-clicks the name of the checked-out branch
- **THEN** the menu does not offer to switch to it, merge it or delete it

#### Scenario: Rest of the row
- **WHEN** the user right-clicks a commit outside of a branch or tag name
- **THEN** the menu offers the actions for the commit

#### Scenario: Keyboard
- **WHEN** a commit is selected and the user presses the key for the context menu
- **THEN** the menu for that commit opens

### Requirement: Switch branches
The user SHALL be able to switch to a branch from the graph. For a remote branch, Noosphere SHALL switch to the local branch of the same name, and SHALL create it with the remote branch as its upstream if it does not exist.

#### Scenario: Remote branch without a local one
- **WHEN** the user switches to `origin/feature` and there is no local `feature`
- **THEN** `feature` is created, tracks `origin/feature` and is checked out

#### Scenario: Uncommitted changes in the way
- **WHEN** switching would overwrite uncommitted changes
- **THEN** the branch is not switched, the changes are kept and Git's reason is shown

### Requirement: Check out a commit or tag
The user SHALL be able to check out a commit or a tag, which detaches HEAD.

#### Scenario: Check out a tag
- **WHEN** the user checks out a tag
- **THEN** its commit is checked out and the graph shows a detached HEAD there

### Requirement: Create branches and tags
The user SHALL be able to create a branch or a tag at any commit of the graph. A new branch SHALL be checked out. A tag with a message SHALL be annotated, one without SHALL be lightweight. An invalid or already used name SHALL be refused while it is typed.

#### Scenario: Tag an old commit
- **WHEN** the user creates the tag `v1.0` at an old commit without a message
- **THEN** the lightweight tag `v1.0` points to that commit and appears in the graph

#### Scenario: Name already used
- **WHEN** the user types the name of an existing branch for a new branch
- **THEN** the input says that the name is taken and cannot be confirmed

#### Scenario: Cancelled input
- **WHEN** the user cancels any of the inputs
- **THEN** nothing is created

### Requirement: Bring in changes
The user SHALL be able to merge a branch or remote branch into the checked-out branch, and to cherry-pick or revert a commit on it. Each SHALL ask first and name the checked-out branch. Cherry-pick and revert SHALL NOT be offered for merge commits.

#### Scenario: Merge
- **WHEN** the user merges `feature` while `main` is checked out and confirms
- **THEN** `main` contains the commits of `feature`

#### Scenario: Conflict
- **WHEN** a merge, cherry-pick or revert stops at a conflict
- **THEN** a message says so and offers to open the Source Control view or to abort, which restores the state before

### Requirement: Rename and delete
The user SHALL be able to rename a local branch and to delete a local branch or tag. Deleting SHALL ask first. A branch with commits that are not merged SHALL be deleted only after a second confirmation that says so. Nothing SHALL be deleted on a remote.

#### Scenario: Unmerged branch
- **WHEN** the user deletes a branch that is not fully merged and confirms once
- **THEN** the branch still exists and a second question warns that its commits may be lost

### Requirement: Push a branch or tag
The user SHALL be able to push a branch or a tag after a confirmation that names the remote. With several remotes the user SHALL choose one. A branch without an upstream SHALL get one. A push SHALL never be forced.

#### Scenario: Push a tag
- **WHEN** the user pushes a tag and confirms
- **THEN** the tag exists on the chosen remote

#### Scenario: No remote
- **WHEN** the repository has no remote
- **THEN** a message says so and nothing is pushed

### Requirement: Copy from the graph
The user SHALL be able to copy the full ID and the message of a commit, and the name of a branch or tag.

#### Scenario: Copy the commit ID
- **WHEN** the user copies the ID of a commit
- **THEN** the clipboard holds the full ID

### Requirement: Result of an action
After an action the graph SHALL show the new state without a manual refresh. If Git refuses an action, Noosphere SHALL show Git's reason.

#### Scenario: Branch deleted
- **WHEN** a branch was deleted from the menu
- **THEN** its name disappears from the graph

### Requirement: Actions for several commits
For several selected commits, the panel and the context menu of a selected commit SHALL offer to cherry-pick all, revert all, and copy all IDs or messages. Cherry-pick SHALL start with the lowest commit in the graph and revert with the uppermost, both after a confirmation. They SHALL NOT be possible if a merge is selected or no branch is checked out. Commits whose changes are already there SHALL be skipped.

#### Scenario: Cherry-pick
- **WHEN** the user cherry-picks three selected commits and confirms
- **THEN** the current branch has three new commits in the same order

#### Scenario: Right-click outside the selection
- **WHEN** several commits are selected and the user right-clicks another one
- **THEN** the menu is about that commit only

### Requirement: Conflict among several commits
If one of several commits conflicts, Noosphere SHALL offer to continue with the rest once the conflict is resolved, and to abort. Aborting SHALL go back to the state before the first commit, unless other commits were made in the meantime, which SHALL be pointed out. If Git refuses one of the commits, all SHALL be undone and the reason SHALL be shown.

#### Scenario: Continue
- **WHEN** the second of three commits conflicts, and the user resolves and stages it and continues
- **THEN** all three commits are on the branch

#### Scenario: Abort
- **WHEN** the second of three commits conflicts and the user aborts
- **THEN** the branch is where it was before
