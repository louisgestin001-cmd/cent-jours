// Un modèle de bâtiment : des niveaux, des pièces, des murs percés, des escaliers, des coups. La ville en tire des centaines
// d'exemplaires. Tout est centré en (0, 0), façade vers +z ; un exemplaire se pose par quart de tour.
import { Mat, type ProbeGridSpec, type Vec3 } from '../core/types.ts';
import { rng } from '../procedural/noise.ts';
import { hTas, reste, type Tas } from './batir.ts';
import { EP, TAILLE, emprise, type Boite, type Impact, type Meuble, type Mur, type Piece, type Plan, type Trou } from './plans.ts';

export type Usage = 'salon' | 'cuisine' | 'chambre' | 'bain' | 'bureau' | 'couloir' | 'magasin' | 'reserve' | 'atelier' | 'plateau' | 'classe' | 'autre';
export type Genre = 'pavillon' | 'ville' | 'immeuble' | 'tour' | 'commerce' | 'entrepot' | 'bureaux' | 'lieu' | 'maison';
export interface PieceM extends Piece { usage: Usage }
export interface Niveau { /** altitude du plancher fini */ y: number; /** du plancher au plafond */ h: number; pieces: PieceM[]; murs: Mur[]; meubles?: Meuble[] }
/** Volée droite du niveau n au suivant : pied en z0, haut en z1, entre x0 et x1. `ok` : elle tient encore. */
export interface Volee { n: number; x0: number; x1: number; z0: number; z1: number; ok: boolean }
export interface Balcon { axe: 'x' | 'z'; c: number; s: number; a: number; b: number; y: number }
export interface Modele {
  id: string; genre: Genre; boite: [number, number, number, number]; niv: Niveau[]; volees: Volee[]; toit: 'pente' | 'plat'; faite?: 'x' | 'z'; ext: Mat; extC: Vec3; impacts: Impact[]; tas: Tas[]; graine: number; dens: number; balcons: Balcon[];
  /** altitude du haut des murs */ HT: number; /** dalles entre niveaux */ ep: number; /** vitrines du rez-de-chaussée : milieu, largeur, sur la façade +z */ vitrines: [number, number][]; /** entrées au rez-de-chaussée, devant la porte, dehors */ seuils: [number, number][]; /** corps sans intérieur (clocher, château d'eau) : boîtes pleines */ pleins?: Boite[];
}
export interface R { x0: number; z0: number; x1: number; z1: number }
const { Parquet: PQ, Carrelage: CA, PapierPeint: PP, Peinture: PE, Moquette: MO, Crepi: CR, Faience: FA, SolBeton: SB, BetonBrut: BB, Dalles: DA, Brique: BQ } = Mat;
const ar = (x: number): number => Math.round(x * 20) / 20, aire = (r: R): number => (r.x1 - r.x0) * (r.z1 - r.z0);
export const DALLE = 0.2, MARCHES = 17;

