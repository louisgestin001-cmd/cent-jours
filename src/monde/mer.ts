// Les Salins : une plage, un ponton, trois cabanes. Le vent vient du large et le compteur ne dit rien.
import * as THREE from 'three';
import { Mat, type LightKey, type StaticScene, type Vec3 } from '../core/types.ts';
import { barque, cabane, ponton } from '../briques/machines.ts';
import { arbre, caddie, fut } from '../briques/rue.ts';
import { PatchBuilder } from '../procedural/patches.ts';
import { noise3 } from '../procedural/noise.ts';
import { fusion } from '../procedural/sculpt.ts';
/** Hauteur du sable. La mer commence à z = 0 et s'étend vers -z. */
export const plage = (x: number, z: number): number => { const t = Math.max(0, Math.min(1, z / 17)), dune = 1.95 * t * t * (3 - 2 * t), creux = z < 0 ? z * 0.12 : 0; return creux + dune + 0.035 * z * (z > 0 && z < 17 ? 1 : 0) + (z > 1 ? 0.10 * noise3(x * 0.22, z * 0.30, 3) * Math.min(1, (z - 1) / 4) : 0) + (z > 17 ? 0.6 : 0); };
const u = (v: Vec3): Vec3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; }, N: Vec3 = [0, 0, 0];
export const CLES: LightKey[] = [0, 1].map(() => ({ sunDir: u([-0.66, 0.40, 0.30]), sunE: [25, 20.5, 14.0] as Vec3, zenith: [0.62, 1.22, 2.35] as Vec3, horizon: [2.5, 2.35, 2.15] as Vec3, ground: [0.55, 0.50, 0.38] as Vec3, sunRadius: 0.014, lampe: N, urgence: N }));
export const CABANES: [number, number, number, string][] = [[12.5, 11.2, -2.7, '#5f93a3'], [16.6, 9.0, -2.45, '#c9b98a'], [20.8, 7.2, -2.3, '#a85a44']];
export function construire(): StaticScene {
  const B = new PatchBuilder(); for (const [x0, x1, z0, z1, nu, nv, d] of [[-14, 26, -5, 18, 60, 44, 6], [-60, -14, -5, 18, 24, 20, 1.5], [26, 80, -5, 18, 24, 20, 1.5]]) B.add({ f: (a, b) => { const x = x0 + (x1 - x0) * a, z = z0 + (z1 - z0) * b; return [x, plage(x, z), z]; }, nu, nv, mat: Mat.Sable, albedo: [0.60, 0.48, 0.33], facing: [0, 1, 0], density: d, smooth: true });
  B.quad([-60, plage(0, 18.1), 18], [140, 0, 0], [0, 0, 60], [0, 1, 0], Mat.Pelouse, [0.150, 0.175, 0.070], 0.8); B.quad([-700, 0, -1400], [1400, 0, 0], [0, 0, 1401], [0, 1, 0], Mat.Mer, [0.02, 0.08, 0.10], 0.03);
  B.boulder([-92, 2, -86], [52, 17, 24], 4, [0.34, 0.30, 0.25], 0.5); B.boulder([-52, -1, -104], [24, 8, 14], 9, [0.32, 0.29, 0.25], 0.5); B.boulder([128, 1, -96], [46, 15, 22], 13, [0.35, 0.31, 0.26], 0.5); for (const [x, z, r, g] of [[-16, -3, 1.5, 2], [-18.5, -1.5, 1.0, 5], [-15, 0.6, 0.6, 7], [33, -2, 1.7, 8]]) B.boulder([x, plage(x, z) + r * 0.15, z], [r, r * 0.7, r * 0.9], g, [0.33, 0.30, 0.26], 8);
  return B.build(640, 6, [{ origin: [-14, 0.35, -8], cell: [3.4, 1.5, 3.2], dims: [13, 3, 9], box: [[0, 0, 0], [0, 0, 0]] }], CLES);
}
export function habiller(mat: THREE.Material): THREE.Group {
  const G = new THREE.Group(), M = (x: number, z: number, ry = 0, dy = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, plage(x, z) + dy, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s)), L: Parameters<typeof fusion>[0] = [];
  CABANES.forEach(([x, z, a, c], i) => L.push({ g: cabane(c, i), m: M(x, z, a, -0.05), sol: true })); L.push({ g: ponton(15), m: new THREE.Matrix4().makeTranslation(9.6, -0.15, 2.2) }, { g: barque('#a8402f'), m: M(6.6, 2.7, 2.7, -0.03, 0, 0.16) , sol: true }, { g: barque('#2f6f84'), m: M(12.9, 3.6, 3.4, -0.03, 0, -0.17), sol: true }, { g: barque('#d8cfb4'), m: new THREE.Matrix4().makeRotationY(0.7).setPosition(13.4, -0.22, -8.6) }, { g: fut('#3a6a78'), m: M(10.6, 9.4) }, { g: caddie(), m: M(15.0, 11.4, 1.1, 0.28, 0, Math.PI / 2) });
  const A = [arbre(1, false), arbre(2, false)]; [[-9, 21, 0.9], [-3, 24, 1.1], [24, 20, 1.0], [30, 23, 1.2], [6, 27, 1.0], [14, 25, 1.1]].forEach(([x, z, s], i) => L.push({ g: A[i % 2], m: M(x, z, i * 1.7, 0, 0.05, 0.08, s) })); const m = new THREE.Mesh(fusion(L), mat); m.frustumCulled = false; G.add(m); return G;
}
