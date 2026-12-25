# Work with OpenSpec and GitHub issues

Issue: #2

## Why

Noosphere is worked on by several agents at the same time, but nothing shows who works on what, and what version 0.1.0 does is written down only in the README. Boardcraft solves both with GitHub issues and OpenSpec, and Noosphere should be worked on in the same way.

## What Changes

- `AGENTS.md` takes over Boardcraft's rules: one issue per task with a status and an area label, one OpenSpec change per issue, and how the two point to each other.
- Issue forms for tasks and bugs with Noosphere's areas.
- The OpenSpec skills for agents, and a hook that installs the OpenSpec CLI in cloud sessions.
- The workflow `OpenSpec` checks that changes name their issues and that pull requests close them. The workflow `Issue status` keeps the status labels, and a project board once one is set up.
- CI also checks the shell scripts.
- First specs that describe what version 0.1.0 does.

No behaviour of the extension changes.

## Capabilities

### New Capabilities

- `commit-graph`: what the graph and the commit details show (existing behaviour).
- `history-search`: which commits count as hits and what the result says (existing behaviour).
- `branch-comparison`: how two branches or tags are compared (existing behaviour).
- `issue-board`: how the state of an issue shows in its labels and on the project board.
- `delivery-pipeline`: what CI checks before a merge.

### Modified Capabilities

None.

## Impact

- New: `AGENTS.md`, `CLAUDE.md`, `.agents/`, `.claude/`, `.github/ISSUE_TEMPLATE/`, two workflows, two scripts and `openspec/`.
- Changed: `README.md` and `.github/workflows/ci.yml`. The installable package does not change.
- Needed from the owner: `main` as the default branch. A project board is optional and needs a token.
