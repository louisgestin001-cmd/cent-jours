// Le Site Merle : le bunker caché sous le château d'eau. Un couloir, une salle de contrôle, des lits pour deux cents, une serre.
import * as THREE from 'three';
import { Mat, type LightKey, type StaticScene, type Vec3 } from '../core/types.ts';
import { b } from '../briques/meubles.ts';
import { im } from '../briques/planche.ts';
import { PatchBuilder } from '../procedural/patches.ts';
import { PropBuilder, Stuff, type V3 } from '../procedural/props.ts';
import { fusion } from '../procedural/sculpt.ts';
import { batir } from './batir.ts';
import { modele } from '../briques/meubles.ts';
import { grille, m, mur, porte, solides, type Boite, type Piece, type Plan } from './plans.ts';
const SO: Vec3 = [0.19, 0.20, 0.19], BL: Vec3 = [0.17, 0.24, 0.27], P = (id: string, nom: string, x0: number, z0: number, x1: number, z1: number, sol = Mat.SolBeton): Piece => ({ id, nom, x0, z0, x1, z1, sol, solC: SO, mur: Mat.Beton, murC: BL, lampe: 0, plafond: Mat.BetonBrut, plafondC: [0.5, 0.49, 0.46] });
export const PLAN: Plan = { id: 'merle', nom: 'Site Merle', h: 3.4, dens: 13, ext: Mat.BetonBrut, extC: [0.4, 0.4, 0.38], toit: 'aucun', graine: 3, impacts: [], boite: [-10, -30, 10, 5],
  pieces: [P('sas', 'Entrée', -2.4, 0, 2.4, 5), P('couloir', 'Couloir', -1.7, -14, 1.7, 0), P('controle', 'Salle de contrôle', -9, -10, -1.7, -3), P('dortoir', 'Dortoir', 1.7, -12, 9.4, -3), P('serre', 'Serre', -10, -30, 10, -14)],
  murs: [mur('x', 5, -2.4, 2.4), mur('z', -2.4, 0, 5), mur('z', 2.4, 0, 5), mur('x', 0, -2.4, 2.4, porte(0, 1.5, 2.3)), mur('z', -1.7, -14, 0, porte(-6.5, 1.3, 2.2)), mur('z', 1.7, -14, 0, porte(-7.5, 1.3, 2.2)), mur('x', -3, -9, -1.7), mur('x', -10, -9, -1.7), mur('z', -9, -10, -3), mur('x', -3, 1.7, 9.4), mur('x', -12, 1.7, 9.4), mur('z', 9.4, -12, -3), mur('x', -14, -10, 10, porte(0, 2.0, 2.6)), mur('x', -30, -10, 10), mur('z', -10, -30, -14), mur('z', 10, -30, -14)],
  meubles: [m('console', -4.2, -9.4), m('console', -6.4, -9.4), m('tableauElec', -8.8, -5.2, 1), m('tableauElec', -8.8, -7.0, 1), m('bureauAcier', -5.2, -5.2), m('chaise', -5.2, -4.4, 2), m('armoireForte', -2.4, -3.5, 2), ...[3.0, 5.2, 7.4].flatMap(x => [m('litSup', x, -10.8), m('litSup', x, -4.2)]), m('casier', 9.0, -7.4, 3), ...[-6.6, -2.6, 2.6, 6.6].flatMap(x => [-17, -20, -23, -26].map(z => m('bac', x, z))), m('citerne', -9.2, -28.8, 1), m('citerne', -9.2, -27.4, 1), m('pompe', 8.8, -28.6, 3)] };
