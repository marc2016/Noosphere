# issue-board Specification

## Purpose

Defines how the state of each Noosphere issue shows in the Status field of the project board, and which events change it without anyone moving cards by hand.

## Requirements

### Requirement: Board status follows the issue
The Status field of an issue on the project board SHALL be derived from the issue: Done when the issue is closed; otherwise In Review when it has the label `status: in review`, In Progress when it has `status: in progress`, and Todo in every other case. The status SHALL be updated whenever an issue is opened, closed, reopened, labelled or unlabelled.

#### Scenario: Work starts
- **WHEN** the label `status: open` on an issue is replaced by `status: in progress`
- **THEN** the issue shows as In Progress on the board

#### Scenario: Issue closed
- **WHEN** an issue is closed, by a merge or by hand
- **THEN** the issue shows as Done on the board, whatever its labels

#### Scenario: Issue reopened
- **WHEN** a closed issue with the label `status: open` is reopened
- **THEN** the issue shows as Todo on the board

### Requirement: Every issue is on the board
An issue that is not yet on the project board SHALL be added to it when its status is updated.

#### Scenario: New issue
- **WHEN** a new issue is opened with the label `status: open`
- **THEN** it appears on the board as Todo

### Requirement: Pull requests move issues into review
When a pull request whose description says `Closes #<n>` (or `Fixes` or `Resolves`) is opened, reopened, edited or marked ready for review, each named issue of this repository SHALL get the label `status: in review` in place of the other `status:` labels, and show as In Review. When such a pull request is closed without being merged or turned back into a draft, each named issue that is still open SHALL go back to `status: in progress`. Draft pull requests SHALL NOT move an issue into review.

#### Scenario: Pull request opened
- **WHEN** a pull request saying `Closes #35` is opened and is not a draft
- **THEN** issue #35 has the label `status: in review` and shows as In Review

#### Scenario: Pull request abandoned
- **WHEN** that pull request is closed without merging while issue #35 is open
- **THEN** issue #35 has the label `status: in progress` and shows as In Progress

### Requirement: Bring the whole board up to date
The owner SHALL be able to start the status update by hand for all issues of the repository at once. Before the board is updated, open issues without a status label SHALL get `status: open`, and open issues that an open, non-draft pull request closes SHALL get `status: in review`, so that issues from before the workflow existed are labelled correctly too.

#### Scenario: After setup
- **WHEN** the owner starts the workflow by hand
- **THEN** every issue is on the board with the status its state and labels call for

#### Scenario: Old issue with a pull request
- **WHEN** an issue has `status: in progress` and an open pull request says `Closes` for it, and the owner starts the workflow by hand
- **THEN** the issue has `status: in review` and shows as In Review

### Requirement: Missing setup does not break the repository
If the token or the board address is not configured, the status update SHALL leave the board alone and end successfully with a notice that names what is missing; the labels SHALL still be kept as described above. If the board's Status field lacks one of the needed options, the update SHALL fail and name the missing option.

#### Scenario: No token
- **WHEN** an issue is labelled while the secret `PROJECT_TOKEN` is not set
- **THEN** the workflow run succeeds and its summary says that `PROJECT_TOKEN` is not set
