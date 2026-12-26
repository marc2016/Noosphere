## ADDED Requirements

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
