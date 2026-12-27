# Design

## Context

See proposal.md for the motivation. VS Code offers no way for a webview to use the file icon theme, so Noosphere has to read it.

## Decisions

- **The theme of the user instead of own icons.** The files look the same as in the Explorer, and Noosphere has no icon set to maintain. The theme is found among the installed extensions and read from its JSON file.
- **The extension prepares the theme, the view finds the icon.** The view gets the tables once and looks up each file itself, so lists do not wait for an answer.
- **The order is that of VS Code**: the name, the longest extension, the language, then the icon for any file. The default theme knows many types only by their language, so the languages of all extensions and `files.associations` are read too.
- **The icon stands between the status letter and the name**, which keeps both columns aligned.
- **The view may only read folders of extensions that bring file icons**, besides its own.

## Risks / Trade-offs

- [On a remote machine the extension does not see themes that are only installed locally] → The default icons of VS Code are shown.
- [A theme is installed while the tab is open] → The view has to load again to be allowed to read it, and loses its selection once.
- [Patterns other than `*.ext` or a file name in `files.associations`] → Not supported; the file gets the icon of its extension.
