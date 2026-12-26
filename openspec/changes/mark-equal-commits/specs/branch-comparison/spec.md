## ADDED Requirements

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
