// Format .lscn (vers le baker) : en-tête, grilles, clés de lumière, sommets entrelacés, indices, îlots, albédos.
import type { LightKey, StaticScene } from '../core/types.ts';
export const packKey = (k: LightKey): Float32Array => new Float32Array([...k.sunDir, ...k.sunE, ...k.zenith, ...k.horizon, ...k.ground, k.sunRadius, ...k.lampe, ...k.urgence, 0, 0]);
export function packScene(s: StaticScene): Uint8Array {
  const nv = s.positions.length / 3, nt = s.index.length / 3, nl = s.keys.length, ng = s.probes.length;
  const buf = new ArrayBuffer(32 + ng * 36 + nl * 96 + nv * 32 + nt * 28), u = new Uint32Array(buf), f = new Float32Array(buf);
  new Uint8Array(buf).set([76, 83, 67, 50]); u[1] = 2; u[2] = nv; u[3] = nt; u[4] = nl; u[5] = s.lightmapSize; u[6] = ng;
  let o = 8; for (const g of s.probes) { f.set(g.origin, o); f.set(g.cell, o + 3); u.set(g.dims, o + 6); o += 9; } for (const k of s.keys) { f.set(packKey(k), o); o += 24; }
  for (let i = 0; i < nv; i++, o += 8) { f.set(s.positions.subarray(i * 3, i * 3 + 3), o); f.set(s.normals.subarray(i * 3, i * 3 + 3), o + 3); f.set(s.lmUV.subarray(i * 2, i * 2 + 2), o + 6); }
  u.set(s.index, o); o += nt * 3; u.set(s.triChart, o); o += nt;
  for (let i = 0; i < nt; i++, o += 3) { const v = s.index[i * 3] * 3; f.set(s.albedo.subarray(v, v + 3), o); }
  return new Uint8Array(buf);
}
