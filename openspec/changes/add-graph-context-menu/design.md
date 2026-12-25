# Design

## Context

See proposal.md for the motivation. The graph is a webview whose rows and ref badges are drawn in `src/webview/graphView.ts`; the host side is `src/panel.ts`. `src/git.ts` runs Git without a terminal. The panel already reloads the graph when a ref moves.

## Goals / Non-Goals

**Goals:** a menu that looks and behaves like VS Code's own, and actions that can be tested without VS Code.

**Non-Goals:** a general Git client. Rewriting history stays out, since a wrong click there costs the most.

## Decisions

- **VS Code's own menu instead of one drawn in the webview.** The manifest's `webview/context` menu, together with `data-vscode-context` on rows and badges, brings the native look, keyboard use and translated titles from `package.nls*.json`. It exists in 1.90, the oldest supported version. A menu of our own could name the branch in its entries but would rebuild all of that.
- **Context data.** A row carries the commit's hash and whether it is a merge, a badge carries the ref's id, kind and whether it is checked out. VS Code merges the two, and the inner one wins. The list itself carries the context of the selected commit, because the keyboard opens the menu on the focused element. The `when` clauses choose the entries.
- **The host looks refs up again.** Commands use the ids from the context only to find the ref in a fresh `loadRefs`, so a graph that is out of date cannot act on something that is gone.
- **Hidden in the command palette.** Without a target the commands mean nothing.
- **Actions in `src/actions.ts` without `vscode`**, so that they run in the tests against temporary repositories, like `history.ts`. Questions, inputs and messages live in `src/menu.ts`.
- **Local actions through our own `Git`, pushes through VS Code's Git extension.** Only the latter can ask for credentials. Its `push(remote, name, setUpstream)` also takes `refs/tags/<name>`.
- **Names are checked with `git check-ref-format`** and against the loaded refs while typing. Refs are passed with their full names where Git allows it, so that a branch and a tag of the same name are not mixed up.
- **Merge, cherry-pick and revert run with `--no-edit`**, since no editor can open. If one fails, the presence of `MERGE_HEAD`, `CHERRY_PICK_HEAD` or `REVERT_HEAD` tells a conflict from a refusal. Because one of these may already be there from earlier, the action is refused up front in that case, so that aborting only ever undoes our own step.
- **Deleting tries `git branch -d` first** and offers `-D` only when Git says that the branch is not fully merged.

## Risks / Trade-offs

- [Hooks and signing may need a terminal] → Git fails instead of waiting, because it has no input, and its reason is shown.
- [Menu entries cannot name the branch] → The confirmations name it.
- [An empty area below the last row opens the menu of the selected commit] → Accepted; the confirmations and inputs name the commit.
