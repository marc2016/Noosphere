# Design

## Context

See proposal.md for the motivation. Builds on `src/git.ts` and the diff editor of the commit details.

## Goals / Non-Goals

**Goals:** from a piece of code to the commits that made it what it is, next to the code.

**Non-Goals:** replacing the graph or the word search. The history starts at the checked-out commit, so unmerged branches are not covered.

## Decisions

- **`git log -L` for lines, `git log --follow` for files.** Git maps the lines through every commit and follows renames. `-L` over the whole file would print all of its lines with every commit.
- **`--date-order`**, because Git otherwise lists the commits of a merged branch in one block.
- **Our own lookup of the lines in the last commit.** `-L` counts lines in the commit, the editor may hold unsaved changes. Both texts are compared with `git diff --no-index` through temporary files, which are removed at once. Replaced lines map to all lines they replace, new lines to nothing.
- **A webview in the sidebar, not a tree.** The changed lines below each commit need colours and the editor's font, which a tree cannot show.
- **The section is hidden until it is needed**, so that it takes no room in the Source Control sidebar.
- **At most 20 changed lines per commit** are listed. The diff shows the rest.

## Risks / Trade-offs

- [VS Code decides how high the section is at first, next to its own Changes and Graph] → It can be dragged larger, or the others collapsed.
- [For a merge that brought together changes of both sides, Git shows no changed lines] → The merge is listed and says so.
- [Slow in large repositories] → Commits appear as Git finds them, and the search can be stopped.
- [The list does not follow later edits] → It says which lines it was made for.
