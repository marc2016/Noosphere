# Spec Delta

## MODIFIED Requirements

### Requirement: Commit details
Selecting a commit SHALL open a panel on the right with its title, author, age, date, short id, message and changed files. The user SHALL be able to close the panel. A merge SHALL be compared with its first parent. Selecting a file SHALL open its difference in VS Code's diff editor.

#### Scenario: Open a changed file
- **WHEN** the user clicks a changed file of a commit
- **THEN** the diff editor shows the file before and after that commit

#### Scenario: Close the panel
- **WHEN** the user closes the panel
- **THEN** no commit is selected and the graph uses the whole width

## ADDED Requirements

### Requirement: More details on request
The full date, the addresses of author and committer, the committer's date if it differs, the full id and the parents SHALL be shown on request. Once shown, they SHALL stay visible for other commits until the user hides them.

#### Scenario: Next commit
- **WHEN** the user has opened the further details and selects another commit
- **THEN** the further details of that commit are visible

### Requirement: Long messages are shortened
A message that needs more than two lines SHALL be shortened, and the user SHALL be able to show all of it.

#### Scenario: Short message
- **WHEN** the message fits into two lines
- **THEN** it is shown completely and nothing offers to show more

#### Scenario: Match in the message
- **WHEN** the message contains a match of the current search
- **THEN** it is shown completely

### Requirement: Changed files by folder
The commit details SHALL group the changed files by folder and SHALL show the number of files and the total of added and removed lines. The user SHALL be able to close a folder and to switch to a list without folders, which SHALL stay chosen for other commits.

#### Scenario: Files in several folders
- **WHEN** a commit changes `src/a.ts`, `src/b.ts` and `package.json`
- **THEN** `a.ts` and `b.ts` are listed under `src`, and `package.json` under the top level after them

#### Scenario: Plain list
- **WHEN** the user switches to the list and selects another commit
- **THEN** the files of that commit are listed without folders, each with its path