const N0: Vec3 = [0, 0, 0]; export const CLES: LightKey[] = [0, 1].map(i => ({ sunDir: [0.1, 0.97, 0.15] as Vec3, sunE: N0, zenith: N0, horizon: N0, ground: N0, sunRadius: 0.05, lampe: (i ? [1, 1, 1] : N0) as Vec3, urgence: (i ? [0.05, 0.05, 0.05] : [1, 1, 1]) as Vec3 }));
const TUBES: [number, number][] = [[0, 2.5], [0, -2.5], [0, -7], [0, -11.5], [-4, -6.5], [-7, -6.5], [4, -7.5], [7.2, -7.5]];
export function construire(): StaticScene {
  const B = new PatchBuilder(); batir(B, PLAN, false); const L = (x: number, z: number, y: number, a: number, c: number, e: Vec3, o = 10) => B.quad([x - a, y, z - c], [2 * a, 0, 0], [0, 0, 2 * c], [0, -1, 0], Mat.Lampe, [o + e[0], o + e[1], o + e[2]], 6);
  for (const [x, z] of TUBES) L(x, z, 3.34, 0.62, 0.10, [66, 70, 66]); for (const x of [-6.6, -2.6, 2.6, 6.6]) for (const z of [-17, -20, -23, -26]) L(x, z, 2.5, 1.05, 0.10, [46, 34, 52]);
  for (const [x, y, z, d] of [[-1.58, 2.7, -3.2, 1], [1.58, 2.7, -10.5, -1], [-8.88, 2.7, -8.6, 1], [9.28, 2.7, -9.6, -1], [-9.88, 2.9, -20, 1], [9.88, 2.9, -24, -1]]) B.quad([x, y, z - 0.18], [0, 0, 0.36], [0, 0.14, 0], [d, 0, 0], Mat.Lampe, [1095, 1006, 1003], 6); B.quad([-0.18, 2.75, 4.88], [0.36, 0, 0], [0, 0.14, 0], [0, 0, -1], Mat.Lampe, [1095, 1006, 1003], 6);
  return B.build(1280, 12, [grille(PLAN, 1.05, 4)], CLES);
}
export const solidesMerle = (): Boite[] => solides(PLAN);
export const RONDS: [number, number, number, number][] = [[0, -5, 9, 0.9], [-5.5, -6.5, 4, 0.8], [5.6, -7.5, 4, 0.8], [0, -22, 10, 1]];
export function habillerMerle(mat: THREE.Material): THREE.Group {
  const G = new THREE.Group(), L: Parameters<typeof fusion>[0] = PLAN.meubles.map(q => ({ g: modele(q.k), m: new THREE.Matrix4().makeRotationY((q.r ?? 0) * Math.PI / 2).setPosition(q.x, 0, q.z) })), B = new PropBuilder(73), T = (pts: V3[], r: number, c: string) => B.tube(pts, r, b(c, Stuff.Tole), 10, pts.length * 5);
  for (const [x, z] of TUBES) { B.box(1.4, 0.07, 0.30, b('#6a746e', Stuff.Tole, [x, 3.40, z])); } for (const x of [-6.6, -2.6, 2.6, 6.6]) for (const z of [-17, -20, -23, -26]) { B.box(2.3, 0.09, 0.34, b('#8a918a', Stuff.Tole, [x, 2.56, z])); for (const s of [-1, 1]) B.box(0.01, 0.82, 0.01, b('#8a8c84', Stuff.Metal, [x + s * 0.95, 3.0, z], { ch: 0 })); }
  T([[-1.35, 2.95, 0], [-1.35, 2.95, -7], [-1.35, 2.95, -14]], 0.12, '#5f7078'); T([[1.3, 3.05, 0], [1.3, 3.05, -14]], 0.07, '#7a4a30'); T([[1.45, 2.85, 0], [1.45, 2.85, -14]], 0.045, '#59645a'); T([[-9.6, 3.0, -29.6], [-9.6, 3.0, -14.4]], 0.14, '#5f7078'); T([[9.6, 3.0, -29.6], [9.6, 3.0, -14.4]], 0.14, '#5f7078'); for (let i = 0; i < 6; i++) B.box(3.2, 0.10, 0.12, b('#59645a', Stuff.Tole, [0, 3.3, -1.4 - i * 2.4]));
  B.image(1.5, 1.5, im('merle'), b('#ffffff', Stuff.Image, [0, 1.65, 4.885], { rot: [0, Math.PI, 0] })); B.image(1.1, 1.1, im('merle'), b('#ffffff', Stuff.Image, [-1.585, 1.7, -10.4], { rot: [0, Math.PI / 2, 0] })); B.image(1.4, 1.2, im('plan'), b('#ffffff', Stuff.Image, [-3.6, 1.7, -3.115], { rot: [0, Math.PI, 0] })); B.image(0.63, 0.9, im('consignes'), b('#ffffff', Stuff.Image, [1.585, 1.6, -4.2], { rot: [0, -Math.PI / 2, 0] }));
  for (const z of [-0.2, 0.2]) B.cyl(0.022, 0.022, 3.4, b('#8a8c84', Stuff.Metal, [2.12, 1.7, 3.6 + z]), 10); for (let i = 0; i < 11; i++) B.cyl(0.016, 0.016, 0.4, b('#8a8c84', Stuff.Metal, [2.12, 0.25 + i * 0.29, 3.6], { rot: [Math.PI / 2, 0, 0] }), 8);
  for (const s of [-1, 1]) B.box(0.16, 2.7, 0.34, b("#4a5450", Stuff.Tole, [s * 1.055, 1.35, -14])); B.box(2.3, 0.18, 0.34, b("#4a5450", Stuff.Tole, [0, 2.66, -14])); L.push({ g: B.build() }); const q = new THREE.Mesh(fusion(L), mat); q.frustumCulled = false; G.add(q); return G;
}
/** Porte de la serre : un vantail rond qui roule sur le côté. */
export function porteRonde(): THREE.BufferGeometry { const B = new PropBuilder(75); B.dans({ rot: [Math.PI / 2, 0, 0] }, q => { q.cyl(1.28, 1.28, 0.26, b('#59645e', Stuff.Tole), 48); q.cyl(1.05, 1.05, 0.34, b('#4a5450', Stuff.Tole), 48); q.cyl(0.32, 0.32, 0.44, b('#6a746e', Stuff.Metal), 28); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; q.cyl(0.05, 0.05, 0.40, b('#8a8c84', Stuff.Metal, [Math.cos(a) * 0.88, 0, Math.sin(a) * 0.88]), 12); } for (const a of [0, 1.047, 2.094]) q.box(1.7, 0.38, 0.09, b('#4a5450', Stuff.Tole, undefined, { rot: [0, a, 0] })); }); B.image(0.7, 0.7, im('merle'), b('#ffffff', Stuff.Image, [0, 0, 0.225])); return B.build(); }
