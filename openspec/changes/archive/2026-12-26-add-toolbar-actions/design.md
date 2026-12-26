# Design

## Context

See proposal.md for the motivation. Builds on `src/actions.ts` (Git actions without VS Code) and `src/menu.ts` (questions and messages) from #10.

## Goals / Non-Goals

**Goals:** the everyday steps between a repository and its remote, one click away from the graph.

**Non-Goals:** a general Git client. Rewriting history stays out, as in #10.

## Decisions

- **A row of its own above the tabs.** The header with tabs, filter and search has no room left. The row belongs to the repository, so it stays the same in all views.
- **Buttons in the webview, not in VS Code's `editor/title`.** Only our own buttons can show counts.
- **Network through VS Code's Git extension**, which can ask for credentials; everything else through our own `Git`.
- **Pull is a fetch followed by a merge of our own.** The Git extension's `pull` fails on branches that diverged unless `pull.rebase` is set, and leaves conflicts without a way back. After the fetch we know both counts: a branch that is only behind is fast-forwarded, a diverged one is merged after a question, with the conflict handling of #10. Whoever wants a rebase can decline.
- **The push count compares with the branch of the same name on the remote**, because that is where the push goes. The upstream may have another name, for example after `git switch -c feature origin/main`. The pull count compares with the upstream.
- **The state is read again whenever VS Code reports activity**, together with the check whether refs moved. It takes a few cheap Git calls and is only sent if it changed.
- **Stash includes untracked files**, so that the working tree is clean afterwards.
- **One action at a time.** The buttons are disabled while one runs. Questions about conflicts do not count as running.

## Risks / Trade-offs

- [The counts are only as new as the last fetch] → The tooltip says so.
- [The branch may be switched while a pull is fetching] → The pull stops and says so.
