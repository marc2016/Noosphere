## ADDED Requirements

### Requirement: Entry in the Source Control view
Noosphere SHALL add a section to VS Code's Source Control view with buttons that open the graph, the history search, the branch comparison and the changed files in the Noosphere editor tab.

#### Scenario: Open the graph
- **WHEN** the user clicks the button for the graph in the Source Control view
- **THEN** the graph opens as an editor tab

### Requirement: Graph columns
The graph SHALL show for each commit the lanes, the names of branches and tags, the first line of the message, the date with time, the author and the short commit ID. Where the tab is too narrow, the commit ID and then the author SHALL be left out.

#### Scenario: Wide tab
- **WHEN** the graph has enough room
- **THEN** all columns are visible under their titles

### Requirement: Branch filter
The user SHALL be able to limit the graph to one or more branches and remote branches. The graph SHALL then show only commits reachable from these, and SHALL show everything again when the filter is reset. Changing the repository SHALL reset the filter.

#### Scenario: One branch
- **WHEN** the user chooses one branch
- **THEN** commits that are not reachable from it are not shown

#### Scenario: Chosen branch deleted
- **WHEN** the only chosen branch is deleted
- **THEN** the graph shows all branches again

## MODIFIED Requirements

### Requirement: Commit details
Selecting a commit SHALL open a panel on the right with its message, date, author, committer, id, parents and changed files. The user SHALL be able to close the panel. A merge SHALL be compared with its first parent. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Open a changed file
- **WHEN** the user clicks a changed file of a commit
- **THEN** the diff editor shows the file before and after that commit

#### Scenario: Close the panel
- **WHEN** the user closes the panel
- **THEN** no commit is selected and the graph uses the whole width
