## ADDED Requirements

### Requirement: Search within the graph
A search started in the graph SHALL keep the graph open, mark the hits, dim all other commits, select a hit, and let the user step to the next and the previous hit.

#### Scenario: Step through hits
- **WHEN** a search in the graph has found several commits and the user goes to the next hit
- **THEN** the next matching commit is selected and scrolled into view, starting over after the last one

## MODIFIED Requirements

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

### Requirement: Search options
Text starting with `code:` SHALL be searched in file contents, any other text in the message including its body, the author and the start of the commit ID. The user SHALL be able to match case and to match whole words only. Changing an option SHALL repeat the current search.

#### Scenario: Whole word
- **WHEN** the user searches for `code:foo` as a whole word and a commit adds `foobar`
- **THEN** that commit is not listed

#### Scenario: Author
- **WHEN** the user searches for the name of an author
- **THEN** the commits of that author are listed
