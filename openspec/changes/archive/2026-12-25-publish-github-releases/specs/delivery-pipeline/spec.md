## ADDED Requirements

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