// --------------------------------------------------------------------------------------------- pièces et cloisons
/** Coupe le plus grand rectangle en deux, encore et encore, jusqu'à n pièces. */
function decoupe(r: R, n: number, al: () => number, min = 2.6): R[] {
  const L = [r]; for (let k = 0; k < 40 && L.length < n; k++) {
    L.sort((a, b) => aire(b) - aire(a)); let fait = false;
    for (let i = 0; i < L.length && !fait; i++) { const q = L[i], w = q.x1 - q.x0, d = q.z1 - q.z0, t = 0.38 + 0.24 * al(); if (w >= d && w >= 2 * min) { const c = ar(Math.max(q.x0 + min, Math.min(q.x1 - min, q.x0 + w * t))); L.splice(i, 1, { ...q, x1: c }, { ...q, x0: c }); fait = true; } else if (d >= 2 * min) { const c = ar(Math.max(q.z0 + min, Math.min(q.z1 - min, q.z0 + d * t))); L.splice(i, 1, { ...q, z1: c }, { ...q, z0: c }); fait = true; } }
    if (!fait) break; }
  return L;
}
interface Seg { axe: 'x' | 'z'; c: number; a: number; b: number; i: number; j: number }
/** Bouts de mur communs à deux pièces. */
function communs(P: R[]): Seg[] {
  const S: Seg[] = [], eq = (a: number, b: number) => Math.abs(a - b) < 1e-3; for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) { if (i === j) continue; const p = P[i], q = P[j];
    if (eq(p.x1, q.x0)) { const a = Math.max(p.z0, q.z0), b = Math.min(p.z1, q.z1); if (b - a > 0.05) S.push({ axe: 'z', c: p.x1, a, b, i, j }); }
    if (eq(p.z1, q.z0)) { const a = Math.max(p.x0, q.x0), b = Math.min(p.x1, q.x1); if (b - a > 0.05) S.push({ axe: 'x', c: p.z1, a, b, i, j }); } }
  return S;
}
const union = (L: [number, number][]): [number, number][] => { const O: [number, number][] = []; for (const [a, b] of L.sort((p, q) => p[0] - q[0])) { const l = O[O.length - 1]; if (l && a <= l[1] + 1e-3) l[1] = Math.max(l[1], b); else O.push([a, b]); } return O; };
export interface Baies { /** largeur, bas, haut */ l: number; y0: number; y1: number; /** écart entre deux fenêtres */ pas: number; /** façades aveugles : g, d, r (arrière), v (avant) */ aveugle?: string }
export interface Percement { /** pièce racine, d'où l'on dessert les autres */ racine: number; interdits: R[]; /** ouvertures larges entre deux usages */ large?: (a: PieceM, b: PieceM) => number; /** passages imposés sur les murs du dehors */ dehors: { axe: 'x' | 'z'; c: number; t: Trou }[]; baies: Baies; al: () => number; boucle?: number }
/** Murs d'un niveau : le tour, les cloisons, une porte pour chaque pièce, des fenêtres. */
export function murer(P: PieceM[], b: R, o: Percement): Mur[] {
  const S = communs(P), M: Mur[] = [], al = o.al, V: Trou[][] = S.map(() => []), relie = new Set([o.racine]), libre = (s: Seg, l: number): [number, number][] => { let L: [number, number][] = [[s.a + 0.22, s.b - 0.22]]; for (const q of o.interdits) { const [c0, c1, a, b2] = s.axe === 'z' ? [q.x0, q.x1, q.z0, q.z1] : [q.z0, q.z1, q.x0, q.x1]; if (s.c < c0 - 0.35 || s.c > c1 + 0.35) continue; L = L.flatMap(([u, v]): [number, number][] => [[u, Math.min(v, a)], [Math.max(u, b2), v]]); } return L.filter(([u, v]) => v - u >= l); };
  const ouvrir = (k: number): boolean => { const s = S[k], A = P[s.i], B = P[s.j], gr = o.large?.(A, B) ?? 0; for (const l of gr ? [gr, 0.95] : [0.95, 0.85]) { const L = libre(s, l); if (!L.length) continue; const [u, v] = L[Math.floor(al() * L.length)], t = l > 1.2 ? 0.5 : al() < 0.5 ? 0.12 * al() : 1 - 0.12 * al(), m = u + l / 2 + (v - u - l) * t; V[k].push({ a: m - l / 2, b: m + l / 2, y0: 0, y1: l > 1.2 ? 2.3 : 2.1 }); return true; } return false; };
  const rang = (p: PieceM) => p.usage === 'couloir' ? 0 : p.usage === 'bain' ? 3 : 1; for (let n = 0; n < P.length * 3; n++) { const C = S.map((s, k) => ({ k, s })).filter(({ s }) => relie.has(s.i) !== relie.has(s.j) && libre(s, 0.85).length).map(q => { const de = relie.has(q.s.i) ? q.s.i : q.s.j; return { ...q, vers: de === q.s.i ? q.s.j : q.s.i, r: rang(P[de]) * 10 + rang(P[de === q.s.i ? q.s.j : q.s.i]) + al() }; }).sort((x, y) => x.r - y.r); const c = C[0]; if (!c) break; if (ouvrir(c.k)) relie.add(c.vers); else break; }
  S.forEach((s, k) => { if (V[k].length) return; const A = P[s.i], B = P[s.j]; if (A.usage === 'bain' || B.usage === 'bain') return; if (o.large?.(A, B) || al() < (o.boucle ?? 0.18)) ouvrir(k); });
  const G = new Map<string, { axe: 'x' | 'z'; c: number; I: [number, number][]; T: Trou[] }>(); S.forEach((s, k) => { const id = s.axe + s.c.toFixed(2); let g = G.get(id); if (!g) G.set(id, g = { axe: s.axe, c: s.c, I: [], T: [] }); g.I.push([s.a, s.b]); g.T.push(...V[k]); }); for (const g of G.values()) for (const [a, c] of union(g.I)) M.push({ axe: g.axe, c: g.c, a, b: c, trous: g.T.filter(t => t.a >= a - 1e-3 && t.b <= c + 1e-3) });
  // Le tour, percé pièce par pièce
  const av = o.baies.aveugle ?? ''; for (const [axe, c, a, d, cote] of [['x', b.z1, b.x0, b.x1, 'v'], ['x', b.z0, b.x0, b.x1, 'r'], ['z', b.x0, b.z0, b.z1, 'g'], ['z', b.x1, b.z0, b.z1, 'd']] as const) { const T = o.dehors.filter(q => q.axe === axe && Math.abs(q.c - c) < 1e-3).map(q => q.t); if (!av.includes(cote)) for (const p of P) { const bord = axe === 'x' ? Math.abs((c > (b.z0 + b.z1) / 2 ? p.z1 : p.z0) - c) < 1e-3 : Math.abs((c > (b.x0 + b.x1) / 2 ? p.x1 : p.x0) - c) < 1e-3; if (!bord) continue; const [u, v] = axe === 'x' ? [p.x0, p.x1] : [p.z0, p.z1], petit = p.usage === 'bain', { l: l0, y0, y1, pas } = petit ? { l: 0.62, y0: 1.40, y1: 2.05, pas: 4 } : p.usage === 'reserve' ? { l: 0.9, y0: 1.6, y1: 2.2, pas: 3 } : o.baies, l = Math.min(l0, v - u - 0.7), n = Math.max(1, Math.floor((v - u - 0.5) / (l + pas))); if (v - u < 1.25) continue; for (let i = 0; i < n; i++) { const m = u + (v - u) * (i + 0.5) / n, t = { a: m - l / 2, b: m + l / 2, y0, y1 }; if (T.some(q => q.a < t.b + 0.3 && q.b > t.a - 0.3) || o.interdits.some(q => { const [c0, c1, qa, qb] = axe === 'x' ? [q.z0, q.z1, q.x0, q.x1] : [q.x0, q.x1, q.z0, q.z1]; return c > c0 - 0.4 && c < c1 + 0.4 && qa < t.b && qb > t.a; })) continue; T.push(t); } } M.push({ axe, c, a, b: d, trous: T.sort((p, q) => p.a - q.a) }); }
  return M;
}

