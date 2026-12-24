// La maison pendant les six minutes : tout l'intérieur, volets d'acier baissés. On ne voit pas la ville, et on ne sort pas ; elle
// n'est construite qu'après. Le jour qui filtre entre les lames vire à l'orange à mesure que l'heure approche.
import * as THREE from 'three';
import { Mat, type LightKey, type StaticScene, type Vec3 } from '../core/types.ts';
import { b, meuble, trappe } from '../briques/meubles.ts';
import { image } from '../briques/rue.ts';
import type { ObjetK } from '../briques/objets.ts';
import { NOM_VIVRE, type VivreK } from '../briques/vivres.ts';
import { PatchBuilder } from '../procedural/patches.ts';
import { PropBuilder, Stuff } from '../procedural/props.ts';
import type { MondeDef } from './Monde.ts';
import { fusion } from '../procedural/sculpt.ts';
import { maison, TRAPPE } from './maison.ts';
import { menuiserie } from './menuiserie.ts';
import { solDe, solidesDe, type Modele, type PieceM } from './modele.ts';
import { monter } from './monter.ts';
import { EP, emprise, TAILLE, type Boite, type MeubleK, type Trou } from './plans.ts';
export { TRAPPE };
export const FOYER: Modele = maison();
const Z: Vec3 = [0, 0, 0], cle = (lampe: Vec3, urgence: Vec3): LightKey => ({ sunDir: [0.12, 0.96, 0.2], sunE: Z, zenith: Z, horizon: Z, ground: Z, sunRadius: 0.05, lampe, urgence });
/** Lampes des pièces, puis lumière du dehors entre les lames. */
export const CLES: LightKey[] = [cle([1, 1, 1], [1, 0.93, 0.80]), cle([0.24, 0.17, 0.11], [3.6, 0.95, 0.20])];
interface Lampe { x: number; z: number; n: number; y: number; c: number }
const lampesDe = (q: PieceM): [number, number][] => { const w = q.x1 - q.x0, d = q.z1 - q.z0, nx = Math.max(1, Math.round(w / 4.6)), nz = Math.max(1, Math.round(d / 4.6)), L: [number, number][] = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) L.push([q.x0 + w * (i + 0.5) / nx, q.z0 + d * (j + 0.5) / nz]); return L; };
export const LAMPES: Lampe[] = FOYER.niv.flatMap((N, n) => N.pieces.flatMap(q => lampesDe(q).map(([x, z]) => ({ x, z, n, y: N.y + N.h, c: Math.min(q.x1 - q.x0, q.z1 - q.z0) < 2.4 ? 0.17 : 0.24 }))));
/** Pour les objets posés : ronds de lumière au sol, niveau par niveau. */
export const RONDS: [number, number, number, number, number][] = LAMPES.map(l => [l.x, l.z, l.c < 0.2 ? 1.35 : 1.75, 1, l.n]), NIVEAUX = FOYER.niv.map(N => ({ y: N.y, h: N.h }));
/** Baies du dehors, chacune avec son volet. `dn` : distance du volet à l'axe du mur. */
const BAIES = FOYER.niv.flatMap((N, n) => N.murs.flatMap(w => { const [x0, z0, x1, z1] = FOYER.boite, s = w.axe === 'x' ? (Math.abs(w.c - z0) < 0.05 ? -1 : Math.abs(w.c - z1) < 0.05 ? 1 : 0) : (Math.abs(w.c - x0) < 0.05 ? -1 : Math.abs(w.c - x1) < 0.05 ? 1 : 0); return s ? w.trous.map(t => ({ n, y: N.y, axe: w.axe, c: w.c, s, t })) : []; }));
export function construire(): StaticScene {
  const B0 = new PatchBuilder(); monter(B0, FOYER, false, { k: 2.35 }); const B = new PatchBuilder(); for (const p of B0.patches) if ((p.lieu ? p.lieu[1] >= 0 : !p.ext) && p.mat !== Mat.Planches && p.mat !== Mat.Toit) B.add(p);
  for (const l of LAMPES) { const e = l.c < 0.2 ? 1.25 : 1; B.quad([l.x - l.c, l.y - 0.035, l.z - l.c], [2 * l.c, 0, 0], [0, 0, 2 * l.c], [0, -1, 0], Mat.Lampe, [10 + 44 * e, 10 + 31 * e, 10 + 17.5 * e], 6); }
  for (const { y, axe, c, s, t } of BAIES) { const P = (u: number, h: number, d: number): Vec3 => axe === 'x' ? [u, y + h, c + s * d] : [c + s * d, y + h, u], U = (l: number): Vec3 => axe === 'x' ? [l, 0, 0] : [0, 0, l], F: Vec3 = axe === 'x' ? [0, 0, -s] : [-s, 0, 0], w = t.b - t.a, h = t.y1 - t.y0; B.quad(P(t.a - 0.02, t.y0 - 0.02, EP / 2 - 0.004), U(w + 0.04), [0, h + 0.04, 0], F, Mat.Tole, [0.16, 0.17, 0.17], 6); for (const v of lames(t)) B.quad(P(t.a + 0.05, v, EP / 2 - 0.036), U(w - 0.10), [0, 0.011, 0], F, Mat.Lampe, [1000 + 21, 1000 + 20, 1000 + 18], 6); }
  const [x0, z0, x1, z1] = FOYER.boite, X = 28, Zn = 21, ny = 8; return B.build(1024, 10, [{ origin: [x0 + 0.35, 0.35, z0 + 0.35], cell: [(x1 - x0 - 0.7) / (X - 1), (FOYER.HT - 0.8) / (ny - 1), (z1 - z0 - 0.7) / (Zn - 1)], dims: [X, ny, Zn], box: [[x0 - 1, -1, z0 - 1], [x1 + 1, 8, z1 + 1]] }], CLES);
}
/** Hauteurs des jours : deux lames mal fermées, et le bas du volet. */
const lames = (t: Trou): number[] => { const h = t.y1 - t.y0, g = Math.abs(Math.sin(t.a * 12.9 + t.b * 4.1)); return [t.y0 + 0.012, t.y0 + 0.076 * Math.round(h * (0.35 + 0.2 * g) / 0.076) + 0.002, t.y0 + 0.076 * Math.round(h * (0.70 + 0.15 * g) / 0.076) + 0.002]; };
function volets(L: typeof BAIES): THREE.BufferGeometry {
  const B = new PropBuilder(77); for (const { y, axe, c, s, t } of L) { const w = t.b - t.a, h = t.y1 - t.y0, a = axe === 'x' ? (s > 0 ? Math.PI : 0) : (s > 0 ? -Math.PI / 2 : Math.PI / 2), u = (t.a + t.b) / 2, d = EP / 2 - 0.022, at: [number, number, number] = axe === 'x' ? [u, y, c + s * d] : [c + s * d, y, u], J = lames(t); B.dans({ at, rot: [0, a, 0] }, q => { for (let v = 0.0; v < h - 0.02; v += 0.076) { const Y = t.y0 + v; if (J.some(j => Math.abs(j - Y) < 0.02) && v > 0.02) { q.box(w, 0.050, 0.014, b('#6f7878', Stuff.Tole, [0, Y + 0.045, 0], { ch: 0.004 })); continue; } q.box(w, 0.070, 0.014, b('#6f7878', Stuff.Tole, [0, Y + 0.037, 0], { ch: 0.005 })); } for (const g of [-1, 1]) q.box(0.05, h, 0.05, b('#4f5757', Stuff.Tole, [g * (w / 2 - 0.02), t.y0 + h / 2, 0.012], { ch: 0 })); q.box(w * 0.5, 0.05, 0.03, b('#a3321f', Stuff.Tole, [0, t.y0 + 0.16, 0.018])); }); } return B.build({ ao: false });
}
const plafonnier = (c: number): THREE.BufferGeometry => { const B = new PropBuilder(78); for (const [x, z, w, d] of [[0, c + 0.012, 2 * c + 0.05, 0.024], [0, -c - 0.012, 2 * c + 0.05, 0.024], [c + 0.012, 0, 0.024, 2 * c], [-c - 0.012, 0, 0.024, 2 * c]]) B.box(w, 0.045, d, b('#b08c4a', Stuff.Metal, [x, -0.022, z], { ch: 0 })); return B.build({ ao: false }); };
/** Meubles, portes, volets, cadres : une géométrie par quart d'étage, pour ne dessiner que ce qu'on regarde. */
export function habiller(mat: THREE.Material): THREE.Group {
  const G = new THREE.Group(), Q = new Map<string, Parameters<typeof fusion>[0]>(), met = (x: number, y: number, z: number, e: Parameters<typeof fusion>[0][number]) => { const k = `${y > 2.5 ? 1 : 0},${Math.floor((x + 11) / 7.4)},${z > -1 ? 1 : 0}`, L = Q.get(k); if (L) L.push(e); else Q.set(k, [e]); }, M = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), geo = new Map<MeubleK, THREE.BufferGeometry>();
  FOYER.niv.forEach(N => { for (const q of N.meubles!) { let g = geo.get(q.k); if (!g) geo.set(q.k, g = meuble(q.k)); met(q.x, N.y, q.z, { g, m: M(q.x, N.y + (TAILLE[q.k].mou ? 0.004 : 0), q.z, (q.r ?? 0) * Math.PI / 2), sol: true }); } });
  const p1 = plafonnier(0.17), p2 = plafonnier(0.24); for (const l of LAMPES) met(l.x, l.y - 2, l.z, { g: l.c < 0.2 ? p1 : p2, m: M(l.x, l.y, l.z) });
  for (const o of BAIES) { const u = (o.t.a + o.t.b) / 2, [x, z] = o.axe === 'x' ? [u, o.c] : [o.c, u]; met(x, o.y, z, { g: volets([o]) }); }
  // Cadres, calendrier, consignes
  for (const [k, x, y, z, a, w, h] of [['photo', -6.9, 1.75, 0.115, 0, 0.5, 0.4], ['affiche', -2.32, 1.6, 6.2, -Math.PI / 2, 0.5, 0.72], ['calendrier', 6.88, 1.6, -0.75, -Math.PI / 2, 0.3, 0.4], ['consignes', 3.4, 1.55, -0.115, Math.PI, 0.5, 0.72], ['photo', -4.0, 1.6, -0.115, Math.PI, 0.42, 0.34], ['dessin', -5.2, 1.5, -1.785, 0, 0.4, 0.32], ['photo', 2.32, 1.7, 7.0, Math.PI / 2, 0.5, 0.4], ['plan', -10.88, 1.65, -6.6, Math.PI / 2, 1.2, 1.0], ['dessin', -9.6, FOYER.niv[1].y + 1.3, -7.885, 0, 0.5, 0.4], ['dessin', 2.32, FOYER.niv[1].y + 1.4, 3.0, Math.PI / 2, 0.4, 0.32], ['photo', 0.6, FOYER.niv[1].y + 1.6, -0.115, Math.PI, 0.5, 0.4]] as const) met(x, y > 2.9 ? 3 : 0, z, { g: image(k, w, h), m: M(x, y, z, a) });
  for (const L of Q.values()) G.add(new THREE.Mesh(fusion(L), mat)); G.add(new THREE.Mesh(menuiserie(FOYER, null, false, true), mat)); const t = new THREE.Mesh(trappe(), mat); t.position.set(TRAPPE.x, 0, TRAPPE.z); G.add(t); return G;
}
/** Murs, meubles, et les trois portes condamnées. */
export function collisions(): Boite[] {
  const L = solidesDe(FOYER, false); for (const o of BAIES) if (o.t.y0 < 0.1) L.push(o.axe === 'x' ? { x0: o.t.a, x1: o.t.b, z0: o.c - EP / 2, z1: o.c + EP / 2, y0: o.y, h: o.y + 2.5 } : { z0: o.t.a, z1: o.t.b, x0: o.c - EP / 2, x1: o.c + EP / 2, y0: o.y, h: o.y + 2.5 });
  for (const N of FOYER.niv) for (const q of N.meubles!) if (!TAILLE[q.k].mou) { const e = emprise(q); L.push({ ...e, y0: N.y, h: N.y + e.h }); } return L;
}
export const sol = (x: number, z: number, y: number): number => solDe(FOYER, x, z, y, false) ?? 0;
/** Devant les portes : on essaie, on comprend. */
export const PORTES: { x: number; z: number; t: string; dit: string }[] = [{ x: 0.75, z: 7.7, t: 'Ouvrir la porte d’entrée', dit: 'Le volet d’acier d’Émile est tombé derrière la porte. Rien n’entre, rien ne sort. Il ne reste que la trappe.' }, { x: 9.0, z: 7.7, t: 'Lever la porte du garage', dit: 'Verrouillée d’en bas, comme les autres. Émile avait tout relié à la sirène.' }, { x: 7.0, z: -7.7, t: 'Ouvrir la porte de derrière', dit: 'De l’acier. Dehors, des gens courent. Vous les entendez, vous ne pouvez rien.' }];
// ---- ce qu'on peut emporter
export interface Prise { k: ObjetK; v?: VivreK; x: number; y: number; z: number; ry: number; nom: string }
type Coin = { x: number; y: number; z: number; ry: number; l: number; u: string; haut: number };
/** Planches de l'étagère ouverte. */
const PLANCHES = [0.174, 0.604, 1.034, 1.464];
/** Tous les endroits où poser quelque chose : dessus de meubles, planches, sol le long des murs. */
function coins(al: () => number, solide: (x: number, z: number, r: number, y: number) => boolean): Coin[] {
  const C: Coin[] = []; FOYER.niv.forEach((N, n) => {
    const chez = (x: number, z: number) => N.pieces.find(q => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1)?.id ?? ''; for (const q of N.meubles!) { const T = TAILLE[q.k], a = (q.r ?? 0) * Math.PI / 2, co = Math.cos(a), si = Math.sin(a), pt = (u: number, v: number, y: number, l: number, haut = 1) => { const x = q.x + u * co + v * si, z = q.z - u * si + v * co; C.push({ x, y: N.y + y, z, ry: a + (al() - 0.5) * 0.7, l, u: chez(x, z), haut }); };
      if (q.k === 'rayonnage') { for (const y of PLANCHES) for (const u of [-0.56, -0.19, 0.19, 0.56]) pt(u + (al() - 0.5) * 0.06, 0, y, 0.36, 3); continue; } if (T.pose === undefined || q.k === 'tele') continue; const nu = Math.max(1, Math.floor((T.w - 0.18) / 0.46)), profond = q.k === 'table' || q.k === 'lit'; for (let i = 0; i < nu; i++) { const u = (i - (nu - 1) / 2) * (T.w - 0.24) / nu; if (q.k === 'evier' || q.k === 'commode' && u > 0.05 || q.k === 'bureau' && u > 0.3) continue; for (const v of profond ? [-T.d * 0.24, T.d * 0.24] : [T.d * (q.k === 'canape' || q.k === 'fauteuil' ? 0.12 : 0.05)]) pt(u + (al() - 0.5) * 0.08, v, T.pose, profond ? 0.36 : Math.min(0.40, T.d - 0.08), 2); } }
    for (const p of N.pieces) for (let i = 0; i < 90; i++) { const c = Math.floor(al() * 4), t = al(), e = 0.36 + al() * 0.25, x = c === 0 ? p.x0 + e : c === 1 ? p.x1 - e : p.x0 + 0.4 + t * (p.x1 - p.x0 - 0.8), z = c === 2 ? p.z0 + e : c === 3 ? p.z1 - e : p.z0 + 0.4 + t * (p.z1 - p.z0 - 0.8); if (solide(x, z, 0.21, N.y + 0.01) || Math.hypot(x - TRAPPE.x, z - TRAPPE.z) < 1.4 && !n) continue; if (N.murs.some(w => w.trous.some(o => o.y0 < 0.1 && (w.axe === 'x' ? Math.abs(z - w.c) < 0.75 && x > o.a - 0.15 && x < o.b + 0.15 : Math.abs(x - w.c) < 0.75 && z > o.a - 0.15 && z < o.b + 0.15)))) continue; if (n && x > -2.4 && x < -0.6 && z > 1.4 && z < 7.2 || !n && x > -2.4 && x < -0.6 && z > 1.4 && z < 7.4) continue; C.push({ x, y: N.y, z, ry: al() * 6.28, l: 0.6, u: p.id, haut: 0 }); } }); return C;
}
const VIV: Record<'conserve' | 'eau', [VivreK | null, number, number][]> = { /* modèle, part, place qu'il lui faut */ conserve: [[null, 5, 0.26], ['boites', 5, 0.34], ['bocaux', 4, 0.34], ['riz', 2, 0.38], ['biscuits', 2, 0.34], ['ration', 1, 0.34], ['panier', 1, 0.5]], eau: [[null, 6, 0.26], ['bidon', 4, 0.34], ['pack', 4, 0.40], ['bonbonne', 1, 0.5]] };
/** Ce qu'il y a dans la maison, et dans quelles pièces on a le plus de chances de le trouver. */
const LISTE: { k: ObjetK; n: number; ou: string[] }[] = [
  { k: 'conserve', n: 70, ou: ['cuisine', 'cellier', 'cellier', 'manger', 'buanderie', 'debarras', 'salon', 'jeux', 'garage'] }, { k: 'eau', n: 58, ou: ['cuisine', 'cellier', 'cellier', 'garage', 'buanderie', 'eau', 'bainH', 'bain2', 'debarras', 'couloirH'] },
  { k: 'trousse', n: 7, ou: ['eau', 'bainH', 'bain2', 'lingerie', 'couture'] }, { k: 'iode', n: 3, ou: ['eau', 'bainH', 'bureau'] }, { k: 'couverture', n: 7, ou: ['parents', 'bleue', 'verte', 'amis', 'lingerie', 'dressing', 'salon'] }, { k: 'pile', n: 9, ou: ['bureau', 'atelier', 'garage', 'jeux', 'debarras', 'couture', 'palier'] }, { k: 'filtre', n: 6, ou: ['atelier', 'garage', 'debarras', 'cellier'] }, { k: 'masque', n: 2, ou: ['atelier', 'debarras', 'garage'] }, { k: 'lampe', n: 2, ou: ['couloir', 'parents', 'garage', 'palier'] }, { k: 'radio', n: 1, ou: ['salon', 'bureau', 'couture'] }, { k: 'hache', n: 1, ou: ['atelier', 'garage'] }, { k: 'outils', n: 2, ou: ['atelier', 'garage'] }, { k: 'carte', n: 1, ou: ['bureau', 'palier'] }, { k: 'livre', n: 2, ou: ['bureau', 'salon', 'jeux', 'verte'] }, { k: 'jeu', n: 2, ou: ['jeux', 'salon', 'bleue'] }, { k: 'valise', n: 2, ou: ['dressing', 'debarras', 'parents', 'amis'] }, { k: 'graines', n: 2, ou: ['atelier', 'garage', 'buanderie'] }, { k: 'bois', n: 9, ou: ['atelier', 'garage', 'debarras', 'salon'] }, { k: 'ferraille', n: 9, ou: ['atelier', 'garage', 'debarras', 'buanderie'] }, { k: 'tissu', n: 10, ou: ['lingerie', 'couture', 'dressing', 'verte', 'bleue', 'amis', 'parents'] }, { k: 'essence', n: 2, ou: ['garage', 'atelier'] },
];
/** Répartit tout : même tirage chez les deux joueurs. */
export function repartir(al: () => number, solide: (x: number, z: number, r: number, y: number) => boolean, noms: Record<ObjetK, string>): Prise[] {
  const C = coins(al, solide), P: Prise[] = [], pris: { x: number; y: number; z: number; l: number }[] = [], ordre = LISTE.flatMap(q => Array.from({ length: q.n }, (_, i) => ({ q, i }))).sort((a, b) => a.q.n - b.q.n || a.i - b.i);
  for (const { q, i } of ordre) { let v: VivreK | undefined, l = q.k === 'valise' || q.k === 'essence' || q.k === 'outils' ? 0.42 : q.k === 'bois' || q.k === 'couverture' || q.k === 'tissu' || q.k === 'hache' ? 0.40 : 0.24; if (q.k === 'conserve' || q.k === 'eau') { const L = VIV[q.k]; let t = al() * L.reduce((s, o) => s + o[1], 0); for (const [m, p, w] of L) if ((t -= p) <= 0) { v = m ?? undefined; l = w; break; } }
    const lourd = q.k === 'bois' || q.k === 'ferraille' || q.k === 'essence' || q.k === 'valise' || v === 'bonbonne' || v === 'panier', ici = q.ou[(i + Math.floor(al() * 2)) % q.ou.length], libre = (c: Coin) => c.l >= l && !(lourd && c.haut > 0) && !pris.some(o => Math.abs(o.y - c.y) < 0.3 && Math.hypot(o.x - c.x, o.z - c.z) < (o.l + l) / 2 + 0.03); let L = C.filter(c => c.u === ici && libre(c)); if (!L.length) L = C.filter(c => q.ou.includes(c.u) && libre(c)); if (!L.length) L = C.filter(libre); if (!L.length) continue;
    const S = L.reduce((s, c) => s + 1 + c.haut * 3, 0); let t = al() * S, c = L[0]; for (const o of L) if ((t -= 1 + o.haut * 3) <= 0) { c = o; break; } pris.push({ x: c.x, y: c.y, z: c.z, l }); P.push({ k: q.k, v, x: c.x, y: c.y + 0.002, z: c.z, ry: c.ry, nom: v ? NOM_VIVRE[v] : noms[q.k].toLowerCase() }); } return P;
}
export const DEF_FOYER: MondeDef = { dehors: false, exposition: -0.10, densite: 0.004, voile: 0, ombre: { rayon: 9, profondeur: 24 }, dessus: { dir: [0.10, 0.97, 0.18], E: [3.1, 2.3, 1.5], plafond: 2.8, ronds: [], lampes: RONDS, niveaux: NIVEAUX } };
