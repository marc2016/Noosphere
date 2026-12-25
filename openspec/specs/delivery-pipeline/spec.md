# delivery-pipeline Specification

## Purpose

Defines what CI checks before a change of Noosphere is merged, and how a version is released.

## Requirements

### Requirement: Continuous integration on every change
CI SHALL check the types, run the tests and build the installable package for every pull request and every push to `main`, and SHALL fail when one of these steps fails.

#### Scenario: Failing test
- **WHEN** a pull request breaks a test
- **THEN** the CI run of the pull request fails

### Requirement: Every OpenSpec change names its issue
CI SHALL check on every push and pull request that each active change under `openspec/changes/` names at least one GitHub issue as `Issue: #<n>` (several as `Issue: #<n>, #<m>`) near the top of its `proposal.md`, and that each number is an issue of the repository and not a pull request. The check SHALL fail and name the change when this does not hold.

#### Scenario: Change with its issue
- **WHEN** a push contains an active change whose proposal starts with `Issue: #32` and issue 32 exists
- **THEN** the OpenSpec check passes

#### Scenario: Change without an issue
- **WHEN** a push contains an active change whose proposal names no issue
- **THEN** the OpenSpec check fails and names the change

#### Scenario: Unknown number
- **WHEN** an active change names a number that is no issue of the repository, or that is a pull request
- **THEN** the OpenSpec check fails and names the change and the number

### Requirement: A pull request closes the issues of the changes it archives
For a pull request, CI SHALL check that each change the pull request moves into `openspec/changes/archive/` names its issue, and that the pull request description closes that issue with `Closes #<n>`, `Fixes #<n>` or `Resolves #<n>`. The check SHALL run again when the description is edited.

#### Scenario: Pull request closes the issue
- **WHEN** a pull request archives a change of issue 32 and its description says `Closes #32`
- **THEN** the OpenSpec check passes

#### Scenario: Pull request forgets the issue
- **WHEN** a pull request archives a change of issue 32 and its description does not close issue 32
- **THEN** the OpenSpec check fails and names the missing `Closes #32`

#### Scenario: Description fixed
- **WHEN** the description of that pull request is edited to add `Closes #32`
- **THEN** the OpenSpec check runs again and passes

#### Scenario: Change still in progress
- **WHEN** a pull request adds or edits an active change without archiving it
- **THEN** the OpenSpec check does not require `Closes #<n>` in the description

### Requirement: Releases with the installable package
When a push to `main` contains a version in `package.json` that has no GitHub release yet, the pipeline SHALL check the types, run the tests, and publish a release tagged `v<version>` with `noosphere-<version>.vsix` attached. It SHALL publish nothing when one of these steps fails. It can also be started by hand on `main`.

#### Scenario: New version
- **WHEN** a pull request that raises the version to 0.3.0 is merged into `main`
- **THEN** the release `v0.3.0` appears with `noosphere-0.3.0.vsix` to download

#### Scenario: Version already released
- **WHEN** a push to `main` does not change the version and that version has a release
- **THEN** no release is published or changed, and the run says that the version is already released

#### Scenario: Failing test
- **WHEN** a new version reaches `main` and a test fails
- **THEN** no release is published