// --------------------------------------------------------------------------------------------- finitions
type Choix = [Mat, Vec3]; const SOLS: Record<Usage, Choix[]> = {
  salon: [[PQ, [0.40, 0.25, 0.14]], [PQ, [0.34, 0.21, 0.12]], [MO, [0.30, 0.27, 0.22]]], cuisine: [[CA, [0.62, 0.60, 0.52]], [CA, [0.56, 0.58, 0.54]]], chambre: [[PQ, [0.38, 0.24, 0.14]], [MO, [0.28, 0.32, 0.34]], [MO, [0.36, 0.27, 0.24]]], bain: [[CA, [0.60, 0.63, 0.61]]], bureau: [[PQ, [0.34, 0.20, 0.11]], [MO, [0.25, 0.27, 0.28]]], couloir: [[CA, [0.54, 0.50, 0.42]], [DA, [0.50, 0.49, 0.45]], [PQ, [0.36, 0.23, 0.14]]],
  magasin: [[CA, [0.60, 0.58, 0.52]], [DA, [0.56, 0.55, 0.50]], [PQ, [0.33, 0.21, 0.13]]], reserve: [[SB, [0.40, 0.40, 0.37]]], atelier: [[SB, [0.34, 0.34, 0.32]]], plateau: [[MO, [0.25, 0.28, 0.31]], [DA, [0.50, 0.50, 0.47]]], classe: [[PQ, [0.40, 0.25, 0.14]]], autre: [[PQ, [0.36, 0.23, 0.14]]],
}, MURS: Record<Usage, Choix[]> = {
  salon: [[PP, [0.52, 0.42, 0.29]], [PP, [0.38, 0.44, 0.36]], [PE, [0.56, 0.52, 0.42]]], cuisine: [[FA, [0.62, 0.54, 0.36]], [FA, [0.46, 0.56, 0.58]]], chambre: [[PP, [0.40, 0.48, 0.52]], [PP, [0.50, 0.40, 0.36]], [PP, [0.44, 0.46, 0.36]]], bain: [[FA, [0.42, 0.57, 0.55]], [FA, [0.58, 0.58, 0.52]]], bureau: [[PE, [0.40, 0.45, 0.42]], [PE, [0.50, 0.46, 0.36]]], couloir: [[PE, [0.56, 0.51, 0.41]], [PE, [0.46, 0.48, 0.44]]],
  magasin: [[PE, [0.56, 0.54, 0.46]], [PE, [0.48, 0.52, 0.48]]], reserve: [[BB, [0.42, 0.42, 0.38]]], atelier: [[BB, [0.42, 0.42, 0.38]]], plateau: [[PE, [0.54, 0.54, 0.49]]], classe: [[PE, [0.52, 0.49, 0.36]]], autre: [[PP, [0.44, 0.40, 0.30]]],
}, NOM: Record<Usage, string> = { salon: 'Séjour', cuisine: 'Cuisine', chambre: 'Chambre', bain: 'Salle de bain', bureau: 'Bureau', couloir: 'Couloir', magasin: 'Magasin', reserve: 'Réserve', atelier: 'Atelier', plateau: 'Bureaux', classe: 'Classe', autre: 'Pièce' };
export function piece(r: R, usage: Usage, id: string, al: () => number, nom = NOM[usage]): PieceM { const s = SOLS[usage], m = MURS[usage], [a, b] = s[Math.floor(al() * s.length)], [c, d] = m[Math.floor(al() * m.length)]; return { ...r, id, nom, usage, sol: a, solC: b, mur: c, murC: d, lampe: 0 }; }
/** Donne un usage aux pièces d'un logement : la plus grande au séjour, la plus petite à la salle de bain. */
function loger(L: R[], haut: boolean, al: () => number): Usage[] { const o = L.map((r, i) => [aire(r), i]).sort((a, b) => b[0] - a[0]).map(q => q[1]), U: Usage[] = L.map(() => 'chambre'); if (o.length > 2) U[o[o.length - 1]] = 'bain'; if (!haut) { U[o[0]] = 'salon'; if (o.length > 1) U[o[1]] = 'cuisine'; if (o.length > 3 && al() < 0.5) U[o[2]] = 'bureau'; } else if (o.length > 3 && al() < 0.35) U[o[1]] = 'bureau'; if (o.length === 1) U[0] = haut ? 'chambre' : 'salon'; return U; }

