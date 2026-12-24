// Lecture de la lumière cuite (cartes + sondes) et champs de sondes sur le GPU.
import * as THREE from 'three';
import type { BakedGI, ProbeGridSpec } from '../core/types.ts';
import type { Globals } from './Globals.ts';
export async function gunzip(data: ArrayBuffer): Promise<ArrayBuffer> {
  const b = new Uint8Array(data, 0, 2); if (b[0] !== 0x1f || b[1] !== 0x8b) return data;       // déjà décompressé par le serveur
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
/** Inverse de `emballer` (tools/cuire.mjs) : différences -> luminance log + chroma -> RGB9E5. */
export function parseLGI(buf: ArrayBuffer): BakedGI {
  const h = new Uint32Array(buf, 0, 4); if (h[0] !== 0x325a474c) throw new Error('lumière cuite illisible'); const [, K, S, G] = h, dims = new Uint32Array(buf, 16, G * 3), n = S * S, H = S >> 1, B = new Uint8Array(buf); let o = 16 + G * 12;
  const lum = new Float32Array(4096); for (let i = 1; i < 4096; i++) lum[i] = 2 ** (i / 200 - 12); const lm = new Uint32Array(n * K), r = new Uint8Array(H * H), g = new Uint8Array(H * H);
  for (let k = 0; k < K; k++) { const hi = o, lo = o + n, cr = lo + n, cg = cr + H * H; o = cg + H * H;
    for (const [src, dst] of [[cr, r], [cg, g]] as const) for (let y = 0; y < H; y++) { let p = 85; for (let x = 0; x < H; x++) { p = (p + B[src + y * H + x]) & 255; dst[y * H + x] = p; } }
    for (let y = 0; y < S; y++) { let p = 0; for (let x = 0; x < S; x++) { const i = y * S + x; if (B[hi + i] === 255) continue; const z = B[hi + i] << 8 | B[lo + i]; p += z & 1 ? -(z + 1 >> 1) : z >> 1; const l = lum[p & 4095] ?? 0, c = (y >> 1) * H + (x >> 1), R = l * r[c] / 255, V = l * g[c] / 255, W = Math.max(0, l - R - V), m = Math.max(R, V, W); if (m <= 0) continue; let e = Math.max(-16, Math.floor(Math.log2(m))) + 16, d = 2 ** (e - 24); if (Math.round(m / d) >= 512) { d *= 2; e++; } lm[k * n + i] = (Math.min(511, Math.round(R / d)) | Math.min(511, Math.round(V / d)) << 9 | Math.min(511, Math.round(W / d)) << 18 | e << 27) >>> 0; } } }
  let tot = 0; for (let q = 0; q < G; q++) tot += dims[q * 3] * dims[q * 3 + 1] * dims[q * 3 + 2] * 12 * K; const P: Float32Array[] = []; let a = o; const table = new Float32Array(65536); for (let i = 0; i < 65536; i++) table[i] = THREE.DataUtils.fromHalfFloat(i);
  for (let q = 0; q < G; q++) { const c = dims[q * 3] * dims[q * 3 + 1] * dims[q * 3 + 2] * 12 * K, f = new Float32Array(c); for (let i = 0; i < c; i++) f[i] = table[B[a + i] << 8 | B[a + tot + i]]; a += c; P.push(f); }
  return { keys: K, size: S, lightmaps: lm, probes: P };
}
export function lightmapTexture(gi: BakedGI): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(gi.lightmaps as unknown as Uint8Array<ArrayBuffer>, gi.size, gi.size, gi.keys);
  t.format = THREE.RGBFormat; t.type = THREE.UnsignedInt5999Type; t.internalFormat = 'RGB9_E5'; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 4; t.needsUpdate = true; return t;
}
/** Grille de sondes SH L1 en trois textures 3D (une par canal), filtrées par le matériel. */
export class ProbeField {
  readonly count: number; private tex: THREE.Data3DTexture[] = []; private half: Uint16Array<ArrayBuffer>[] = []; readonly current: Float32Array;
  constructor(readonly spec: ProbeGridSpec) {
    const [X, Y, Z] = spec.dims; this.count = X * Y * Z; this.current = new Float32Array(this.count * 12);
    for (let c = 0; c < 3; c++) { const a = new Uint16Array(this.count * 4), t = new THREE.Data3DTexture(a, X, Y, Z); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; this.half.push(a); this.tex.push(t); }
  }
  /** `fine` : grille du bâtiment où l'on se trouve ; sinon grille du monde. */
  bind(g: Globals, fine: boolean): void {
    const s = this.spec, [X, Y, Z] = s.dims, S: [number, number, number] = [1 / (X * s.cell[0]), 1 / (Y * s.cell[1]), 1 / (Z * s.cell[2])], H: [number, number, number] = [0.5 / X, 0.5 / Y, 0.5 / Z];
    if (fine) { g.uProbe2R.value = this.tex[0]; g.uProbe2G.value = this.tex[1]; g.uProbe2B.value = this.tex[2]; g.uProbe2O.value.set(...s.origin); g.uProbe2S.value.set(...S); g.uProbe2H.value.set(...H); g.uProbe2A.value.set(...s.box[0]); g.uProbe2Z.value.set(...s.box[1]); }
    else { g.uProbeR.value = this.tex[0]; g.uProbeG.value = this.tex[1]; g.uProbeB.value = this.tex[2]; g.uProbeO.value.set(...s.origin); g.uProbeS.value.set(...S); g.uProbeH.value.set(...H); }
  }
  /** Mélange deux clés de lumière et envoie le résultat au GPU. */
  melanger(src: Float32Array, i: number, j: number, t: number): void {
    const n = this.count * 12, A = i * n, B = j * n, C = this.current, K = THREE.DataUtils.toHalfFloat; for (let q = 0; q < n; q++) C[q] = src[A + q] * (1 - t) + src[B + q] * t;
    for (let c = 0; c < 3; c++) { const h = this.half[c]; for (let p = 0; p < this.count; p++) { const a = p * 12 + c * 4, b = p * 4; h[b] = K(C[a]); h[b + 1] = K(C[a + 1]); h[b + 2] = K(C[a + 2]); h[b + 3] = K(C[a + 3]); } this.tex[c].needsUpdate = true; }
  }
}
