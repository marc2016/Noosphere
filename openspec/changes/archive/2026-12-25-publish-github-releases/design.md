# Design

## Context

CI already builds `noosphere.vsix` on every change but throws it away. The version is kept in `package.json`.

## Goals / Non-Goals

- **Goal:** a merged version can be downloaded without any step by hand.
- **Non-goals:** the VS Code Marketplace, pre-releases, and a package for every commit.

## Decisions

- **The version in `package.json` triggers the release, not a tag.** Raising it in a pull request is enough, and tag and package cannot name different versions. A release on every merge was rejected, as several packages would carry the same version.
- **The workflow runs the checks itself** before it publishes, because CI runs beside it on the same push and may still fail.
- **`gh release create` instead of a third-party action.** It is preinstalled on the runners, and it needs only the workflow's own token.
- **The token is given only to the steps that call GitHub**, not to the checkout or the installed npm packages.

## Risks / Trade-offs

- A merge without a new version publishes nothing. The run's summary says so.
- If the workflow fails, the version stays unreleased. The next push to `main`, or a start by hand, tries again.
