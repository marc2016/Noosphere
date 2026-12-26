## ADDED Requirements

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