// --------------------------------------------------------------------------------------------- gabarits
interface Gabarit { id: string; genre: Genre; w: number; d: number; n: number; graine: number; ext: Mat; extC: Vec3; toit: 'pente' | 'plat'; /** place du couloir : -1 à gauche, 0 au milieu, 1 à droite */ cage?: number; /** pièces de chaque côté */ pieces?: [number, number]; boutique?: boolean; baies: Baies; h?: number; dens: number; /** 0 : vitres soufflées, 1 : éventré */ force: number; balcons?: boolean; faite?: 'x' | 'z' }
const COULOIR = 2.75, VOL = 1.1, LV = 4.9;
/** Un couloir qui traverse, l'escalier contre son mur, des pièces de part et d'autre : maisons, immeubles, tours, bureaux. */
function traversant(G: Gabarit): Modele {
  const al = rng(G.graine * 7919 + 13), X = G.w / 2, Z = G.d / 2, b: R = { x0: -X, z0: -Z, x1: X, z1: Z }, c0 = ar(G.cage === -1 ? -X : G.cage === 1 ? X - COULOIR : -COULOIR / 2 + (al() - 0.5) * Math.max(0, G.w - 9.4) * 0.35), c1 = ar(c0 + COULOIR), monte = G.n > 1, gauche = G.cage !== 1, e0 = gauche ? c0 + 0.12 : c1 - 0.12 - VOL, zp = Z - 1.55, V: Volee[] = [], N: Niveau[] = []; let y = 0; const seuils: [number, number][] = [], vitrines: [number, number][] = [], balcons: Balcon[] = [];
  for (let n = 0; n < G.n; n++) { const bout = !!G.boutique && n === 0, h = n === 0 ? bout ? 3.3 : G.h ?? 2.7 : 2.7, P: PieceM[] = [piece({ x0: c0, z0: -Z, x1: c1, z1: Z }, 'couloir', 'couloir', al, n ? 'Palier' : 'Entrée')], cotes: R[] = []; if (c0 > -X + 0.5) cotes.push({ x0: -X, z0: -Z, x1: c0, z1: Z }); if (c1 < X - 0.5) cotes.push({ x0: c1, z0: -Z, x1: X, z1: Z }); const dehors: Percement['dehors'] = [], esc: R = { x0: e0, z0: zp - LV, x1: e0 + VOL, z1: zp };
    if (n === 0) { const l = 1.05, m = gauche ? c1 - 0.25 - l / 2 : c0 + 0.25 + l / 2; dehors.push({ axe: 'x', c: Z, t: { a: m - l / 2, b: m + l / 2, y0: 0, y1: 2.15 } }); seuils.push([m, Z + 0.9]); if (al() < 0.6) { dehors.push({ axe: 'x', c: -Z, t: { a: m - 0.5, b: m + 0.5, y0: 0, y1: 2.1 } }); seuils.push([m, -Z - 0.9]); } }
    cotes.forEach((q, k) => { if (bout) { const zc = ar(-Z + G.d * (0.30 + 0.08 * al())); P.push(piece({ ...q, z0: zc }, 'magasin', `mag${k}`, al)); const R0 = { ...q, z1: zc }; decoupe(R0, q.x1 - q.x0 > 6.5 ? 2 : 1, al).forEach((r, i) => P.push(piece(r, i ? 'bureau' : 'reserve', `res${k}${i}`, al))); const l = q.x1 - q.x0, lp = 1.1, pg = al() < 0.5, mp = pg ? q.x0 + 0.45 + lp / 2 : q.x1 - 0.45 - lp / 2; dehors.push({ axe: 'x', c: Z, t: { a: mp - lp / 2, b: mp + lp / 2, y0: 0, y1: 2.4 } }); seuils.push([mp, Z + 0.9]); const v0 = pg ? mp + lp / 2 + 0.3 : q.x0 + 0.4, v1 = pg ? q.x1 - 0.4 : mp - lp / 2 - 0.3; if (v1 - v0 > 0.9) dehors.push({ axe: 'x', c: Z, t: { a: v0, b: v1, y0: 0.5, y1: 2.55 } }); vitrines.push([(q.x0 + q.x1) / 2, l - 0.7]); return; }
      const nb = G.pieces?.[k] ?? 2, L = G.genre === 'bureaux' ? decoupe(q, Math.min(nb, 2), al, 3.4) : decoupe(q, n ? Math.max(1, nb + (al() < 0.3 ? 1 : 0)) : nb, al), U: Usage[] = G.genre === 'bureaux' ? L.map(r => aire(r) > 26 ? 'plateau' : al() < 0.2 ? 'bain' : 'bureau') : loger(L, G.genre === 'pavillon' || G.genre === 'ville' ? n > 0 : false, al); L.forEach((r, i) => P.push(piece(r, U[i], `p${k}${i}`, al))); });
    const vide = monte ? [esc] : []; const M = murer(P, b, { racine: 0, interdits: vide.map(q => ({ ...q, x0: q.x0 - 0.02, x1: q.x1 + 0.02, z1: q.z1 - 0.7 })), dehors, baies: bout ? { ...G.baies, y0: 1.5, y1: 2.4, aveugle: `v${G.baies.aveugle ?? ''}` } : G.baies, al, large: (p, q) => p.usage === 'salon' && q.usage === 'cuisine' || p.usage === 'cuisine' && q.usage === 'salon' ? 1.6 : p.usage === 'plateau' && q.usage !== 'bain' ? 1.4 : 0 });
    if (G.balcons && n > 0) for (const w of M) if (w.axe === 'x' && Math.abs(w.c - Z) < 1e-3) for (const t of w.trous) if (al() < 0.62) { t.y0 = 0; t.y1 = 2.15; balcons.push({ axe: 'x', c: Z, s: 1, a: t.a - 0.45, b: t.b + 0.45, y }); }
    N.push({ y, h, pieces: P, murs: M }); if (n < G.n - 1) V.push({ n, x0: e0, x1: e0 + VOL, z0: zp, z1: zp - LV, ok: true }); y += h + DALLE; }
  return finir({ id: G.id, genre: G.genre, boite: [-X, -Z, X, Z], niv: N, volees: V, toit: G.toit, faite: G.faite, ext: G.ext, extC: G.extC, impacts: [], tas: [], graine: G.graine, dens: G.dens, balcons, HT: y, ep: DALLE, vitrines, seuils }, G.force, al);
}
/** Une grande salle devant, des pièces derrière : magasins de plain-pied, entrepôts. */
function plainPied(G: Gabarit): Modele {
  const al = rng(G.graine * 7919 + 29), X = G.w / 2, Z = G.d / 2, b: R = { x0: -X, z0: -Z, x1: X, z1: Z }, h = G.h ?? 3.4, dehors: Percement['dehors'] = [], seuils: [number, number][] = [], vitrines: [number, number][] = [], P: PieceM[] = [], ent = G.genre === 'entrepot';
  if (ent) { const zc = ar(-Z + 3.6), xc = ar(X - 6 - al() * 2); P.push(piece({ x0: -X, z0: zc, x1: X, z1: Z }, 'atelier', 'halle', al, 'Halle'), piece({ x0: -X, z0: -Z, x1: xc, z1: zc }, 'reserve', 'res', al), piece({ x0: xc, z0: -Z, x1: X, z1: zc }, 'bureau', 'bur', al)); const l = 4.2, m = -X + 2.0 + l / 2 + al() * (G.w - l - 6); dehors.push({ axe: 'x', c: Z, t: { a: m - l / 2, b: m + l / 2, y0: 0, y1: 3.8 } }); const p = m + l / 2 + 1.6; dehors.push({ axe: 'x', c: Z, t: { a: p - 0.5, b: p + 0.5, y0: 0, y1: 2.1 } }); seuils.push([m, Z + 1.2], [p, Z + 0.9]); }
  else { const zc = ar(-Z + G.d * (0.28 + 0.08 * al())), F = { x0: -X, z0: zc, x1: X, z1: Z }, D = decoupe({ x0: -X, z0: -Z, x1: X, z1: zc }, G.w > 13 ? 3 : 2, al); P.push(piece(F, 'magasin', 'mag0', al)); D.forEach((r, i) => P.push(piece(r, (['reserve', 'bureau', 'bain'] as Usage[])[i], `res${i}`, al))); const l = 1.7, m = (al() - 0.5) * (G.w - 7); dehors.push({ axe: 'x', c: Z, t: { a: m - l / 2, b: m + l / 2, y0: 0, y1: 2.5 } }); seuils.push([m, Z + 1]); for (const [u, v] of [[-X + 0.5, m - l / 2 - 0.35], [m + l / 2 + 0.35, X - 0.5]]) { const n = Math.max(1, Math.round((v - u) / 3.2)); for (let i = 0; i < n && v - u > 1; i++) dehors.push({ axe: 'x', c: Z, t: { a: u + (v - u) * i / n + 0.08, b: u + (v - u) * (i + 1) / n - 0.08, y0: 0.45, y1: 2.6 } }); } vitrines.push([m, Math.min(6.4, G.w - 2)]); }
  { const r = P[1], m = (r.x0 + r.x1) / 2; dehors.push({ axe: 'x', c: -Z, t: { a: m - 0.55, b: m + 0.55, y0: 0, y1: 2.1 } }); seuils.push([m, -Z - 0.9]); }
  const M = murer(P, b, { racine: 0, interdits: [], dehors, baies: { ...G.baies, aveugle: `v${G.baies.aveugle ?? ''}` }, al, boucle: 0.5 });
  return finir({ id: G.id, genre: G.genre, boite: [-X, -Z, X, Z], niv: [{ y: 0, h, pieces: P, murs: M }], volees: [], toit: G.toit, faite: G.faite, ext: G.ext, extC: G.extC, impacts: [], tas: [], graine: G.graine, dens: G.dens, balcons: [], HT: h + DALLE, ep: DALLE, vitrines, seuils }, G.force, al);
}
/** Les coups portés par l'explosion, de sorte qu'on puisse encore monter ; puis les gravats au pied des brèches. */
function finir(m: Modele, force: number, al: () => number): Modele {
  const [x0, z0, x1, z1] = m.boite, w = x1 - x0, d = z1 - z0, H = m.HT, n = Math.round(force * (1.4 + w / 9)); let mieux: Impact[] = [], note = -1;
  for (let k = 0; k < 24 && note < 1; k++) { const I: Impact[] = []; for (let i = 0; i < n; i++) { const bord = al(), sx = al() < 0.5 ? -1 : 1, sz = al() < 0.5 ? -1 : 1, x = bord < 0.6 ? sx * w / 2 : (al() - 0.5) * w, z = bord < 0.6 ? sz * d / 2 : sz * d / 2, r = (2.2 + al() * 0.34 * Math.min(w, d)) * (0.7 + 0.5 * force), bas = i === 0 && force > 0.6 ? 0.4 + al() * 1.2 : H * (0.30 + 0.55 * al()); I.push([(x0 + x1) / 2 + x * (0.96 + 0.1 * al()), (z0 + z1) / 2 + z * (0.96 + 0.1 * al()), r, bas]); }
    const tient = m.volees.map(v => [0.1, 0.5, 0.95].every(t => reste(I, H, m.graine, (v.x0 + v.x1) / 2, v.z0 + (v.z1 - v.z0) * t) > m.niv[v.n + 1].y - 0.05)), ok = m.volees.length ? tient.filter((q, i) => q && tient.slice(0, i).every(Boolean)).length / m.volees.length : 1, seuil = m.seuils[0], porte = !seuil || reste(I, H, m.graine, seuil[0], seuil[1] - 0.9) > 2.2 ? 0 : 0.4, s = Math.min(1, ok + (1 - 0.75) * (ok > 0.5 ? 1 : 0)) - porte; if (s > note) { note = s; mieux = I; m.volees.forEach((v, i) => { v.ok = tient[i]; }); } }
  m.impacts = mieux; for (const [x, z, r, k] of m.impacts) { const b = Math.max(0.35, Math.min(1.9, 0.16 * r * (0.8 + H / 14))) * (k < 2.4 ? 1 : 0.62), dedans = (t: number): [number, number] => [x + (0 - x) * t, z + (0 - z) * t]; const met = (p: [number, number], R0: number, h: number) => { if (m.volees.some(v => v.n === 0 && Math.hypot(p[0] - (v.x0 + v.x1) / 2, p[1] - v.z0) < R0 + 0.9) || m.seuils.some(s => Math.hypot(p[0] - s[0], p[1] - s[1]) < R0 * 0.8 + 0.4)) { if (R0 > 1.3) met(p, R0 * 0.7, h * 0.6); return; } m.tas.push([p[0], p[1], R0, h]); }; if (k < H * 0.55) met(dedans(0.12), Math.min(4.6, r * 0.62), b); met([x + Math.sign(x) * (0.4 + 0.5 * al()), z + Math.sign(z) * (0.4 + 0.5 * al())], Math.min(5, r * 0.55), b * 0.9); }
  return m;
}

