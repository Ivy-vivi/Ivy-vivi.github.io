import { readFileSync, existsSync, mkdirSync, copyFileSync, cpSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
if (ids.length !== new Set(ids).size) throw new Error('Duplicate HTML IDs');
for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) {
  if (!ids.includes(anchor)) throw new Error(`Missing anchor: ${anchor}`);
}
for (const [, path] of html.matchAll(/(?:src|href)="(assets\/[^"#]+)"/g)) {
  if (!existsSync(resolve(root, path))) throw new Error(`Missing asset: ${path}`);
}
const css = readFileSync(resolve(root, 'assets/style.css'), 'utf8');
for (const [, path] of css.matchAll(/url\("([^"#]+)"\)/g)) {
  if (!existsSync(resolve(root, 'assets', path))) throw new Error(`Missing CSS asset: ${path}`);
}
if (/Research Projects|SceneAgent|Bowen Cui|崔博文|alexandertsui1483|187\s?5344/i.test(html)) {
  throw new Error('Unexpected project, template identity, or phone number in homepage');
}
for (const value of ['林照芮', '3.98 / 4.3', '92.27 / 100', '2 / 265', '562', 'ivyvivi666@gmail.com']) {
  if (!html.includes(value)) throw new Error(`Missing résumé detail: ${value}`);
}
mkdirSync(resolve(root, 'dist'), { recursive: true });
for (const file of ['index.html', '.nojekyll', 'LICENSE']) copyFileSync(resolve(root, file), resolve(root, 'dist', file));
cpSync(resolve(root, 'assets'), resolve(root, 'dist/assets'), { recursive: true });
// The interactive GRASE demo is deployed under the same Pages site.
const gameRoot = resolve(root, 'grase');
const gameHtml = readFileSync(resolve(gameRoot, 'index.html'), 'utf8');
for (const [, path] of gameHtml.matchAll(/(?:src|href)="([^"#]+)"/g)) {
  if (/^(?:https?:|mailto:)/.test(path)) continue;
  if (!existsSync(resolve(gameRoot, path.split('?')[0]))) throw new Error(`Missing game asset: ${path}`);
}
const librarySource = readFileSync(resolve(gameRoot, 'library.js'), 'utf8');
const library = JSON.parse(librarySource.split('window.GAME_LIBRARY = ')[1].trim().replace(/;$/, ''));
if (library.pairs.length < 5) throw new Error('The GRASE game requires at least five image pairs');
if (new Set(library.pairs.map(pair => pair.id)).size !== library.pairs.length) throw new Error('Duplicate game image pairs');
for (const pair of library.pairs) {
  for (const path of [pair.real, pair.render]) {
    if (!existsSync(resolve(gameRoot, path))) throw new Error(`Missing game image: ${path}`);
  }
}
cpSync(gameRoot, resolve(root, 'dist/grase'), { recursive: true });
console.log(`Static build complete: homepage and GRASE game verified (${library.pairs.length} pairs).`);
