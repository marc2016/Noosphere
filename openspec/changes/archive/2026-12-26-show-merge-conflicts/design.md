# Design

## Context

See proposal.md for the motivation. Two other changes (#26 and the word search) rework the comparison at the same time, so this one keeps to its own files and its own section below the choice of the sides.

## Decisions

- **`git merge-tree --write-tree` does the merge.** It is the merge that Git itself uses, with renames and attributes, but without index and working directory. Imitating it with `git merge-file` per file would miss renames and deleted files.
- **The merged files are written to a temporary object folder.** Git stores the result of `merge-tree` as objects. `GIT_OBJECT_DIRECTORY` points to a temporary folder and the repository is only an alternate, so nothing is added to it.
- **The stages of a file say why it conflicts.** They do not depend on the language or wording of Git's messages. Places are counted by the conflict markers in the merged text.
- **The check runs apart from the comparison**, because a merge of large branches can take longer. Another choice of sides stops it.
- **The direction is second side into base**, the way a feature branch is merged into `main`. Swapping the sides checks the other direction.

## Risks / Trade-offs

- [Git older than 2.38] → The comparison says which version is needed.
- [A file that already contains conflict markers] → Its places are counted too high. The list of files is still right.
- [Remote branches are only as new as the last fetch] → As everywhere else in the view.