// --------------------------------------------------------------------------------------------- le catalogue
const CREPIS: Vec3[] = [[0.58, 0.50, 0.38], [0.56, 0.55, 0.50], [0.52, 0.47, 0.40], [0.60, 0.52, 0.41], [0.50, 0.50, 0.47], [0.55, 0.44, 0.36]], GRANDE: Baies = { l: 1.15, y0: 0.35, y1: 2.25, pas: 1.15 }, CARREE: Baies = { l: 1.35, y0: 0.92, y1: 2.2, pas: 1.4 }, BANDE: Baies = { l: 2.3, y0: 0.95, y1: 2.35, pas: 0.45 }, HAUTE: Baies = { l: 1.8, y0: 2.3, y1: 3.3, pas: 1.6 };
export function catalogue(): Modele[] {
  const L: Modele[] = [], g = (G: Omit<Gabarit, 'ext' | 'extC' | 'graine'> & Partial<Gabarit>, f: (G: Gabarit) => Modele = traversant) => { const i = L.length; L.push(f({ ext: CR, extC: CREPIS[i % CREPIS.length], graine: 301 + i * 17, ...G } as Gabarit)); };
  // Pavillons : jardin autour, fenêtres des quatre côtés
  g({ id: 'pav1', genre: 'pavillon', w: 11.6, d: 9.2, n: 1, toit: 'pente', pieces: [2, 3], baies: CARREE, dens: 6, force: 0.7 });
  g({ id: 'pav2', genre: 'pavillon', w: 11, d: 9.4, n: 2, toit: 'pente', pieces: [2, 2], baies: CARREE, dens: 5.4, force: 0.4 });
  g({ id: 'pav3', genre: 'pavillon', w: 12.8, d: 9.6, n: 2, toit: 'pente', pieces: [2, 3], baies: GRANDE, dens: 5.2, force: 0.75 });
  g({ id: 'pav4', genre: 'pavillon', w: 9.4, d: 9.8, n: 2, toit: 'pente', cage: -1, pieces: [3, 3], baies: CARREE, dens: 5.4, force: 0.2, faite: 'z' });
  g({ id: 'pav5', genre: 'pavillon', w: 13.6, d: 9.2, n: 1, toit: 'plat', pieces: [3, 3], baies: BANDE, dens: 6, force: 0.5, h: 2.8 });
  g({ id: 'pav6', genre: 'pavillon', w: 10.6, d: 10.4, n: 3, toit: 'pente', pieces: [2, 2], baies: GRANDE, dens: 4.8, force: 1.0 });
  // Maisons de ville : mitoyennes, étroites
  g({ id: 'vil1', genre: 'ville', w: 6.8, d: 10.2, n: 3, toit: 'pente', cage: -1, pieces: [2, 2], baies: { ...GRANDE, aveugle: 'gd' }, dens: 5.2, force: 0.35 });
  g({ id: 'vil2', genre: 'ville', w: 7.4, d: 10.6, n: 3, toit: 'pente', cage: 1, pieces: [2, 2], boutique: true, baies: { ...GRANDE, aveugle: 'gd' }, dens: 5.2, force: 0.6 });
  g({ id: 'vil3', genre: 'ville', w: 8.4, d: 9.8, n: 2, toit: 'pente', cage: -1, pieces: [3, 2], boutique: true, baies: { ...CARREE, aveugle: 'gd' }, dens: 5.4, force: 0.2 });
  g({ id: 'vil4', genre: 'ville', w: 6.4, d: 9.6, n: 2, toit: 'pente', cage: 1, pieces: [2, 2], baies: { ...CARREE, aveugle: 'gd' }, dens: 5.6, force: 0.9 });
  g({ id: 'vil5', genre: 'ville', w: 7.8, d: 11.2, n: 4, toit: 'plat', cage: -1, pieces: [3, 2], boutique: true, baies: { ...GRANDE, aveugle: 'gd' }, dens: 4.8, force: 0.5, balcons: true });
  g({ id: 'vil6', genre: 'ville', w: 7.0, d: 10.0, n: 3, toit: 'plat', cage: 1, pieces: [2, 2], ext: BQ, extC: [0.42, 0.26, 0.18], baies: { ...CARREE, aveugle: 'gd' }, dens: 5.2, force: 1.0 });
  // Immeubles : deux logements par palier, souvent des boutiques en bas
  g({ id: 'imm1', genre: 'immeuble', w: 16.4, d: 11.4, n: 5, toit: 'plat', pieces: [4, 4], boutique: true, baies: { ...GRANDE, aveugle: 'gd' }, dens: 4.2, force: 0.6, balcons: true });
  g({ id: 'imm2', genre: 'immeuble', w: 14.6, d: 11.2, n: 4, toit: 'plat', pieces: [3, 4], baies: CARREE, dens: 4.4, force: 0.35 });
  g({ id: 'imm3', genre: 'immeuble', w: 18.2, d: 11.8, n: 4, toit: 'plat', pieces: [4, 5], boutique: true, ext: BQ, extC: [0.42, 0.27, 0.19], baies: { ...GRANDE, aveugle: 'gd' }, dens: 4.2, force: 0.95 });
  g({ id: 'imm4', genre: 'immeuble', w: 15.2, d: 11.6, n: 6, toit: 'plat', pieces: [4, 3], boutique: true, baies: { ...GRANDE, aveugle: 'gd' }, dens: 4.0, force: 0.45, balcons: true });
  g({ id: 'imm5', genre: 'immeuble', w: 19.4, d: 11.4, n: 3, toit: 'plat', pieces: [5, 4], baies: CARREE, dens: 4.4, force: 0.7, balcons: true });
  g({ id: 'imm6', genre: 'immeuble', w: 13.2, d: 12.0, n: 5, toit: 'plat', pieces: [3, 3], baies: { ...CARREE, aveugle: 'gd' }, dens: 4.2, force: 1.05 });
  g({ id: 'tour1', genre: 'tour', w: 19.6, d: 14.6, n: 9, toit: 'plat', pieces: [5, 5], ext: BB, extC: [0.44, 0.43, 0.40], baies: CARREE, dens: 3.4, force: 0.5, balcons: true });
  g({ id: 'tour2', genre: 'tour', w: 16.8, d: 14.0, n: 7, toit: 'plat', pieces: [4, 4], ext: BB, extC: [0.42, 0.42, 0.40], baies: BANDE, dens: 3.6, force: 0.8 });
  g({ id: 'bur1', genre: 'bureaux', w: 18.6, d: 12.4, n: 4, toit: 'plat', pieces: [2, 2], ext: BB, extC: [0.46, 0.45, 0.42], baies: BANDE, dens: 4.0, force: 0.55, h: 3.0 });
  g({ id: 'bur2', genre: 'bureaux', w: 15.6, d: 12.0, n: 3, toit: 'plat', pieces: [2, 1], baies: BANDE, dens: 4.2, force: 0.85, h: 3.0 });
  g({ id: 'com1', genre: 'commerce', w: 13.4, d: 11.4, n: 1, toit: 'plat', baies: CARREE, dens: 5, force: 0.6 }, plainPied);
  g({ id: 'com2', genre: 'commerce', w: 17.6, d: 13.2, n: 1, toit: 'plat', baies: CARREE, dens: 4.8, force: 0.9 }, plainPied);
  g({ id: 'com3', genre: 'commerce', w: 10.4, d: 10.2, n: 1, toit: 'plat', ext: BQ, extC: [0.40, 0.26, 0.19], baies: CARREE, dens: 5.2, force: 0.3 }, plainPied);
  g({ id: 'ent1', genre: 'entrepot', w: 21, d: 15.4, n: 1, toit: 'pente', ext: BQ, extC: [0.38, 0.25, 0.18], baies: HAUTE, dens: 3.8, force: 0.8, h: 5.0 }, plainPied);
  g({ id: 'ent2', genre: 'entrepot', w: 25, d: 17.0, n: 1, toit: 'plat', ext: BB, extC: [0.44, 0.44, 0.41], baies: HAUTE, dens: 3.6, force: 0.5, h: 5.4 }, plainPied);
  return L;
}

