// Le tunnel du col : le 16 h 12 arrêté au rouge, et la petite ville qui a poussé autour.
import * as THREE from 'three';
import { Mat, type LightKey, type StaticScene, type Vec3 } from '../core/types.ts';
import { lampions, linge, train } from '../briques/machines.ts';
import { bagages, caisseMil, cartons, fut, image, voie } from '../briques/rue.ts';
import { vivre } from '../briques/vivres.ts';
import { modele } from '../briques/meubles.ts';
import { PatchBuilder } from '../procedural/patches.ts';
import { PropBuilder, Stuff } from '../procedural/props.ts';
import { fusion } from '../procedural/sculpt.ts';
const L0 = -54, L1 = 12, R = 4.4, H = 2.3, F = 3.4, N: Vec3 = [0, 0, 0];
const arche = (t: number): [number, number] => { const bas = H, arc = Math.PI * R * 0.9, T = 2 * bas + arc, s = t * T; if (s < bas) return [-R, s]; if (s > bas + arc) return [R, T - s]; const a = Math.PI * (1 - (s - bas) / arc); return [Math.cos(a) * R, H + Math.sin(a) * F]; };
export const LAMPES: [number, number][] = [[0.2, 6], [-0.2, 0.5], [0.3, -4.5], [-0.2, -9.5], [0.2, -15], [0, -24], [0, -34]];
export const CLES: LightKey[] = [0, 1].map(() => ({ sunDir: [0.1, 0.97, 0.15] as Vec3, sunE: N, zenith: N, horizon: N, ground: N, sunRadius: 0.05, lampe: [1, 1, 1] as Vec3, urgence: [0, 0, 0] as Vec3 }));
export function construire(): StaticScene {
  const B = new PatchBuilder(), n = 11; for (let k = 0; k < n; k++) { const z0 = L0 + (L1 - L0) * k / n, l = (L1 - L0) / n; B.add({ f: (a, b) => { const [x, y] = arche(a); return [x, y, z0 + l * b]; }, nu: 40, nv: 2, mat: Mat.Brique, albedo: [0.33, 0.24, 0.19], facing: p => [-p[0], 2.2 - p[1], 0], density: 7, smooth: true }); B.quad([-R, 0, z0], [2 * R, 0, 0], [0, 0, l], [0, 1, 0], Mat.Gravats, [0.24, 0.22, 0.20], 6); }
  for (const [z, s] of [[L0, 1], [L1, -1]]) B.quad([-R, 0, z], [2 * R, 0, 0], [0, H + F, 0], [0, 0, s], Mat.BetonBrut, [0.2, 0.2, 0.2], 2); for (const [x, z] of LAMPES) { B.quad([x - 0.34, 4.86, z - 0.12], [0.68, 0, 0], [0, 0, 0.24], [0, -1, 0], Mat.Lampe, [10 + 58, 10 + 38, 10 + 19], 6); }
  B.box([0.35, 0.5, L0 + 2], [3.35, 3.5, -10.3], Mat.Fantome, [0.30, 0.22, 0.18], 'xXyYzZ'); return B.build(768, 6, [{ origin: [-3.7, 0.35, -22], cell: [1.85, 1.5, 2.1], dims: [5, 3, 16], box: [[0, 0, 0], [0, 0, 0]] }], CLES);
}
export const RONDS: [number, number, number, number][] = [[0.2, 4, 7, 1], [0, -4, 6.5, 1], [-0.4, -9.5, 6, 0.9], [0, -18, 9, 0.6]];
export function habiller(mat: THREE.Material): THREE.Group {
  const G = new THREE.Group(), M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)), L: Parameters<typeof fusion>[0] = [], B = new PropBuilder(731);
  L.push({ g: train(3), m: M(1.85, 0.13, -10.2) }, { g: voie(66), m: M(-1.95, -0.10, -21) }, { g: voie(66), m: M(1.85, -0.10, -21) }, { g: linge(4.6, 1), m: M(-1.9, 3.0, -8.4, 0.10) }, { g: linge(3.8, 2), m: M(-2.2, 2.85, -12.6, -0.12) }, { g: linge(4.2, 5), m: M(-2.0, 3.0, -17.5, 0.08) }, { g: lampions(8.0), m: M(0, 3.75, -2.6, 0.04) }, { g: lampions(8.0), m: M(0, 3.85, -6.8, -0.05) }, { g: lampions(7.8), m: M(0, 3.8, 2.6, 0.03) });
  for (const [x, z] of LAMPES) { B.dans({ at: [x, 5.0, z] }, q => { q.cyl(0.02, 0.02, 0.7, { color: '#23211f', stuff: Stuff.Metal, at: [0, 0.30, 0] }, 8); q.lathe([[0.40, -0.10], [0.36, -0.02], [0.12, 0.10], [0.04, 0.14]], { color: '#3f4a44', stuff: Stuff.Tole }, 24); q.ball(0.075, { color: '#ffdca0', stuff: Stuff.Lueur, at: [0, -0.06, 0] }, 12); }); } L.push({ g: B.build() });
  [[3.3, -2.2, 1], [3.35, 0.6, 3], [-3.4, -3.0, 0], [-3.3, -9.6, 2], [-3.2, 1.8, 5]].forEach(([x, z, g]) => L.push({ g: bagages(g), m: M(x, 0.02, z, g * 1.7), sol: true })); L.push({ g: caisseMil(), m: M(2.9, 0, -5.4, 0.2), sol: true }, { g: cartons(), m: M(-3.3, 0, -6.6, 1.1), sol: true }, { g: fut('#4a3a30'), m: M(0.15, 0, -4.3), sol: true }, { g: vivre('riz'), m: M(2.7, 0.47, -5.4, 0.4) }, { g: vivre('bocaux'), m: M(3.15, 0.47, -5.3, 0.9) }, { g: vivre('pack'), m: M(-3.0, 0.03, -4.6, 0.7) }, { g: modele('litCamp'), m: M(-3.3, 0, -12.2) }, { g: modele('litCamp'), m: M(-3.3, 0, -14.6) }, { g: modele('banc'), m: M(1.5, 0.02, -3.2, -0.5), sol: true }, { g: modele('banc'), m: M(-1.25, 0.02, -5.4, 0.9), sol: true }, { g: image('tableau', 2.4, 1.0), m: M(-4.22, 1.75, -1.6, Math.PI / 2 + 0.0) }, { g: image('departs', 1.9, 0.92), m: M(4.22, 1.9, -0.6, -Math.PI / 2) });
  const m = new THREE.Mesh(fusion(L), mat); m.frustumCulled = false; G.add(m); return G;
}
