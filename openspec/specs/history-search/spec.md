# history-search Specification

## Purpose

Defines how a word is searched in the complete history, which commits count as hits, and what the result says.

## Requirements

### Requirement: Search covers the complete history
The search SHALL cover every commit of all branches, remote branches and tags and of a detached HEAD, regardless of the graph limit. While the branch filter is set, it SHALL cover only commits reachable from the chosen branches, and the result SHALL say so. Stashes SHALL NOT be searched. The searched text SHALL be taken literally.

#### Scenario: Word on an unmerged branch
- **WHEN** a word was only ever added on a branch that is not merged
- **THEN** the search lists the commit that added it

#### Scenario: Special characters
- **WHEN** the user searches for `code:a.b(`
- **THEN** only that exact text is found

#### Scenario: Branch filter
- **WHEN** the filter is set to one branch and a word was only added on another
- **THEN** the search does not list that commit

### Requirement: A hit changes how often the word occurs
A commit SHALL be a hit when it changes how often the word occurs in at least one file, and SHALL be marked as added, removed or, when the count over all files stays the same, moved. Commits that only edit a line around the word, or only rename a file, SHALL NOT be hits. A merge SHALL be a hit only for changes made in the merge itself.

#### Scenario: Word removed
- **WHEN** a commit deletes the last line that contains the word
- **THEN** the commit is listed as removed

#### Scenario: Word moved
- **WHEN** a commit removes the word from one file and adds it to another
- **THEN** the commit is listed as moved

#### Scenario: Line edited around the word
- **WHEN** a commit changes a line but the word stays in it
- **THEN** the commit is not listed

### Requirement: Search options
Text starting with `code:` SHALL be searched in file contents, any other text in the message including its body, the author and the start of the commit ID. The user SHALL be able to match case and to match whole words only. Changing an option SHALL repeat the current search.

#### Scenario: Whole word
- **WHEN** the user searches for `code:foo` as a whole word and a commit adds `foobar`
- **THEN** that commit is not listed

#### Scenario: Author
- **WHEN** the user searches for the name of an author
- **THEN** the commits of that author are listed

### Requirement: Result says when the word came and went
The result SHALL list the hits newest first with date, author and an affected line, and a search of file contents SHALL sum up when the word was first added, last added and last removed, and whether it is in the checked-out version. Hits SHALL also be marked in the graph.

#### Scenario: Word that disappeared
- **WHEN** a word was added in one commit and removed in a later one
- **THEN** the summary shows both dates and that the word is not in the checked-out version

#### Scenario: Open the place of a match
- **WHEN** the user clicks a matching line in the commit details
- **THEN** the diff editor opens at that line

### Requirement: Search can be cancelled
Hits SHALL appear while the search is still running, and the user SHALL be able to cancel it and keep the hits found so far.

#### Scenario: Cancelled search
- **WHEN** the user cancels a running search
- **THEN** the search ends and the hits found so far stay visible

### Requirement: Search from the editor
The user SHALL be able to search for the text selected in an editor. Of a selection over several lines, only the first line SHALL be searched.

#### Scenario: Selected word
- **WHEN** the user selects a word and runs `Noosphere: Search Selection in Git History`
- **THEN** Noosphere opens and searches the history of that file's repository for the word

### Requirement: Search within the graph
A search started in the graph SHALL keep the graph open, mark the hits, dim all other commits, select a hit, and let the user step to the next and the previous hit.

#### Scenario: Step through hits
- **WHEN** a search in the graph has found several commits and the user goes to the next hit
- **THEN** the next matching commit is selected and scrolled into view, starting over after the last one
