import * as vscode from 'vscode';
import { parseTheme, readTheme, type Language, type ThemeVariant } from './iconTheme.ts';
import type { FileIcons } from './types.ts';

const DEFAULT_THEME = 'vs-seti';

interface Contributions {
  iconThemes?: { id: string; path: string }[];
  languages?: Language[];
}

const contributionsOf = (extension: vscode.Extension<unknown>) => ((extension.packageJSON as { contributes?: Contributions }).contributes ?? {});

/** The folders of all extensions with file icons, which a webview must be allowed to read. */
export function iconRoots(): vscode.Uri[] {
  return vscode.extensions.all.filter((extension) => contributionsOf(extension).iconThemes?.length).map(({ extensionUri }) => extensionUri);
}

/** The file icons chosen in VS Code, or null if they are switched off or cannot be read. */
export async function loadFileIcons(webview: vscode.Webview): Promise<FileIcons | null> {
  const chosen = vscode.workspace.getConfiguration('workbench').get<string | null>('iconTheme');
  if (!chosen) return null;
  // On a remote machine only the extensions installed there are known, but always the default icons.
  const found = findTheme(chosen) ?? findTheme(DEFAULT_THEME);
  if (!found) return null;
  try {
    const theme = parseTheme(new TextDecoder().decode(await vscode.workspace.fs.readFile(found)));
    const folder = vscode.Uri.joinPath(found, '..');
    return readTheme(theme, variant(), languages(), (path) => webview.asWebviewUri(vscode.Uri.joinPath(folder, path)).toString());
  } catch (error) {
    console.error('Noosphere: the file icons cannot be read.', error);
    return null;
  }
}

/** Calls back when other icons may be needed. */
export function onDidChangeFileIcons(callback: () => void): vscode.Disposable {
  return vscode.Disposable.from(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('workbench.iconTheme') || event.affectsConfiguration('files.associations')) callback();
    }),
    vscode.window.onDidChangeActiveColorTheme(callback),
    vscode.extensions.onDidChange(callback),
  );
}

function findTheme(id: string): vscode.Uri | undefined {
  for (const extension of vscode.extensions.all) {
    const theme = contributionsOf(extension).iconThemes?.find((theme) => theme.id === id);
    if (theme) return vscode.Uri.joinPath(extension.extensionUri, theme.path);
  }
  return undefined;
}

function variant(): ThemeVariant {
  switch (vscode.window.activeColorTheme.kind) {
    case vscode.ColorThemeKind.Light:
      return 'light';
    case vscode.ColorThemeKind.Dark:
      return 'dark';
    default:
      return 'highContrast';
  }
}

/** Many themes know files only by their language. The user's own associations come last, so they win. */
function languages(): Language[] {
  const associations = vscode.workspace.getConfiguration('files').get<Record<string, string>>('associations') ?? {};
  return [
    ...vscode.extensions.all.flatMap((extension) => contributionsOf(extension).languages ?? []),
    ...Object.entries(associations).map(([pattern, id]) => (pattern.startsWith('*.') ? { id, extensions: [pattern.slice(1)] } : { id, filenames: [pattern] })),
  ];
}
