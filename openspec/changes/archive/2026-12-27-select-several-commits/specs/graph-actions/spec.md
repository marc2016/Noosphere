## ADDED Requirements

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
