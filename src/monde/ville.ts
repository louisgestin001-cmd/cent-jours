// La ville, côté lumière : tous les modèles de bâtiments posés sur une plaine de cendre, assez loin les uns des autres pour ne pas
// se faire d'ombre. Une seule cuisson les éclaire tous ; en jeu, chacun est exemplarisé par centaines.
import { Mat, type LightKey, type ProbeGridSpec, type StaticScene, type Vec3 } from '../core/types.ts';
import { PatchBuilder } from '../procedural/patches.ts';
import { eriger, type Sortie, type Tas } from './batir.ts';
import { catalogue, centre, dePlan, sondes, type Modele } from './modele.ts';
import { maison } from './maison.ts';
import { monter } from './monter.ts';
import type { Bloc, Plan } from './plans.ts';
import { CLES, PLANS, TAS } from './quartier.ts';
/** Le clocher, qui tient à l'église. */
export const CLOCHER: Bloc = { x0: 3, z0: 29.4, x1: 7.9, z1: 34.4, niv: 5, ext: Mat.Crepi, extC: [0.52, 0.49, 0.43], graine: 214, impacts: [[4.6, 28.8, 4.4, 8.4], [8, 34.6, 2.4, 11.5]] };
export const LIEUX: Plan[] = PLANS;
/** Gravats de l'ancienne carte qui touchent un lieu. */
const tasDe = (p: Plan): Tas[] => TAS.filter(([x, z, r]) => x > p.boite[0] - r - 1.5 && x < p.boite[2] + r + 1.5 && z > p.boite[1] - r - 1.5 && z < p.boite[3] + r + 1.5);
let cache: Modele[] | null = null;
/** Tous les modèles, toujours dans le même ordre : la lumière cuite en dépend. */
export function modeles(): Modele[] { if (cache) return cache; const L = [maison(), ...LIEUX.map(p => dePlan(p, tasDe(p))), ...catalogue()]; for (const m of L) { if (m.id === 'eglise') { const [a, c] = centre(LIEUX.find(p => p.id === 'eglise')!); m.pleins = [{ x0: CLOCHER.x0 - a, z0: CLOCHER.z0 - c, x1: CLOCHER.x1 - a, z1: CLOCHER.z1 - c, h: 12 }]; } if (m.id === 'pompage') m.pleins = [{ x0: -9.2, z0: 6.3, x1: -4.8, z1: 10.7, h: 14 }]; } return cache = L; }
/** Déplace des carreaux déjà posés. */
export function glisser(B: PatchBuilder, de: number, dx: number, dz: number): void { for (let i = de; i < B.patches.length; i++) { const p = B.patches[i], f = p.f, g = p.facing; p.f = (u, v) => { const q = f(u, v); return [q[0] + dx, q[1], q[2] + dz]; }; if (typeof g === 'function') p.facing = q => g([q[0] - dx, q[1], q[2] - dz]); if (p.suie) p.suie = [p.suie[0] + dx, p.suie[1] + dz, p.suie[2], p.suie[3], p.suie[4]]; } }
/** Un modèle complet, avec ce qui lui est accolé. */
export function eleve(B: PatchBuilder, m: Modele, loin: boolean): Sortie {
  const S = monter(B, m, true, { loin }), n0 = B.patches.length; if (m.id === 'eglise') { const [a, c] = centre(LIEUX.find(p => p.id === 'eglise')!); const T = eriger(B, CLOCHER, true); glisser(B, n0, -a, -c); S.bouts.push(...T.bouts.map(q => ({ ...q, p: [q.p[0] - a, q.p[1], q.p[2] - c] as Vec3 }))); for (let i = n0; i < B.patches.length; i++) { B.patches[i].ext = true; B.patches[i].lieu = [0, -1]; } }
  if (m.id === 'pompage') { const cx = -7, cz = 8.5, cyl = (r0: number, r1: number, y0: number, y1: number, d: number) => { for (let i = 0; i < 4; i++) B.add({ f: (u, v) => { const a = (i + u) * Math.PI / 2, r = r0 + (r1 - r0) * v; return [cx + Math.cos(a) * r, y0 + (y1 - y0) * v, cz + Math.sin(a) * r]; }, nu: loin ? 3 : 7, nv: 1, mat: Mat.BetonBrut, albedo: [0.44, 0.43, 0.40], facing: w => [w[0] - cx, 0.01, w[2] - cz], density: d, smooth: true, ext: true }); }; cyl(2.0, 1.7, -0.2, 14, 1.5); cyl(1.7, 5.4, 14, 17, 1.5); cyl(5.4, 5.4, 17, 21, 1.5); cyl(5.4, 0.1, 21, 22, 1); }
  return S;
}
const PAS = 66, COL = 7;
export const place = (i: number): [number, number] => [(i % COL) * PAS, Math.floor(i / COL) * PAS];
export interface VilleCuite { scene: StaticScene; /** premier carreau de chaque modèle, puis la fin */ bornes: number[]; sorties: Sortie[] }
export function construireVille(): VilleCuite {
  const B = new PatchBuilder(), L = modeles(), bornes: number[] = [], sorties: Sortie[] = [], G: ProbeGridSpec[] = []; L.forEach((m, i) => { const n0 = B.patches.length, [x, z] = place(i); bornes.push(n0); sorties.push(eleve(B, m, false)); glisser(B, n0, x, z); const g = sondes(m); G.push({ ...g, origin: [g.origin[0] + x, g.origin[1], g.origin[2] + z] }); }); bornes.push(B.patches.length);
  B.add({ f: (u, v) => [-120 + 640 * u, -0.1, -120 + 640 * v], nu: 2, nv: 2, mat: Mat.Fantome, albedo: [0.17, 0.155, 0.14], facing: [0, 1, 0], density: 0.02 });
  // Le soleil vient des quatre côtés à la fois, un quart de sa force chacun : un bâtiment tourné reste juste
  const keys: LightKey[] = CLES.flatMap(k => [0, 1, 2, 3].map(q => { const [x, y, z] = k.sunDir, c = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q]; return { ...k, sunDir: [x * c + z * s, y, -x * s + z * c] as Vec3 }; })); return { scene: B.build(2048, 5, G, keys), bornes, sorties };
}
export const construire = (): StaticScene => construireVille().scene;
