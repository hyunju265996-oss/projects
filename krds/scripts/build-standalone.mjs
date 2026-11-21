// Builds krds.html: one self-contained file (CSS, JS, translations and images inlined)
// so it shows correctly even when opened on its own, without the assets/ folder.
// Run: node scripts/build-standalone.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const cache = new Map();
const dataUri = (rel) => {
  if (!cache.has(rel)) {
    const buf = readFileSync(join(root, rel));
    cache.set(rel, `data:${MIME[extname(rel)]};base64,${buf.toString('base64')}`);
  }
  return cache.get(rel);
};
const inlineAssets = (text) => text.replace(/assets\/[A-Za-z0-9_.-]+\.(svg|png|jpg|webp)/g, (m) => dataUri(m));

const locales = {};
for (const l of ['ko', 'en', 'zh', 'ja']) locales[l] = JSON.parse(read(`locales/${l}.json`));

const safeScript = (js) => js.replace(/<\/script/gi, '<\\/script');
let html = read('index.html');
html = html.replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${inlineAssets(read('styles.css'))}\n</style>`);
html = html.replace('<script src="i18n.js"></script>', () =>
  `<script>window.__KRDS_LOCALES__ = ${safeScript(JSON.stringify(locales))};</script>\n<script>\n${safeScript(read('i18n.js'))}\n</script>`);
html = html.replace('<script src="app.js"></script>', () => `<script>\n${safeScript(inlineAssets(read('app.js')))}\n</script>`);
html = inlineAssets(html);

const left = html.match(/(src|href)="(?!https?:|data:|#|mailto:)[^"]+\.(css|js|svg|png|jpg|json)"/g);
if (left) throw new Error('Unresolved local references: ' + left.join(', '));
writeFileSync(join(root, 'krds.html'), html);
console.log(`wrote krds.html (${(html.length / 1024).toFixed(0)} KB, ${cache.size} images inlined)`);
