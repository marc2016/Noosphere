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

### Requirement: Search can be narrowed
The user SHALL be able to limit a search with `file:`, `author:`, `since:` and `until:`, alone or together, in front of `code:` or in a search of commits. Several files or several authors SHALL mean any of them. Dates SHALL be a year, a month or a day, SHALL include the named period and SHALL be compared with the author date. Everything after `code:` SHALL be taken literally. Filters without a text SHALL list all commits they leave.

#### Scenario: Files and author
- **WHEN** the user searches for `file:src/ author:Ben code:discount`
- **THEN** only commits by Ben are listed that changed how often the word occurs in files below `src/`

#### Scenario: Pattern
- **WHEN** the user searches for `file:*.ts code:discount`
- **THEN** TypeScript files in every folder are searched

#### Scenario: Month
- **WHEN** the user searches for `until:2026-01`
- **THEN** commits up to the end of January 2026 are listed

#### Scenario: Unreadable date
- **WHEN** the user searches for `since:2026-13`
- **THEN** no search starts and the user is told that the date cannot be read

### Requirement: Result names its limits
While a search is narrowed, the result SHALL say to which files, authors and dates it is limited, and the summary SHALL only count what lies within them.

#### Scenario: First added in a folder
- **WHEN** a word was added first in `lib/` and later in `src/`, and the search is limited to `src/`
- **THEN** the summary names the later commit as first added and says that only `src/` was searched

### Requirement: Keywords are offered in a list
The search field SHALL offer all keywords with an explanation in a list when it is clicked or the down arrow is pressed, and the matching ones while typing. After `author:` it SHALL offer the authors of the loaded commits. The list SHALL work with mouse and keyboard.

#### Scenario: Pick a keyword
- **WHEN** the user clicks into the empty search field and picks `file:`
- **THEN** `file:` stands in the field and the user can type on

#### Scenario: Keyword after a word was typed
- **WHEN** the field holds `code:discount` and the user picks `author:`
- **THEN** `author:` is inserted in front of `code:`

### Requirement: Recent searches are offered
The list at the search field SHALL offer the last ten searches of the workspace, newest first and each only once, also after a restart. Picking one SHALL run it again with the same options. The user SHALL be able to remove single searches and all of them.

#### Scenario: Search again
- **WHEN** the user clicks into the empty search field and picks an earlier search
- **THEN** it stands in the field and runs with the options it had

#### Scenario: Remove
- **WHEN** the user removes a search from the list
- **THEN** it is no longer offered and the others stay
