## ADDED Requirements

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
