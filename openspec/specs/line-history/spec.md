# line-history Specification

## Purpose

Defines how the commits that changed selected lines or a file are found, and how the sidebar lists them.

## Requirements

### Requirement: History of selected lines
The user SHALL be able to list the commits that changed the lines selected in an editor, newest first, starting at the checked-out commit and across renames of the file. Commits that only changed other lines of the file SHALL NOT be listed.

#### Scenario: Change elsewhere in the file
- **WHEN** a commit changed only lines outside of the selection
- **THEN** it is not listed

#### Scenario: Renamed file
- **WHEN** the file had another name in the past
- **THEN** the commits from before the rename are listed too

#### Scenario: Old version
- **WHEN** the user selects lines in an old version that Noosphere opened in the diff editor
- **THEN** the history starts at the commit of that version

### Requirement: History of a file
Without a selection, the user SHALL be able to list the commits that changed the file, across renames.

#### Scenario: Nothing selected
- **WHEN** nothing is selected and the user opens the context menu of the editor
- **THEN** it offers the history of the file instead of the lines

### Requirement: Uncommitted changes
Lines SHALL be found in the last commit even if uncommitted or unsaved changes moved them. If the selected lines or the file are not committed yet, a message SHALL say so.

#### Scenario: Lines moved
- **WHEN** ten unsaved lines were added above the selection
- **THEN** the list shows the history of the selected code, not of the lines that had these numbers before

#### Scenario: Only new lines
- **WHEN** none of the selected lines is committed yet
- **THEN** a message says so and no history is shown

### Requirement: List in the sidebar
The history SHALL be shown in a section of the Source Control sidebar that appears when it is needed and can be closed. Each commit SHALL show its message, date, author and what it changed in the lines, or in the file. The section SHALL say which lines of which file it shows.

#### Scenario: Close
- **WHEN** the user closes the section
- **THEN** it disappears from the sidebar until the next history

#### Scenario: Merge in the history of a file
- **WHEN** a merge only brought together changes to the file from both sides
- **THEN** it is not listed

#### Scenario: Merge of both sides
- **WHEN** a merge brought together changes to the selected lines from both sides
- **THEN** it is listed and says that both sides changed them

### Requirement: Open the diff
A click on a commit SHALL open the diff of the file for that commit at the first changed line, a click on a changed line at that line.

#### Scenario: Commit that renamed the file
- **WHEN** the user clicks a commit that renamed and changed the file
- **THEN** the diff compares the old name with the new one

### Requirement: Stop the search
Commits SHALL appear while Git is still searching, and the user SHALL be able to stop it and keep the commits found so far.

#### Scenario: Stopped search
- **WHEN** the user stops a running search
- **THEN** it ends, the commits found so far stay visible, and the section says that the list is not complete
