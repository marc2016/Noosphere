import type { FileIcon, FileIcons } from './types.ts';

/** A set of icons as VS Code describes it, with the parts that concern files. */
interface Associations {
  file?: string;
  fileNames?: Record<string, string>;
  fileExtensions?: Record<string, string>;
  languageIds?: Record<string, string>;
}

export interface IconTheme extends Associations {
  fonts?: { id: string; src: { path: string; format?: string }[]; weight?: string; style?: string; size?: string }[];
  iconDefinitions?: Record<string, { iconPath?: string; fontCharacter?: string; fontColor?: string; fontSize?: string; fontId?: string }>;
  light?: Associations;
  highContrast?: Associations;
}

/** Which files belong to a language. */
export interface Language {
  id: string;
  extensions?: string[];
  filenames?: string[];
}

export type ThemeVariant = 'dark' | 'light' | 'highContrast';

/** Icon themes are JSON with comments and trailing commas. */
export function parseTheme(text: string): IconTheme {
  const json = text
    .replace(/^\uFEFF/, '')
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string?: string) => string ?? '')
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, string?: string) => string ?? '');
  return JSON.parse(json) as IconTheme;
}

/** Prepares a theme for the views. Later languages win over earlier ones. */
export function readTheme(theme: IconTheme, variant: ThemeVariant, languages: Language[], toUrl: (path: string) => string): FileIcons {
  const special = variant === 'dark' ? undefined : theme[variant];
  const definitions = theme.iconDefinitions ?? {};
  const merged = (key: 'fileNames' | 'fileExtensions' | 'languageIds') => new Map([...Object.entries(theme[key] ?? {}), ...Object.entries(special?.[key] ?? {})].map(([name, id]) => [name.toLowerCase(), id]));

  const byLanguage = merged('languageIds');
  const languageNames = new Map<string, string>();
  const languageExtensions = new Map<string, string>();
  for (const { id, extensions = [], filenames = [] } of languages) {
    const icon = byLanguage.get(id.toLowerCase());
    if (!icon) continue;
    for (const extension of extensions) languageExtensions.set(extension.replace(/^\./, '').toLowerCase(), icon);
    for (const name of filenames) languageNames.set(name.toLowerCase(), icon);
  }

  const file = special?.file ?? theme.file;
  const names = [merged('fileNames'), languageNames];
  const extensions = [merged('fileExtensions'), languageExtensions];
  const icons: Record<string, FileIcon> = {};
  for (const id of new Set([file, ...[...names, ...extensions].flatMap((map) => [...map.values()])])) {
    const definition = id === undefined || !Object.hasOwn(definitions, id) ? undefined : definitions[id]!;
    if (id === undefined || !definition) continue;
    const { iconPath, fontCharacter, fontColor, fontSize, fontId } = definition;
    if (iconPath) icons[id] = { url: toUrl(iconPath) };
    else if (fontCharacter) {
      const font = theme.fonts?.find((font) => font.id === fontId) ?? theme.fonts?.[0];
      const size = fontSize ?? font?.size;
      icons[id] = { character: characterOf(fontCharacter), ...(font && { font: font.id }), ...(fontColor && { color: fontColor }), ...(size && { size }) };
    }
  }
  return {
    icons,
    ...(file !== undefined && { file }),
    // Names come before extensions, and the theme itself before the languages.
    names: names.map((map) => Object.fromEntries(map)),
    extensions: extensions.map((map) => Object.fromEntries(map)),
    fonts: (theme.fonts ?? []).map(({ id, src, weight, style }) => ({
      id,
      src: src.map(({ path, format }) => `url("${toUrl(path)}")${format ? ` format("${format}")` : ''}`).join(', '),
      ...(weight && { weight }),
      ...(style && { style }),
    })),
  };
}

/** The icon of a file: by its name, then by its longest extension, then the one for any file. */
export function iconOf(path: string, { icons, file, names, extensions }: FileIcons): FileIcon | undefined {
  const find = (table: Record<string, string>, key: string) => {
    const id = Object.hasOwn(table, key) ? table[key]! : undefined;
    return id !== undefined && Object.hasOwn(icons, id) ? icons[id] : undefined;
  };
  const parts = path.toLowerCase().split('/');
  const name = parts.at(-1)!;
  const [themeNames, languageNames] = names;
  // A theme may name a file together with its folders, as in ".github/dependabot.yml".
  for (let i = 0; i < parts.length; i++) {
    const icon = find(themeNames ?? {}, parts.slice(i).join('/'));
    if (icon) return icon;
  }
  const byExtension = (table: Record<string, string> | undefined) => {
    for (let dot = name.indexOf('.'); dot >= 0; dot = name.indexOf('.', dot + 1)) {
      const icon = find(table ?? {}, name.slice(dot + 1));
      if (icon) return icon;
    }
    return undefined;
  };
  return byExtension(extensions[0]) ?? find(languageNames ?? {}, name) ?? byExtension(extensions[1]) ?? (file === undefined ? undefined : find({ file }, 'file'));
}

/** Themes write characters as in CSS, such as "\E001". */
const characterOf = (text: string) => text.replace(/\\([0-9a-f]{1,6})\s?/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)));
