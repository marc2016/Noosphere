# branch-comparison Specification

## Purpose

Defines how two branches or tags are compared, by their commits and by their files.

## Requirements

### Requirement: Choose two sides
The user SHALL be able to choose any two branches, remote branches or tags, or a detached HEAD, and to swap them. At first, `main` or `master` SHALL be compared with the checked-out branch, or, when that is itself checked out, with another branch, as far as these exist.

#### Scenario: Feature branch checked out
- **WHEN** a branch other than `main` is checked out and the user opens the comparison
- **THEN** `main` is compared with the checked-out branch

### Requirement: Commits of one side only
The comparison SHALL list, for each side, the commits that the other side does not have, and their number.

#### Scenario: Diverged branches
- **WHEN** each of two branches has a commit that the other lacks
- **THEN** each commit is listed under its own branch

### Requirement: Equal commits
The comparison SHALL mark commits that make the same change on both sides although their IDs differ, and SHALL NOT count them as commits that the other side lacks. It SHALL tell how many there are. Selecting one SHALL highlight its counterpart on the other side. Merges and empty commits SHALL NOT be marked.

#### Scenario: Cherry-picked commit
- **WHEN** a commit of one side was taken over by cherry-pick on the other
- **THEN** both commits are marked and neither counts towards the number of commits on only one side

#### Scenario: Reworded commit
- **WHEN** the message of the cherry-picked commit was changed
- **THEN** both commits are still marked

#### Scenario: Same message, different change
- **WHEN** both sides have a commit with the same message but different changes
- **THEN** neither is marked

#### Scenario: Find the counterpart
- **WHEN** the user selects a marked commit
- **THEN** its counterpart is highlighted and scrolled into view in the other list

### Requirement: Differing files
The comparison SHALL list the files that changed on the second side since the common ancestor, or, on request, the files in which the two sides differ directly. Without a common ancestor, only the direct difference SHALL be offered, and the comparison SHALL say so. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Change on the first side only
- **WHEN** a file changed only on the first side since the common ancestor
- **THEN** it is listed in the direct difference, but not in the changes since the common ancestor

#### Scenario: Unrelated histories
- **WHEN** the two sides have no common ancestor
- **THEN** the comparison shows the direct difference and says that there is no common ancestor

### Requirement: Files-only view
Noosphere SHALL offer a view that shows only the files that differ between two chosen sides, starting with the direct difference. It SHALL share the chosen sides with the comparison. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Changed files between two branches
- **WHEN** the user opens the view and chooses two branches
- **THEN** it lists the files that differ between them, without any commits

#### Scenario: Open a file
- **WHEN** the user clicks a file in the list
- **THEN** the diff editor shows the file on both branches

### Requirement: Search within the comparison
A search started in the comparison SHALL stay in the comparison and cover the two chosen sides. The filters of the search SHALL apply. When a side changes, the search SHALL be repeated for the new sides.

#### Scenario: Search from the comparison
- **WHEN** the user searches for `code:discount` while the comparison is open
- **THEN** the comparison stays open and shows the result for its two sides

#### Scenario: Other side chosen
- **WHEN** a search is shown and the user chooses another branch
- **THEN** the result is replaced by the one for the new pair

### Requirement: Occurrences on each side
For a word in the files, the comparison SHALL show for each side in how many lines and files the word occurs, or that it does not occur.

#### Scenario: Word on one side only
- **WHEN** the word occurs in the files of the second side but not in those of the first
- **THEN** the first side says that it does not occur and the second side names the number of lines and files

### Requirement: Commits that made the difference
While a search is shown, the list of each side SHALL contain only the matching commits that the other side does not have, and state how many of all its commits these are. For a word in the files, these are the commits that changed how often it occurs, each with the number of occurrences added and removed. Clearing the search SHALL bring all commits back.

#### Scenario: Word removed on one side
- **WHEN** the word existed in the common ancestor and a commit on the first side removed it
- **THEN** that commit is listed on the first side with the number of removed occurrences

#### Scenario: Lines in the details
- **WHEN** the user selects a listed commit
- **THEN** its details show the lines that contain the word

#### Scenario: No difference
- **WHEN** no commit on either side changed the word
- **THEN** the comparison says so

### Requirement: Merge conflicts in advance
The comparison SHALL say whether the second side could be merged into the base without conflicts. If not, it SHALL list the files that would conflict, with the reason and, for text files changed or added on both sides, the number of conflicting places. Selecting a file SHALL open its difference between the two sides. The check SHALL change neither the repository nor the working directory. If the installed Git cannot do the check, the comparison SHALL say so and otherwise work as usual.

#### Scenario: Same lines changed on both sides
- **WHEN** both sides changed the same lines of a file at two places
- **THEN** the comparison lists the file as changed on both sides, with 2 places

#### Scenario: Deleted on one side
- **WHEN** one side deleted a file that the other side changed
- **THEN** the comparison lists the file and says on which side it was deleted

#### Scenario: No conflicts
- **WHEN** both sides changed different files
- **THEN** the comparison says that the merge works without conflicts

#### Scenario: Already merged
- **WHEN** the base contains every commit of the second side
- **THEN** the comparison says that there is nothing left to merge

#### Scenario: Uncommitted changes
- **WHEN** the working directory has uncommitted changes during the check
- **THEN** they are left as they were
