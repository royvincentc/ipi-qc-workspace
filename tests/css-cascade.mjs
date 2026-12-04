import {readFile} from 'node:fs/promises';

// Rebuild the app's CSS cascade from src/main.tsx for setContent fixtures: local @imports are inlined
// (wrapped in their cascade layer), package imports (fonts, Tailwind) are dropped because fixtures block the network.
async function resolve(url) {
  const css = await readFile(url, 'utf8');
  let out = '';
  let last = 0;
  for (const match of css.matchAll(/@import\s+["']([^"']+)["']\s*(?:layer\(([\w-]+)\))?[^;]*;/g)) {
    out += css.slice(last, match.index);
    last = match.index + match[0].length;
    if (!match[1].startsWith('.')) continue;
    const inner = await resolve(new URL(match[1], url));
    out += match[2] ? `@layer ${match[2]} {\n${inner}\n}\n` : inner;
  }
  return out + css.slice(last);
}

export async function loadStyles({exclude = []} = {}) {
  const main = await readFile(new URL('../src/main.tsx', import.meta.url), 'utf8');
  const sheets = [...main.matchAll(/import '\.\/(.*?\.css)'/g)].map(match => match[1]).filter(sheet => !exclude.includes(sheet));
  return Promise.all(sheets.map(sheet => resolve(new URL('../src/' + sheet, import.meta.url))));
}
