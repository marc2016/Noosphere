# Design

## Context

See proposal.md for the motivation. Uses the list of #21.

## Decisions

- **Stored by the extension per workspace** (`workspaceState`), so the searches survive a restart and those of one project do not show up in another. They stay on the computer.
- **Ten searches, newest first, each once.** Repeating a search moves it to the top.
- **"Match case" and "Whole word" are stored too**, because the same text finds something else without them.
- **Only searches that were started are kept**, not what was typed.
