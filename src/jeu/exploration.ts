// Ce que la ville a gardé : quoi, dans quel meuble, sur quelle table. Rien n'est stocké : la même graine redonne
// toujours les mêmes choses, et l'état de la partie ne retient que ce qu'on a pris.
import type { ObjetK } from '../briques/objets.ts';
import { estEau, NOM_VIVRE, type VivreK } from '../briques/vivres.ts';
import { hTas } from '../monde/batir.ts';
import { enVille, type Contenu } from '../monde/contenu.ts';
import { porte, type Enseigne } from '../monde/meubler.ts';
import { pieceDe, type Genre, type Usage } from '../monde/modele.ts';
import { decalage } from '../monde/ornements.ts';
import { TAILLE } from '../monde/plans.ts';
import type { Cite } from '../monde/Cite.ts';
import type { Mob } from '../monde/tracer.ts';
import { rng } from '../procedural/noise.ts';
import { MATIERE } from './atelier.ts';
import { LIBELLE } from './etat.ts';
import type { Doc } from './histoire.ts';
type T = [ObjetK, number][];
/** Par pièce : ce qu'on y trouve en fouillant. */
const PIECES: Record<Usage, T> = {
  cuisine: [['conserve', 9], ['eau', 6], ['graines', 0.4], ['trousse', 0.4]], salon: [['conserve', 3], ['eau', 2.4], ['pile', 1.4], ['jeu', 0.8], ['livre', 0.8], ['radio', 0.4], ['couverture', 1]], chambre: [['conserve', 2.4], ['eau', 2], ['tissu', 2], ['couverture', 1.6], ['pile', 0.8], ['trousse', 0.7], ['lampe', 0.5], ['valise', 0.3]],
  bain: [['eau', 5], ['trousse', 2.6], ['iode', 1.2], ['tissu', 1.6]], bureau: [['conserve', 2.6], ['eau', 3], ['pile', 2.4], ['livre', 0.8], ['carte', 0.5], ['radio', 0.5], ['lampe', 0.6]], couloir: [['couverture', 1], ['conserve', 1.6], ['eau', 1.6], ['pile', 0.8], ['tissu', 1]],
  magasin: [['conserve', 5], ['eau', 5], ['pile', 1.4], ['tissu', 1]], reserve: [['conserve', 8], ['eau', 7], ['pile', 0.8], ['tissu', 0.8], ['filtre', 0.4]], atelier: [['ferraille', 4], ['outils', 1.4], ['pile', 2.4], ['essence', 1], ['filtre', 1.4], ['hache', 0.7], ['masque', 0.4], ['conserve', 2.4], ['eau', 2.4]],
  plateau: [['conserve', 5], ['eau', 5], ['bois', 2], ['ferraille', 2], ['filtre', 1], ['couverture', 1]], classe: [['conserve', 3], ['eau', 3], ['livre', 1], ['jeu', 1]], autre: [['conserve', 3], ['eau', 3], ['pile', 1], ['tissu', 1]],
};
const BOUTIQUES: Record<Enseigne, T> = {
  epicerie: [['conserve', 11], ['eau', 9], ['pile', 0.6]], boulangerie: [['conserve', 9], ['eau', 4]], cafe: [['eau', 9], ['conserve', 5], ['jeu', 0.8]], librairie: [['livre', 2], ['jeu', 2], ['carte', 2.4], ['conserve', 3], ['eau', 3]], quincaillerie: [['outils', 3], ['hache', 1.6], ['pile', 4], ['lampe', 2], ['ferraille', 4], ['filtre', 1.6], ['conserve', 2], ['eau', 2]],
  coiffeur: [['eau', 6], ['tissu', 4], ['trousse', 1.4], ['conserve', 2]], vetements: [['tissu', 8], ['couverture', 4], ['valise', 1.4], ['conserve', 1.6], ['eau', 1.6]], banque: [['pile', 2.4], ['eau', 4], ['conserve', 3], ['valise', 1], ['radio', 0.8]], laverie: [['tissu', 5], ['couverture', 4], ['eau', 7], ['conserve', 1.6]], restaurant: [['conserve', 12], ['eau', 8]],
  fleurs: [['graines', 4], ['eau', 7], ['conserve', 2]], tabac: [['pile', 5], ['jeu', 2.4], ['carte', 2], ['eau', 4], ['conserve', 4], ['radio', 0.6]], electro: [['pile', 8], ['radio', 2.4], ['lampe', 3.4], ['ferraille', 3], ['eau', 2], ['conserve', 2]], boucherie: [['conserve', 10], ['eau', 5]],
};
const RUE: Record<string, { nom: string; p: number; t: T; b?: 'ferraille' }> = {
  voiture: { nom: 'la voiture', p: 0.55, t: [['eau', 4], ['conserve', 3], ['pile', 1.6], ['couverture', 1], ['outils', 1], ['carte', 0.8], ['essence', 1]], b: 'ferraille' }, caisse: { nom: 'la caisse militaire', p: 0.96, t: [['conserve', 6], ['eau', 3], ['filtre', 3.4], ['iode', 2.6], ['trousse', 2], ['masque', 0.8]] }, cartons: { nom: 'les cartons', p: 0.85, t: [['conserve', 5], ['eau', 5], ['tissu', 1.4], ['pile', 1]] }, poubelle: { nom: 'la poubelle', p: 0.40, t: [['conserve', 3], ['tissu', 3], ['ferraille', 2], ['eau', 1.6]] },
};
const un = (t: T, r: () => number): ObjetK => { let q = r() * t.reduce((a, b) => a + b[1], 0); for (const [k, w] of t) if ((q -= w) <= 0) return k; return t[0][0]; };
export interface Fouille { id: string; nom: string; x: number; y: number; z: number; /** ce qui tombe si l'on cherche */ L: ObjetK[]; mt?: 'bois' | 'ferraille' | 'tissu' }
export interface Vue { id: string; k: ObjetK; v?: VivreK; nom: string; x: number; y: number; z: number; ry: number }
export interface Butin { F: Fouille[]; V: Vue[]; /** à manger, à boire */ n: number; q: number }
/** Combien de choses en vue par niveau, et la part qui se mange ou se boit. */
const VUES: Record<Genre, [number, number]> = { pavillon: [6, 0.82], ville: [4.4, 0.82], immeuble: [4, 0.84], tour: [3.4, 0.84], commerce: [13, 0.88], entrepot: [15, 0.76], bureaux: [4.2, 0.82], lieu: [0, 0], maison: [4, 0.75] };
const MANGER: Record<string, [VivreK, number][]> = { logis: [['boites', 6], ['bocaux', 5], ['riz', 3], ['biscuits', 2], ['panier', 0.6]], gros: [['boites', 6], ['riz', 4], ['ration', 3], ['biscuits', 4]], bureau: [['biscuits', 6], ['boites', 3], ['ration', 1]] }, BOIRE: Record<string, [VivreK, number][]> = { logis: [['bidon', 5], ['pack', 5]], gros: [['pack', 7], ['bidon', 3], ['bonbonne', 1.6]], bureau: [['bonbonne', 4], ['pack', 5]] };
const dansListe = (L: [VivreK, number][], r: () => number): VivreK => { let q = r() * L.reduce((s, o) => s + o[1], 0); for (const [k, w] of L) if ((q -= w) <= 0) return k; return L[0][0]; };
const PLANCHES = [0.174, 0.604, 1.034, 1.464];
export function butinDe(C: Cite, c: Contenu, jour: number): Butin {
  const { b, m } = c, r = rng(b.gr ^ 0x2f6e2b1), lieu = m.genre === 'lieu', F: Fouille[] = [], V: Vue[] = [], H = (x: number, z: number, n: number) => n ? 0 : hTas(m.tas, x, z), table = (u: Usage, n: number): T => u === 'magasin' && n === 0 && !lieu ? BOUTIQUES[b.ens] : PIECES[u], use = Math.max(0.72, 1 - jour / 340); type P = { x: number; y: number; z: number; n: number; w: number; a: number; u: Usage }; const places: P[] = [];
  c.poses.forEach((q, i) => { const T0 = TAILLE[q.k], a = q.r * Math.PI / 2, y = q.y + H(q.x, q.z, q.n), u = pieceDe(m, q.x, q.y + 0.1, q.z)?.usage ?? 'autre', [x, z] = enVille(b, q.x, q.z), mt = MATIERE[q.k], t = table(u, q.n), sort = r(), s2 = r(); if (T0.fouille || mt) F.push({ id: `${b.n}_${i}`, nom: T0.fouille ?? '', x, y: y + Math.min(1.1, T0.h * 0.7), z, L: !T0.fouille || sort > (u === 'cuisine' || u === 'magasin' || u === 'reserve' ? 0.66 : 0.46) * use ? [] : s2 < 0.28 ? [un(t, r), un(t, r)] : [un(t, r)], mt });
    const co = Math.cos(a), si = Math.sin(a), pt = (du: number, dv: number, dy: number, w: number) => places.push({ x: q.x + du * co + dv * si, y: q.y + dy, z: q.z - du * si + dv * co, n: q.n, w, a, u }); if (q.k === 'rayonnage') for (const h of PLANCHES) for (const d of [-0.45, 0, 0.45]) pt(d, 0, h, 3); else if (T0.pose !== undefined && q.k !== 'tele' && q.k !== 'evier' && q.k !== 'commode') { pt((r() - 0.5) * (T0.w - 0.6), T0.d > 0.8 ? (r() - 0.5) * 0.3 : 0, T0.pose, u === 'cuisine' ? 5 : 2.4); if (T0.w > 1.4) pt((r() < 0.5 ? 1 : -1) * T0.w * 0.3, 0, T0.pose, 2); } });
  if (!lieu) { const [par, part] = VUES[m.genre], pris: P[] = []; m.niv.forEach((N, n) => { if (n > 5) return; let k = Math.max(2, Math.round(par * (0.6 + 0.8 * r()))); for (let e = 0; e < 160 && k > 0; e++) { let p: P | null = null; const L = places.filter(o => o.n === n); if (L.length && r() < 0.62) { let t = r() * L.reduce((s, o) => s + o.w, 0); for (const o of L) if ((t -= o.w) <= 0) { p = o; break; } } if (!p) { const q = N.pieces[Math.floor(r() * N.pieces.length)], cote = Math.floor(r() * 4), g = 0.42 + r() * 0.25, x = cote === 0 ? q.x0 + g : cote === 1 ? q.x1 - g : q.x0 + 0.5 + r() * Math.max(0, q.x1 - q.x0 - 1), z = cote === 2 ? q.z0 + g : cote === 3 ? q.z1 - g : q.z0 + 0.5 + r() * Math.max(0, q.z1 - q.z0 - 1); if (q.x1 - q.x0 < 1 || q.z1 - q.z0 < 1) continue; p = { x, y: N.y, z, n, w: 1, a: r() * 6.28, u: q.usage }; const [cx, cz] = enVille(b, x, z); if (c.boites.some(o => o.h > N.y + 0.1 && (o.y0 ?? 0) < N.y + 0.4 && cx > o.x0 - 0.2 && cx < o.x1 + 0.2 && cz > o.z0 - 0.2 && cz < o.z1 + 0.2)) continue; }
        const P0 = p; if (!porte(m, P0.x, P0.n ? m.niv[P0.n].y : 0, P0.z) || H(P0.x, P0.z, P0.n) > 0.5 || pris.some(o => o.n === P0.n && Math.hypot(o.x - P0.x, o.z - P0.z) < 0.42 && Math.abs(o.y - P0.y) < 0.35)) continue; pris.push(P0); k--; const t = table(P0.u, n), g = m.genre === 'commerce' || m.genre === 'entrepot' ? 'gros' : m.genre === 'bureaux' ? 'bureau' : 'logis', vivres = r() < part; let o = vivres ? (r() < 0.57 ? 'conserve' : 'eau') as ObjetK : un(t.filter(([a]) => a !== 'conserve' && a !== 'eau').concat([['tissu', 0.3]]), r); const v = o === 'conserve' ? dansListe(MANGER[g], r) : o === 'eau' ? dansListe(BOIRE[g], r) : undefined; if (v && estEau(v)) o = 'eau'; const [x, z] = enVille(b, P0.x, P0.z); V.push({ id: `${b.n}v${V.length}`, k: o, v, nom: v ? NOM_VIVRE[v] : LIBELLE[o].toLowerCase(), x, y: P0.y + H(P0.x, P0.z, P0.n), z, ry: P0.a + b.q * Math.PI / 2 + (r() - 0.5) * 0.8 }); } }); }
  void C; return { F, V, n: V.filter(v => v.k === 'conserve').length, q: V.filter(v => v.k === 'eau').length };
}
/** Un contenant de la rue. */
export function butinRue(o: Mob, i: number): Fouille | null { const R = RUE[o.k]; if (!R) return null; const r = rng(Math.floor(o.v * 1e9) ^ i * 7919), y = o.k === 'voiture' ? 0.6 : 0.45, L = r() > R.p ? [] : r() < 0.3 ? [un(R.t, r), un(R.t, r)] : [un(R.t, r)]; return { id: `r_${i}`, nom: R.nom, x: o.x, y, z: o.z, L, mt: R.b }; }
/** Position en ville d'un point donné dans le plan d'un lieu de l'histoire. */
export function place(C: Cite, lieu: string, p: readonly number[]): [number, number, number] { const [dx, dz] = decalage(C.V, lieu), x = p[0] + (lieu === 'maison' ? 0 : dx), z = p[2] + (lieu === 'maison' ? 0 : dz); return [x, p[1], z]; }
/** Les papiers perdus dans les rues : au plus près de la maison, devant ce dont ils parlent. */
const RUES: Record<string, Mob['k']> = { l1: 'tente', l2: 'lettres', l3: 'abribus' };
export function placeDoc(C: Cite, d: Doc): [number, number, number] {
  const k = RUES[d.id]; if (!k) return d.lieu === 'maison' ? place(C, 'maison', d.p) : place(C, d.lieu, d.p); const L = C.V.mob.filter(m => m.k === k && Math.hypot(m.x, m.z) > 26 && Math.abs(m.x) < 430 && Math.abs(m.z) < 430).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), m = L[0] ?? { x: 0, z: 20, a: 0 }, e = k === 'tente' ? 2.9 : 0.75, x = m.x + Math.sin(m.a) * e, z = m.z + Math.cos(m.a) * e; return [x, k === 'tente' ? 0.02 : 0.02, z];
}
/** Zones chaudes : une case de 56 m sur deux en cache une. */
export function chaleur(graine: number, x: number, z: number): number { let s = 0; const c = 56, i0 = Math.floor(x / c), j0 = Math.floor(z / c); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const h = Math.sin(i * 127.1 + j * 311.7 + graine * 0.713) * 43758.5453, a = h - Math.floor(h); if (a > 0.46) continue; const u = (a * 97.3) % 1, v = (a * 531.7) % 1, hx = (i + 0.15 + 0.7 * u) * c, hz = (j + 0.15 + 0.7 * v) * c; if (Math.hypot(hx, hz) < 22) continue; s += 2.2 * Math.exp(-((Math.hypot(x - hx, z - hz) / 6.5) ** 2)); } return s; }
/** Le nom de l'endroit où l'on est. */
export const NOM_GENRE: Record<Genre, string> = { pavillon: 'Pavillon', ville: 'Maison de ville', immeuble: 'Immeuble', tour: 'Tour', commerce: 'Magasin', entrepot: 'Entrepôt', bureaux: 'Bureaux', lieu: '', maison: 'Chez vous' }, NOM_ENSEIGNE: Record<Enseigne, string> = { epicerie: 'Épicerie', boulangerie: 'Boulangerie', cafe: 'Café', librairie: 'Librairie', quincaillerie: 'Quincaillerie', coiffeur: 'Coiffeur', vetements: 'Magasin de vêtements', banque: 'Banque', laverie: 'Laverie', restaurant: 'Restaurant', fleurs: 'Fleuriste', tabac: 'Tabac', electro: 'Magasin d’électronique', boucherie: 'Boucherie' }, NOM_QUARTIER = { centre: 'Centre-ville', faubourg: 'Faubourg', pavillons: 'Les Pavillons', cite: 'La cité', industrie: 'Zone industrielle', bureaux: 'Quartier des bureaux', parc: 'Parc', lieu: 'Les Tilleuls' } as const;
