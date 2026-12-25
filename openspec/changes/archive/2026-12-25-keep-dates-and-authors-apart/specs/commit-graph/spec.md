## MODIFIED Requirements

### Requirement: Graph columns
The graph SHALL show for each commit the lanes, the names of branches and tags, the first line of the message, the date with time, the author and the short commit ID. Where the tab is too narrow, the commit ID and then the author SHALL be left out. A text that is longer than its column SHALL be shortened instead of running into the next one.

#### Scenario: Wide tab
- **WHEN** the graph has enough room
- **THEN** all columns are visible under their titles

#### Scenario: English dates
- **WHEN** VS Code runs in English
- **THEN** date and author do not overlap
