// Interpolation continue entre les clés de lumière pré-calculées.
import type { LightKey, Vec3 } from '../core/types.ts';
import type { Globals } from './Globals.ts';
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function slerp(a: Vec3, b: Vec3, t: number): Vec3 { const o = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), s = Math.sin(o); if (s < 1e-4) return a; const p = Math.sin((1 - t) * o) / s, q = Math.sin(t * o) / s; return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]; }
export interface KeyBlend { i: number; j: number; t: number; key: LightKey }
export function lightAt(keys: LightKey[], h: number): KeyBlend {
  const n = keys.length, x = Math.min(n - 1, Math.max(0, h)), i = Math.min(n - 2, Math.floor(x)), j = i + 1, t = x - i, a = keys[i], b = keys[j];
  return { i, j, t, key: { sunDir: slerp(a.sunDir, b.sunDir, t), sunE: mix3(a.sunE, b.sunE, t), zenith: mix3(a.zenith, b.zenith, t), horizon: mix3(a.horizon, b.horizon, t), ground: mix3(a.ground, b.ground, t), lampe: mix3(a.lampe, b.lampe, t), urgence: mix3(a.urgence, b.urgence, t), sunRadius: a.sunRadius + (b.sunRadius - a.sunRadius) * t } };
}
export function applyLight(g: Globals, b: KeyBlend): void {
  const k = b.key; g.uSunDir.value.set(...k.sunDir); g.uSunE.value.set(...k.sunE); g.uZenith.value.set(...k.zenith); g.uHorizon.value.set(...k.horizon); g.uGround.value.set(...k.ground); g.uLampe.value.set(...k.lampe); g.uUrgence.value.set(...k.urgence); g.uSunRadius.value = k.sunRadius; g.uKeyMix.value.set(b.i, b.j, b.t);
}