// --------------------------------------------------------------------------------------------- les lieux de l'histoire, bâtis à la main
const usageDe: Record<string, Usage> = { chambre: 'chambre', bain: 'bain', bureau: 'bureau', salon: 'salon', sejour: 'salon', cuisine: 'cuisine', cuisine2: 'cuisine', couloir: 'couloir', hall: 'couloir', magasin: 'magasin', officine: 'magasin', reserve: 'reserve', atelier: 'atelier', classeA: 'classe', classeB: 'classe', app2: 'salon' };
/** Centre d'un ancien plan : ce qui le fait passer de la carte dessinée à la main au repère du modèle. */
export const centre = (p: Plan): [number, number] => [(p.boite[0] + p.boite[2]) / 2, (p.boite[1] + p.boite[3]) / 2];
export function dePlan(p: Plan, tas: Tas[]): Modele {
  const [a, c] = centre(p), dx = (x: number) => x - a, dz = (z: number) => z - c, N: Niveau[] = [{ y: 0, h: p.h, pieces: p.pieces.map(q => ({ ...q, x0: dx(q.x0), x1: dx(q.x1), z0: dz(q.z0), z1: dz(q.z1), lampe: 0, usage: usageDe[q.id] ?? 'autre' })), murs: p.murs.map(w => { const u = w.axe === 'x' ? dx : dz, v = w.axe === 'x' ? dz : dx; return { ...w, c: v(w.c), a: u(w.a), b: u(w.b), trous: w.trous.map(t => ({ ...t, a: u(t.a), b: u(t.b) })) }; }), meubles: p.meubles.map(q => ({ ...q, x: dx(q.x), z: dz(q.z) })) }], [x0, z0, x1, z1] = p.boite, b: R = { x0: dx(x0), z0: dz(z0), x1: dx(x1), z1: dz(z1) }, al = rng(p.graine + 5), V: Volee[] = [];
  for (let e = 0; e < (p.etages ?? 0); e++) { const y = p.h + DALLE + e * 2.9, P = [piece(b, 'autre', `etage${e}`, al, 'Étage')]; N.push({ y, h: 2.7, pieces: P, murs: murer(P, b, { racine: 0, interdits: [], dehors: [], baies: { l: 1.15, y0: 0.85, y1: 2.15, pas: 1.35 }, al }), meubles: e ? undefined : (p.haut ?? []).map(q => ({ ...q, x: dx(q.x), z: dz(q.z) })) }); }
  const E = p.escalier; if (E) for (let e = 0; e < (p.etages ?? 0); e++) V.push({ n: e, x0: dx(E.x0), x1: dx(E.x1), z0: dz(E.z0), z1: dz(E.z1), ok: true }); const HT = N[N.length - 1].y + N[N.length - 1].h + DALLE;
  const m: Modele = { id: p.id, genre: 'lieu', boite: [b.x0, b.z0, b.x1, b.z1], niv: N, volees: V, toit: p.toit === 'pente' ? 'pente' : 'plat', faite: p.faite, ext: p.ext, extC: p.extC, impacts: p.impacts.map(([x, z, r, k]) => [dx(x), dz(z), r, k]), tas: tas.map(([x, z, r, h]) => [dx(x), dz(z), r, h]), graine: p.graine, dens: p.dens * 0.8, balcons: [], HT, ep: DALLE, vitrines: [], seuils: [] };
  for (const v of m.volees) v.ok = [0.1, 0.5, 0.95].every(t => reste(m.impacts, HT, m.graine, (v.x0 + v.x1) / 2, v.z0 + (v.z1 - v.z0) * t) > N[v.n + 1].y - 0.1); for (const w of N[0].murs) for (const t of w.trous) if (t.y0 === 0) { const u = (t.a + t.b) / 2; for (const [cc, s] of w.axe === 'x' ? [[b.z0, -1], [b.z1, 1]] : [[b.x0, -1], [b.x1, 1]]) if (Math.abs(w.c - cc) < 0.05) m.seuils.push(w.axe === 'x' ? [u, cc + s] : [cc + s, u]); } return m;
}

