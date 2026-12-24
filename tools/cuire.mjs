// Calcule la lumière d'un décor et la compresse : node tools/cuire.mjs foyer|ville|abri|merle|mer|tunnel [--spp N ...]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { importTs } from './run-ts.mjs';
const run = (c, a) => { const r = spawnSync(c, a, { stdio: 'inherit' }); if (r.status !== 0) process.exit(r.status ?? 1); };
if (!existsSync('build/limon-bake')) run('sh', ['tools/build-baker.sh']); mkdirSync('public/baked', { recursive: true });
const args = process.argv.slice(2), k = args.findIndex(a => a.startsWith('--')), noms = k < 0 ? args : args.slice(0, k), opt = k < 0 ? ['--spp', '144', '--bounces', '6', '--probe-rays', '1600', '--denoise', '4'] : args.slice(k);
/** Décors dont les bâtiments se posent dans tous les sens : les quatre soleils d'une même heure sont moyennés. */
const TOURNE = ['ville'];
const { packScene } = await importTs('src/monde/serialize.ts');
for (const nom of noms.length ? noms : ['foyer', 'ville', 'abri', 'merle', 'mer', 'tunnel']) {
  const s = (await importTs(`src/monde/${nom}.ts`)).construire(); writeFileSync(`build/${nom}.lscn`, packScene(s));
  run('build/limon-bake', [`build/${nom}.lscn`, `build/${nom}.lgi`, ...opt]); emballer(nom);
}
/** Luminance en log 12 bits, chroma 8 bits à demi-résolution, le tout en différences : trois fois plus léger que le RGB9E5 brut. */
function emballer(nom) {
  const b = TOURNE.includes(nom) ? moyenner(readFileSync(`build/${nom}.lgi`)) : readFileSync(`build/${nom}.lgi`), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), h = new Uint32Array(buf, 0, 8), K = h[2], S = h[3], G = h[4], dims = new Uint32Array(buf, 32, G * 3), n = S * S, H = S / 2; let o = 32 + G * 12;
  const out = [Buffer.from(new Uint32Array([0x325a474c, K, S, G, ...dims]).buffer)];
  for (let k = 0; k < K; k++, o += n * 4) { const px = new Uint32Array(buf, o, n), hi = new Uint8Array(n), lo = new Uint8Array(n), cr = new Uint8Array(H * H), cg = new Uint8Array(H * H), Y = new Uint16Array(n), R = new Float32Array(n), V = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = px[i], e = 2 ** ((v >>> 27) - 24), r = (v & 511) * e, g = (v >>> 9 & 511) * e, bb = (v >>> 18 & 511) * e, l = r + g + bb; R[i] = l > 0 ? r / l : -1; V[i] = l > 0 ? g / l : -1; Y[i] = l > 0 ? Math.max(1, Math.min(4095, Math.round((Math.log2(l) + 12) * 200))) : 0; }
    for (let y = 0; y < S; y++) { let p = 0; for (let x = 0; x < S; x++) { const i = y * S + x, d = Y[i] ? Y[i] - p : 0, z = d >= 0 ? d * 2 : -d * 2 - 1; if (Y[i]) p = Y[i]; hi[i] = z >> 8; lo[i] = z & 255; if (!Y[i]) hi[i] = 255; } }
    for (const [src, dst] of [[R, cr], [V, cg]]) for (let y = 0; y < H; y++) { let p = 85; for (let x = 0; x < H; x++) { let s = 0, c = 0; for (const j of [0, 1]) for (const i of [0, 1]) { const q = src[(y * 2 + j) * S + x * 2 + i]; if (q >= 0) { s += q; c++; } } const v = c ? Math.round(s / c * 255) : p; dst[y * H + x] = (v - p) & 255; p = v; } }
    out.push(Buffer.from(hi), Buffer.from(lo), Buffer.from(cr), Buffer.from(cg)); }
  const F = new Float32Array(buf, o), half = new Uint16Array(F.length), f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
  for (let i = 0; i < F.length; i++) { f32[0] = Math.max(-6e4, Math.min(6e4, F[i])); const x = u32[0], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 112, m = x >>> 13 & 1023; half[i] = e <= 0 ? s : s | e << 10 | (m & ~7); }
  const lo = Buffer.alloc(half.length), hi = Buffer.alloc(half.length); half.forEach((v, i) => { lo[i] = v & 255; hi[i] = v >> 8; }); out.push(hi, lo);
  const z = gzipSync(Buffer.concat(out), { level: 9 }); writeFileSync(`public/baked/${nom}.lgi.bin`, z); console.log(`${nom}.lgi.bin : ${(z.length / 1048576).toFixed(2)} Mo`);
}

/** Quatre clés en une : moyenne en lumière, puis retour au RGB9E5. */
function moyenner(b) {
  const buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length), h = new Uint32Array(buf, 0, 8), K = h[2], S = h[3], G = h[4], k2 = K / 4, n = S * S, dims = new Uint32Array(buf, 32, G * 3), tete = 32 + G * 12, np = Array.from({ length: G }, (_, g) => dims[g * 3] * dims[g * 3 + 1] * dims[g * 3 + 2] * 12), tot = np.reduce((s, c) => s + c, 0), out = Buffer.alloc(tete + k2 * n * 4 + k2 * tot * 4), O = new Uint32Array(out.buffer, out.byteOffset, out.length / 4), F = new Float32Array(out.buffer, out.byteOffset, out.length / 4); O.set(new Uint32Array(buf, 0, tete / 4)); O[2] = k2;
  const px = new Uint32Array(buf, tete, K * n), pr = new Float32Array(buf, tete + K * n * 4); for (let k = 0; k < k2; k++) for (let i = 0; i < n; i++) { let R = 0, V = 0, B = 0; for (let q = 0; q < 4; q++) { const v = px[(k * 4 + q) * n + i], e = 2 ** ((v >>> 27) - 24); R += (v & 511) * e / 4; V += (v >>> 9 & 511) * e / 4; B += (v >>> 18 & 511) * e / 4; } const m = Math.max(R, V, B); if (m <= 0) continue; let e = Math.max(-16, Math.floor(Math.log2(m))) + 16, d = 2 ** (e - 24); if (Math.round(m / d) >= 512) { d *= 2; e++; } O[tete / 4 + k * n + i] = (Math.min(511, Math.round(R / d)) | Math.min(511, Math.round(V / d)) << 9 | Math.min(511, Math.round(B / d)) << 18 | e << 27) >>> 0; }
  let a = 0, o = tete / 4 + k2 * n; for (const c of np) { for (let k = 0; k < k2; k++) for (let i = 0; i < c; i++) { let s = 0; for (let q = 0; q < 4; q++) s += pr[a + (k * 4 + q) * c + i]; F[o++] = s / 4; } a += c * K; } return out;
}
