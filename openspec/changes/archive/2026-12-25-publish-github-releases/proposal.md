# Publish GitHub releases with the installable package

Issue: #8

## Why

The installable package can only be built locally. Whoever wants to use Noosphere should be able to download each version from GitHub.

## What Changes

- A new workflow `Release` publishes a GitHub release with `noosphere-<version>.vsix` attached as soon as a new version reaches `main`.
- The README explains how to install the downloaded file, and `AGENTS.md` how to make a release.

The behaviour of the extension does not change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `delivery-pipeline`: also covers publishing a version as a GitHub release.

## Impact

- New: `.github/workflows/release.yml`.
- Changed: `README.md` and `AGENTS.md`.
- The merge of this change publishes the current version, 0.2.0, as the first release.
- Out of scope: publishing to the VS Code Marketplace.
