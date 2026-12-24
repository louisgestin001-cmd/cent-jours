// Ce qui n'appartient qu'aux lieux de l'histoire : leurs enseignes, leurs images, le wagon, l'horloge, les charpentes. Tout est donné dans
// le repère du plan d'origine, puis suivi jusqu'à l'endroit où la ville a posé le bâtiment.
import * as THREE from 'three';
import * as Rue from '../briques/rue.ts';
import { fusion } from '../procedural/sculpt.ts';
import { hTas, reste } from './batir.ts';
import { brule } from './mobilier.ts';
import { centre } from './modele.ts';
import type { Plan } from './plans.ts';
import { PLANS, TAS } from './quartier.ts';
import type { Ville } from './tracer.ts';
type L = Parameters<typeof fusion>[0];
export interface Point { x: number; y: number; z: number }
/** Décalage entre le plan d'origine d'un lieu et sa place en ville. */
export const decalage = (V: Ville, lieu: string): [number, number] => { const b = V.lieux[lieu], p = PLANS.find(q => q.id === lieu); if (!b || !p) return [0, 0]; const [cx, cz] = centre(p); return [b.x - cx, b.z - cz]; };
const M = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
const plan = (id: string): Plan => PLANS.find(q => q.id === id)!;
function charpente(id: string, n: number): L { const p = plan(id), G: L = [], [a0, b0, a1, b1] = p.boite, l = b1 - b0 - 0.4, g = Rue.ferme(l, l / 2 * 0.62), HT = p.h + 0.14; for (let i = 0; i < n; i++) { const x = a0 + (a1 - a0) * (i + 0.5) / n, z = (b0 + b1) / 2; if (Math.min(reste(p.impacts, HT, p.graine, x, b0), reste(p.impacts, HT, p.graine, x, b1)) > HT - 0.3) G.push({ g, m: M(x, p.h - 0.02, z, Math.PI / 2) }); else if (i % 2 === 0) G.push({ g, m: M(x + 0.5, 0.42 + hTas(TAS, x, z) * 0.6, z + (i % 4 ? -0.8 : 0.8), Math.PI / 2 + 0.14, 1.22, 0.05), sol: true }); } return G; }
/** Un maillage par lieu. */
export function orner(V: Ville, mat: THREE.Material): { G: THREE.Group; C: { x: number; z: number; r: number; h: number }[] } {
  const G = new THREE.Group(), C: { x: number; z: number; r: number; h: number }[] = [], en = (k: Parameters<typeof Rue.enseigne>[0], w: number, h: number, m: THREE.Matrix4) => ({ g: Rue.enseigne(k, w, h, true), m }), im = (k: Parameters<typeof Rue.image>[0], x: number, y: number, z: number, a: number, w: number, h: number, rz = 0.05 * Math.sin(x), c = '#a59c8c') => ({ g: Rue.image(k, w, h, c), m: M(x, y, z, a, 0, rz) });
  const D: Record<string, () => L> = {
    superette: () => [en('superette', 5.6, 0.82, M(-2, 2.88, -26.80, 0, 0.05, -0.055)), im('consignes', -9.88, 1.7, -28.6, Math.PI / 2, 0.63, 0.9)],
    pharmacie: () => [en('pharmacie', 4.0, 0.68, M(-29.4, 3.05, -24.80, 0, 0, 0.02)), im('croix', -22.4, 3.2, -24.86, 0, 0.7, 0.7, 0, '#50584f')],
    gendarmerie: () => [en('gendarmerie', 4.4, 0.75, M(-49, 2.86, -25.80, 0, 0, 0.06)), im('plan', -52.6, 1.65, -30.12, Math.PI, 1.4, 1.2), im('merle', -44.5, 1.7, -30.12, Math.PI, 0.6, 0.6)],
    ecole: () => [en('ecole', 4.2, 0.6, M(23, 2.72, -27.80, 0, 0, -0.03)), im('tableau', 18.5, 1.7, -32.12, Math.PI, 2.6, 1.07)],
    garage: () => [en('garage', 4.6, 0.78, M(-23.80, 3.40, 17.2, Math.PI / 2, 0, 0.04))], pompage: () => [en('pompage', 0.95, 0.59, M(-41.80, 1.75, 39.0, Math.PI / 2))],
    gare: () => { C.push({ x: 45.5, z: -25.4, r: 0.2, h: 4 }); return [en('gare', 4.6, 0.66, M(42, 3.81, -27.80, 0, 0, 0.035)), en('gare', 3.4, 0.49, M(45.2, 3.55, -34.12, Math.PI, 0, -0.05)), im('departs', 41.95, 2.65, -33.86, 0, 2.2, 1.06, 0.07), im('heure', 45, 3.6, -33.86, 0, 0.85, 0.85, 0), im('consigne', 36.14, 2.35, -31, Math.PI / 2, 1.3, 0.40), im('affiche', 36.13, 1.6, -29.3, Math.PI / 2, 0.5, 0.72), im('consignes', 53.86, 1.6, -29.4, -Math.PI / 2, 0.5, 0.72), { g: Rue.horlogeRue(true), m: M(45.5, -0.10, -25.4, 0.12), sol: true }, { g: brule(Rue.wagon(), 0.62), m: M(45.5, -0.20, -43.0, Math.PI / 2 + 0.05, 0, 0.085), sol: true }, ...[[40.6, -36.6], [46.8, -36.2], [44.2, -30.2], [50.4, -36.8]].map(([x, z], i) => ({ g: brule(Rue.bagages(i), 0.7), m: M(x, hTas(TAS, x, z), z, i * 1.3), sol: true })), ...charpente('gare', 5)]; },
    eglise: () => [...Array.from({ length: 9 }, (_, i) => im(i % 4 === 1 ? 'noms' : 'avis', 18.9 + i * 0.56, 1.45 + 0.28 * Math.sin(i * 2.3), 40.87, Math.PI, i % 4 === 1 ? 0.62 : 0.34, i % 4 === 1 ? 0.58 : 0.42, 0.05 * Math.sin(i * 3))), ...charpente('eglise', 6)],
  };
  for (const id in D) { const [dx, dz] = decalage(V, id), n = C.length, m = new THREE.Mesh(fusion(D[id]()), mat); for (let i = n; i < C.length; i++) { C[i].x += dx; C[i].z += dz; } m.position.set(dx, 0, dz); m.updateMatrix(); G.add(m); } return { G, C };
}