// --------------------------------------------------------------------------------------------- marcher, se cogner, éclairer
const sens = (v: Volee): number => Math.sign(v.z1 - v.z0);
/** Le plancher du niveau n est-il troué ici par l'escalier qui y arrive ? */
export const tremie = (m: Modele, n: number, x: number, z: number, e = 0): boolean => m.volees.some(v => v.n === n - 1 && x > v.x0 - 0.02 - e && x < v.x1 + 0.02 + e && (z - v.z0) * sens(v) > 1.0 - e && (v.z1 - z) * sens(v) > -e);
/** Altitude sous les pieds, dans le repère du modèle ; null hors de l'emprise. `y` : altitude du marcheur. */
export function solDe(m: Modele, x: number, z: number, y: number, apres = true): number | null {
  const [a, b, c, d] = m.boite; if (x < a - 0.1 || x > c + 0.1 || z < b - 0.1 || z > d + 0.1) return null;
  for (const v of m.volees) if (v.ok && x > v.x0 - 0.12 && x < v.x1 + 0.12 && (z - v.z0) * sens(v) > 0 && (v.z1 - z) * sens(v) > 0) { const y0 = m.niv[v.n].y, e = y0 + (z - v.z0) / (v.z1 - v.z0) * (m.niv[v.n + 1].y - y0); if (y > e - 0.7 && y < e + 0.9) return e; }
  for (let n = m.niv.length - 1; n > 0; n--) { const Y = m.niv[n].y; if (y < Y - 0.7) continue; if (tremie(m, n, x, z)) continue; if (apres && reste(m.impacts, m.HT, m.graine, x, z) < Y - 0.1) continue; return Y; }
  return apres ? hTas(m.tas, x, z) : 0;
}
/** Tout ce qui arrête un corps : murs encore debout, garde-corps d'escalier. Les meubles viennent avec l'exemplaire. */
export function solidesDe(m: Modele, apres: boolean): Boite[] {
  const L: Boite[] = [...(m.pleins ?? [])], I = apres ? m.impacts : [];
  for (const N of m.niv) for (const w of N.murs) { const add = (a: number, b: number) => { if (b - a < 0.02) return; const n = I.length ? Math.max(1, Math.round((b - a) / 0.35)) : 1; let q: Boite | null = null; for (let i = 0; i < n; i++) { const u0 = a + (b - a) * i / n, u1 = a + (b - a) * (i + 1) / n, um = (u0 + u1) / 2, top = Math.min(N.y + N.h + m.ep, I.length ? reste(I, m.HT, m.graine, w.axe === 'x' ? um : w.c, w.axe === 'x' ? w.c : um) : 1e9); if (top < N.y + 0.3) { q = null; continue; } if (q && Math.abs(q.h - top) < 0.12) { if (w.axe === 'x') q.x1 = u1; else q.z1 = u1; continue; } q = w.axe === 'x' ? { x0: u0, x1: u1, z0: w.c - EP / 2, z1: w.c + EP / 2, h: top, y0: N.y } : { z0: u0, z1: u1, x0: w.c - EP / 2, x1: w.c + EP / 2, h: top, y0: N.y }; L.push(q); } }; let q = w.a - EP / 2; for (const t of w.trous.filter(o => o.y0 === 0).sort((i, j) => i.a - j.a)) { add(q, t.a); q = Math.max(q, t.b); } add(q, w.b + EP / 2); }
  for (const v of m.volees) { const y0 = m.niv[v.n].y, y1 = m.niv[v.n + 1].y, s = sens(v), a = v.z0 + 1.2 * s, z0 = Math.min(a, v.z1), z1 = Math.max(a, v.z1); if (!v.ok) { L.push({ x0: v.x0, x1: v.x1, z0: Math.min(v.z0, v.z1), z1: Math.max(v.z0, v.z1), y0, h: y1 }); continue; } L.push({ x0: v.x0 - 0.08, x1: v.x0, z0, z1, y0: y0 - 0.1, h: y1 + 1 }, { x0: v.x1, x1: v.x1 + 0.08, z0, z1, y0: y0 - 0.1, h: y1 + 1 }); if (!m.volees.some(q => q.n === v.n + 1 && q.ok)) { const zz = v.z0 + 1.0 * s; L.push({ x0: v.x0, x1: v.x1, z0: zz - 0.05, z1: zz + 0.05, y0: y1 - 0.4, h: y1 + 1 }); } }
  for (const b of m.balcons) { const y = b.y, z0 = b.s > 0 ? b.c : b.c - 1.05, z1 = b.s > 0 ? b.c + 1.05 : b.c; L.push({ x0: b.a, x1: b.b, z0: b.s > 0 ? z1 - 0.06 : z0, z1: b.s > 0 ? z1 : z0 + 0.06, y0: y - 0.2, h: y + 1 }, { x0: b.a - 0.03, x1: b.a + 0.03, z0, z1, y0: y - 0.2, h: y + 1 }, { x0: b.b - 0.03, x1: b.b + 0.03, z0, z1, y0: y - 0.2, h: y + 1 }); }
  return L;
}
/** Balcon sous les pieds. */
export const balconDe = (m: Modele, x: number, z: number, y: number): number | null => { for (const b of m.balcons) if (y > b.y - 0.7 && x > b.a && x < b.b && (z - b.c) * b.s > 0 && (z - b.c) * b.s < 1.05 && reste(m.impacts, m.HT, m.graine, x, b.c) > b.y + 0.4) return b.y - 0.02; return null; };
/** Sondes : deux par étage en hauteur, une tous les 1,3 m environ. */
export function sondes(m: Modele, pas = 1.35): ProbeGridSpec { const [x0, z0, x1, z1] = m.boite, i = 0.42, X = Math.max(2, Math.round((x1 - x0 - 2 * i) / pas) + 1), Z = Math.max(2, Math.round((z1 - z0 - 2 * i) / pas) + 1), n = m.niv.length, p = n > 1 ? m.niv[1].y : m.niv[0].h, ny = Math.max(2, n * 2), cy = p / 2; return { origin: [x0 + i, 0.45, z0 + i], cell: [(x1 - x0 - 2 * i) / (X - 1), n > 1 ? cy : Math.max(1, m.niv[0].h - 1.1), (z1 - z0 - 2 * i) / (Z - 1)], dims: [X, ny, Z], box: [[x0 - 0.02, -0.08, z0 - 0.02], [x1 + 0.02, m.HT, z1 + 0.02]] }; }
export const nivA = (m: Modele, y: number): number => { let n = 0; for (let i = 1; i < m.niv.length; i++) if (y > m.niv[i].y - 0.6) n = i; return n; };
export const pieceDe = (m: Modele, x: number, y: number, z: number): PieceM | null => m.niv[nivA(m, y)].pieces.find(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) ?? null;
export { TAILLE, emprise };
