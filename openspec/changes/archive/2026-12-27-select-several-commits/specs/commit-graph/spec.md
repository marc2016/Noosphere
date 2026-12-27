## ADDED Requirements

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
