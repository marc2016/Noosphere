import assert from 'node:assert/strict';
import { test } from 'node:test';
import { iconOf, parseTheme, readTheme, type IconTheme } from '../src/iconTheme.ts';

const svg = (...names: string[]) => Object.fromEntries(names.map((name) => [name, { iconPath: `./${name}.svg` }]));
const theme: IconTheme = {
  iconDefinitions: svg('any', 'any-light', 'ts', 'test', 'json', 'npm', 'npm-light', 'bot', 'docker', 'yaml'),
  file: 'any',
  fileNames: { 'Package.json': 'npm', '.github/dependabot.yml': 'bot' },
  fileExtensions: { 'test.ts': 'test', json: 'json', gone: 'missing' },
  languageIds: { typescript: 'ts', dockerfile: 'docker', yaml: 'yaml' },
  light: { file: 'any-light', fileNames: { 'package.json': 'npm-light' } },
};
const languages = [
  { id: 'typescript', extensions: ['.ts', '.json'] },
  { id: 'dockerfile', filenames: ['Dockerfile'], extensions: ['.dockerfile'] },
  { id: 'yaml', extensions: ['.yml'] },
  { id: 'unknown', extensions: ['.xyz'] },
];
const lookup = (variant: 'dark' | 'light') => {
  const icons = readTheme(theme, variant, languages, (path) => path);
  return (path: string) => {
    const icon = iconOf(path, icons);
    return icon && 'url' in icon ? icon.url.slice(2, -4) : icon;
  };
};

test('a file gets its icon by name, then by the longest extension, then by language', () => {
  const icon = lookup('dark');
  assert.equal(icon('web/package.json'), 'npm');
  assert.equal(icon('src/a.test.ts'), 'test');
  assert.equal(icon('src/a.b.ts'), 'ts');
  assert.equal(icon('tsconfig.JSON'), 'json');
  assert.equal(icon('app/Dockerfile'), 'docker');
  assert.equal(icon('.github/dependabot.yml'), 'bot');
  assert.equal(icon('other/dependabot.yml'), 'yaml');
});

test('any other file gets the general icon', () => {
  const icon = lookup('dark');
  for (const path of ['LICENSE', 'a.xyz', 'a.gone', 'constructor', 'a.constructor', '__proto__']) assert.equal(icon(path), 'any', path);
  assert.equal(iconOf('a', readTheme({}, 'dark', languages, String)), undefined);
});

test('a light theme has its own icons where the theme names them', () => {
  const icon = lookup('light');
  assert.equal(icon('package.json'), 'npm-light');
  assert.equal(icon('LICENSE'), 'any-light');
  assert.equal(icon('a.ts'), 'ts');
});

test('later languages win, as the associations of the user do', () => {
  const icons = readTheme(theme, 'dark', [...languages, { id: 'yaml', extensions: ['.ts'] }], String);
  assert.deepEqual(iconOf('a.ts', icons), { url: './yaml.svg' });
});

test('icons from a font keep character, colour, size and font', () => {
  const { icons, fonts } = readTheme(
    {
      fonts: [{ id: 'seti', src: [{ path: './seti.woff', format: 'woff' }], weight: 'normal', size: '150%' }],
      iconDefinitions: { a: { fontCharacter: '\\E001', fontColor: '#519aba' }, b: { fontCharacter: 'x', fontSize: '90%' } },
      fileExtensions: { a: 'a', b: 'b' },
    },
    'dark',
    [],
    (path) => `host/${path}`,
  );
  assert.deepEqual(icons, { a: { character: '\uE001', font: 'seti', color: '#519aba', size: '150%' }, b: { character: 'x', font: 'seti', size: '90%' } });
  assert.deepEqual(fonts, [{ id: 'seti', src: 'url("host/./seti.woff") format("woff")', weight: 'normal' }]);
});

test('themes may contain comments and trailing commas', () => {
  const text = '\uFEFF{ // note\n "file": "a//b", /* more */ "fileNames": { "x,}": "\\"y", }, }';
  assert.deepEqual(parseTheme(text), { file: 'a//b', fileNames: { 'x,}': '"y' } });
});
