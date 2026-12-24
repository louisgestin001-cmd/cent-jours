// Le bruit de toutes les matières, calculé une fois. R : hasard, un par case ; V : quatre octaves déjà sommées. Une lecture de texture
// remplace trente-deux tirages : les shaders fondent, leur compilation aussi, et le relief s'adoucit tout seul au loin.
import * as THREE from 'three';
import { LEGER } from './Leger.ts';
const N = 64;
export function bruit(): THREE.Data3DTexture {
  const D = new Uint8Array(N * N * N * 2), G = new Float32Array(N * N * N); let a = 0x9e3779b9; const r = (): number => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; for (let i = 0; i < G.length; i++) { G[i] = r(); D[i * 2] = Math.min(255, G[i] * 256); }
  const S = new Float32Array(N * N * N); let amp = 0.5; for (const C of [8, 16, 32, 64]) {   // C : cases sur la largeur ; chaque octave se referme sur elle-même
    const L = Float32Array.from({ length: C * C * C }, r), pas = N / C, I0 = new Uint8Array(N), I1 = new Uint8Array(N), F = new Float32Array(N); for (let i = 0; i < N; i++) { const x = i / pas, k = Math.floor(x), f = x - k; I0[i] = k; I1[i] = (k + 1) % C; F[i] = f * f * (3 - 2 * f); }
    for (let z = 0, q = 0; z < N; z++) { const z0 = I0[z] * C * C, z1 = I1[z] * C * C, fz = F[z]; for (let y = 0; y < N; y++) { const y0 = I0[y] * C, y1 = I1[y] * C, fy = F[y], a0 = z0 + y0, a1 = z0 + y1, b0 = z1 + y0, b1 = z1 + y1; for (let x = 0; x < N; x++, q++) { const i = I0[x], j = I1[x], f = F[x], m = (o: number) => L[o + i] + (L[o + j] - L[o + i]) * f, u = m(a0), v = m(a1), s = m(b0), t = m(b1), p = u + (v - u) * fy, w = s + (t - s) * fy; S[q] += amp * (p + (w - p) * fz); } } } amp *= 0.5; }
  for (let i = 0; i < S.length; i++) D[i * 2 + 1] = Math.min(255, S[i] * 256); const t = new THREE.Data3DTexture(D, N, N, N); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = LEGER ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
