// npm run dev : sert le jeu et recompile à chaque changement. npm run build : écrit dist/. npm run un-fichier : un seul .html, à ouvrir d'un double-clic.
import { build, context } from 'esbuild';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const opt = { define: { VERSION_JEU: JSON.stringify(version) }, entryPoints: ['src/main.ts'], bundle: true, format: 'esm', target: 'es2022', outfile: 'dist/app.js', legalComments: 'none', charset: 'utf8', logLevel: 'info', loader: { '.woff2': 'dataurl' }, minify: !process.argv.includes('--dev') };
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist', { recursive: true }); cpSync('public', 'dist', { recursive: true }); chmodSync('dist/index.html', 0o644);
for (const n of ['foyer', 'ville', 'abri', 'merle', 'mer', 'tunnel']) { rmSync(`dist/baked/${n}.lgi.bin`); writeFileSync(`dist/baked/${n}.lgi.json`, JSON.stringify(readFileSync(`public/baked/${n}.lgi.bin`).toString('base64'))); }
if (process.argv.includes('--dev')) { const c = await context(opt); await c.watch(); const s = await c.serve({ servedir: 'dist', port: 5173 }); console.log(`Le jeu est sur http://localhost:${s.port}`); }
else { await build(opt);
  // l'adresse du script change avec son contenu : un casque ne garde jamais une ancienne version en mémoire
  const js0 = readFileSync('dist/app.js'), page = readFileSync('dist/index.html', 'utf8'); writeFileSync('dist/index.html', page.replace('src="app.js"', `src="app.js?v=${createHash('sha256').update(js0).digest('hex').slice(0, 10)}"`));
  if (process.argv.includes('--un-fichier')) { const F = Object.fromEntries(['baked/foyer.lgi.bin', 'baked/ville.lgi.bin', 'baked/abri.lgi.bin', 'baked/merle.lgi.bin', 'baked/mer.lgi.bin', 'baked/tunnel.lgi.bin', 'tex/albedo.jpg', 'tex/relief.jpg', ...(existsSync('public/voix') ? readdirSync('public/voix').map(f => `voix/${f}`) : [])].map(f => [f, readFileSync(`public/${f}`).toString('base64')])), js = readFileSync('dist/app.js', 'utf8').replaceAll('</script', '<\\/script'); writeFileSync('dist/cent-jours.html', readFileSync('public/index.html', 'utf8').replace('<script type="module" src="app.js"></script>', () => `<script>FICHIERS=${JSON.stringify(F)}</script><script type="module">${js}</script>`)); console.log('dist/cent-jours.html écrit'); } }
