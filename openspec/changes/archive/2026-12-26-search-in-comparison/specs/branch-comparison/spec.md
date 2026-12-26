# Spec Delta

## ADDED Requirements

### Requirement: Search within the comparison
A search started in the comparison SHALL stay in the comparison and cover the two chosen sides. The filters of the search SHALL apply. When a side changes, the search SHALL be repeated for the new sides.

#### Scenario: Search from the comparison
- **WHEN** the user searches for `code:discount` while the comparison is open
- **THEN** the comparison stays open and shows the result for its two sides

#### Scenario: Other side chosen
- **WHEN** a search is shown and the user chooses another branch
- **THEN** the result is replaced by the one for the new pair

### Requirement: Occurrences on each side
For a word in the files, the comparison SHALL show for each side in how many lines and files the word occurs, or that it does not occur.

#### Scenario: Word on one side only
- **WHEN** the word occurs in the files of the second side but not in those of the first
- **THEN** the first side says that it does not occur and the second side names the number of lines and files

### Requirement: Commits that made the difference
While a search is shown, the list of each side SHALL contain only the matching commits that the other side does not have, and state how many of all its commits these are. For a word in the files, these are the commits that changed how often it occurs, each with the number of occurrences added and removed. Clearing the search SHALL bring all commits back.

#### Scenario: Word removed on one side
- **WHEN** the word existed in the common ancestor and a commit on the first side removed it
- **THEN** that commit is listed on the first side with the number of removed occurrences

#### Scenario: Lines in the details
- **WHEN** the user selects a listed commit
- **THEN** its details show the lines that contain the word

#### Scenario: No difference
- **WHEN** no commit on either side changed the word
- **THEN** the comparison says so
