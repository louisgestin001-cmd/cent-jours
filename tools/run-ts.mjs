// Exécute un module TypeScript du dépôt dans Node (via esbuild), sans étape intermédiaire.
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
export async function importTs(entry) {
  const r = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'node', external: [], logLevel: 'warning' });
  mkdirSync('build', { recursive: true }); const out = `build/${entry.replace(/[^a-z0-9]/gi, '_')}.mjs`;
  writeFileSync(out, r.outputFiles[0].contents); return import(pathToFileURL(out).href + '?' + Date.now());
}
