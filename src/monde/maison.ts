// Chez vous : une grande maison de 22 mètres sur 16, deux niveaux, dix-neuf pièces. La même avant et après l'explosion ; le
// centre de la maison est l'origine de la ville. La trappe de l'abri est dans le couloir du bas.
import { Mat, type Vec3 } from '../core/types.ts';
import { rng } from '../procedural/noise.ts';
import { DALLE, murer, piece, type Modele, type PieceM, type R, type Usage } from './modele.ts';
import type { Meuble, Mur, Trou } from './plans.ts';
import { m, porte } from './plans.ts';
export const TRAPPE = { x: 1.0, z: -0.95, r: 1.0 };
const { Parquet: PQ, Carrelage: CA, PapierPeint: PP, Peinture: PE, Moquette: MO, Faience: FA, SolBeton: SB, BetonBrut: BB, Dalles: DA } = Mat;
type F = [string, string, Usage, number, number, number, number, Mat, Vec3, Mat, Vec3];
const CHENE: Vec3 = [0.40, 0.25, 0.14], GRIS: Vec3 = [0.42, 0.42, 0.38];
const BAS: F[] = [
  ['hall', 'Entrée', 'couloir', -2.2, 0, 2.2, 8, CA, [0.62, 0.58, 0.48], PE, [0.60, 0.54, 0.42]], ['couloir', 'Couloir', 'couloir', -11, -1.9, 2.2, 0, PQ, CHENE, PE, [0.60, 0.53, 0.41]],
  ['salon', 'Salon', 'salon', -11, 0, -2.2, 8, PQ, CHENE, PP, [0.55, 0.42, 0.27]], ['manger', 'Salle à manger', 'salon', 2.2, 2.2, 7, 8, PQ, [0.36, 0.22, 0.13], PP, [0.40, 0.46, 0.38]],
  ['cuisine', 'Cuisine', 'cuisine', 2.2, -3.4, 7, 2.2, CA, [0.62, 0.60, 0.52], FA, [0.70, 0.57, 0.32]], ['cellier', 'Cellier', 'reserve', 7, -3.4, 11, 0.6, DA, [0.50, 0.49, 0.45], PE, [0.50, 0.48, 0.40]],
  ['garage', 'Garage', 'atelier', 7, 0.6, 11, 8, SB, [0.34, 0.34, 0.32], BB, GRIS], ['bureau', 'Bureau', 'bureau', -11, -8, -5.6, -1.9, PQ, [0.34, 0.20, 0.11], PE, [0.31, 0.40, 0.33]],
  ['amis', 'Chambre d’amis', 'chambre', -5.6, -8, -1.4, -1.9, MO, [0.30, 0.34, 0.37], PP, [0.44, 0.46, 0.36]], ['eau', 'Salle d’eau', 'bain', -1.4, -8, 2.2, -1.9, CA, [0.60, 0.63, 0.61], FA, [0.40, 0.58, 0.55]],
  ['buanderie', 'Buanderie', 'bain', 2.2, -8, 6.4, -3.4, CA, [0.56, 0.58, 0.54], FA, [0.58, 0.58, 0.52]], ['atelier', 'Atelier', 'atelier', 6.4, -8, 11, -3.4, SB, [0.36, 0.35, 0.32], BB, GRIS],
], HAUT: F[] = [
  ['palier', 'Palier', 'couloir', -2.2, 0, 2.2, 8, PQ, CHENE, PE, [0.58, 0.52, 0.42]], ['couloirH', 'Couloir du haut', 'couloir', -11, -1.9, 11, 0, PQ, CHENE, PE, [0.58, 0.52, 0.42]],
  ['parents', 'Grande chambre', 'chambre', -11, 0, -6.4, 8, MO, [0.30, 0.34, 0.37], PP, [0.40, 0.49, 0.53]], ['dressing', 'Dressing', 'reserve', -6.4, 0, -2.2, 3.6, PQ, CHENE, PE, [0.56, 0.52, 0.44]], ['bainH', 'Salle de bain', 'bain', -6.4, 3.6, -2.2, 8, CA, [0.60, 0.63, 0.61], FA, [0.42, 0.57, 0.55]],
  ['bleue', 'Chambre bleue', 'chambre', 2.2, 0, 6.6, 8, PQ, CHENE, PP, [0.34, 0.44, 0.54]], ['verte', 'Chambre verte', 'chambre', 6.6, 0, 11, 8, PQ, CHENE, PP, [0.40, 0.48, 0.34]],
  ['jeux', 'Salle de jeux', 'autre', -11, -8, -4.6, -1.9, MO, [0.36, 0.27, 0.24], PE, [0.58, 0.50, 0.34]], ['lingerie', 'Lingerie', 'reserve', -4.6, -8, -1.2, -1.9, CA, [0.56, 0.58, 0.54], PE, [0.54, 0.54, 0.49]],
  ['bain2', 'Petite salle de bain', 'bain', -1.2, -8, 2.6, -1.9, CA, [0.62, 0.60, 0.52], FA, [0.58, 0.58, 0.52]], ['couture', 'Chambre de couture', 'bureau', 2.6, -8, 7, -1.9, PQ, [0.36, 0.22, 0.13], PP, [0.50, 0.40, 0.36]], ['debarras', 'Débarras', 'reserve', 7, -8, 11, -1.9, PQ, [0.33, 0.21, 0.13], PE, [0.48, 0.46, 0.40]],
];
const faire = (L: F[], al: () => number): PieceM[] => L.map(([id, nom, usage, x0, z0, x1, z1, sol, solC, mu, murC]) => ({ ...piece({ x0, z0, x1, z1 }, usage, id, al, nom), sol, solC, mur: mu, murC, lampe: 0.34 }));
/** Portes voulues, mur par mur : la maison est grande, on ne laisse pas le hasard la cloisonner. */
const murs = (P: PieceM[], b: R, portes: ['x' | 'z', number, Trou][], dehors: { axe: 'x' | 'z'; c: number; t: Trou }[], vide: R[], al: () => number): Mur[] => murer(P, b, { racine: 0, interdits: vide, dehors, baies: { l: 1.25, y0: 0.8, y1: 2.25, pas: 1.35 }, al, boucle: 0 }).map(w => { const ext = Math.abs(w.c - (w.axe === 'x' ? b.z0 : b.x0)) < 1e-3 || Math.abs(w.c - (w.axe === 'x' ? b.z1 : b.x1)) < 1e-3; return ext ? w : { ...w, trous: portes.filter(([a, c, t]) => a === w.axe && Math.abs(c - w.c) < 1e-3 && t.a > w.a - 0.01 && t.b < w.b + 0.01).map(q => q[2]).sort((p, q) => p.a - q.a) }; });
const MB: Meuble[] = [
  // Salon
  m('tapis', -6.9, 3.1), m('canape', -6.9, 4.75, 2), m('tableBasse', -6.9, 3.35), m('tele', -6.75, 0.36), m('fauteuil', -9.0, 3.0, 1), m('fauteuil', -4.7, 2.7, 3), m('biblio', -10.7, 0.93, 1), m('biblio', -10.7, 7.0, 1), m('piano', -4.0, 7.55, 2), m('lampadaire', -10.6, 3.6), m('plante', -2.7, 7.5), m('commode', -4.6, 0.36), m('table', -9.0, 5.6, 1), m('chaise', -9.75, 5.3, 1), m('chaise', -8.25, 5.9, 3), m('horloge', -9.7, 0.36), m('coffre', -8.0, 7.6, 2),
  // Entrée, couloir
  m('commode', 1.75, 4.2, 3), m('plante', 1.8, 7.5), m('horloge', -9.6, -1.62), m('biblio', -6.4, -0.32, 2), m('malle', -4.7, -1.5),
  // Salle à manger
  m('tapis', 4.6, 5.1, 1), m('table', 4.6, 4.5, 1), m('table', 4.6, 6.0, 1), m('chaise', 3.9, 4.2, 1), m('chaise', 3.9, 5.2, 1), m('chaise', 3.9, 6.2, 1), m('chaise', 5.3, 4.3, 3), m('chaise', 5.3, 5.4, 3), m('chaise', 5.3, 6.3, 3), m('commode', 6.65, 3.6, 3), m('armoire', 6.6, 6.4, 3), m('lampadaire', 2.6, 7.6),
  // Cuisine
  m('evier', 6.54, 0.35, 3), m('gaziniere', 6.54, 1.30, 3), m('plan', 4.62, -2.94), m('frigo', 3.35, -2.92), m('table', 4.2, -0.4, 1), m('chaise', 3.5, -0.7, 1), m('chaise', 3.5, 0.0, 1), m('chaise', 4.9, -0.2, 3), m('plan', 3.02, 1.74, 2),
  // Cellier, garage
  m('rayonnage', 8.0, -3.05), m('rayonnage', 9.95, -3.05), m('rayonnage', 10.65, -1.97, 3), m('rayonnage', 10.65, -0.33, 3), m('congelo', 9.45, 0.08, 2), m('rayonnage', 9.0, -1.45, 0), m('etabli', 9.7, 1.06), m('pneus', 7.5, 3.6), m('casier', 7.4, 6.6, 1), m('velo', 8.1, 5.0, 1), m('etagere', 10.65, 6.4, 3), m('palette', 10.2, 4.3),
  // Bureau, chambre d'amis, salle d'eau
  m('bureau', -8.6, -6.2, 0), m('chaise', -8.6, -6.9, 0), m('biblio', -10.7, -4.95, 1), m('biblio', -9.6, -7.7), m('fauteuil', -6.4, -7.2, 3), m('casier', -6.2, -2.28, 2), m('armoireForte', -6.05, -5.4, 3), m('plante', -7.9, -7.6), m('lit', -3.6, -6.85), m('chevet', -4.75, -7.65), m('chevet', -2.45, -7.65), m('armoire', -5.2, -3.6, 1), m('commode', -1.73, -4.6, 3), m('tapis', -3.6, -4.6), m('baignoire', -0.35, -7.5), m('lavabo', 1.8, -6.2, 3), m('wc', 1.72, -7.55), m('commode', -1.05, -4.4, 1), m('laveLinge', 1.76, -5.0, 3),
  // Buanderie, atelier
  m('laveLinge', 2.65, -7.55), m('laveLinge', 3.32, -7.55), m('evier', 4.3, -7.55), m('etagere', 5.65, -7.64), m('plan', 5.96, -5.35, 3), m('armoire', 2.62, -5.6, 1), m('etabli', 10.55, -5.0 + 0.05, 3), m('etagere', 6.75, -5.2, 1), m('machine', 9.4, -7.38), m('malle', 10.6, -6.9, 3),
], MH: Meuble[] = [
  m('commode', 1.75, 3.0, 3), m('biblio', 1.9, 5.6, 3), m('plante', 1.8, 7.5), m('banc', -6.4, -0.34, 2), m('horloge', 4.6, -0.27, 2), m('biblio', 6.4, -1.62), m('malle', -4.6, -0.42, 2),
  m('lit', -9.85, 4.2, 1), m('chevet', -10.65, 5.4, 1), m('chevet', -10.65, 3.0, 1), m('armoire', -10.2, 7.57, 2), m('armoire', -8.6, 7.57, 2), m('commode', -6.75, 4.6, 3), m('tapis', -8.2, 3.4, 1), m('fauteuil', -10.4, 0.9, 1), m('armoire', -6.0, 1.7, 1), m('armoire', -3.4, 3.17, 2), m('commode', -5.0, 0.36), m('malle', -2.6, 1.6, 3), m('baignoire', -5.45, 7.5, 2), m('lavabo', -4.0, 7.62, 2), m('wc', -2.7, 7.4, 3), m('commode', -6.05, 4.8, 1), m('laveLinge', -2.62, 4.3, 3),
  m('lit', 3.4, 6.8, 2), m('chevet', 4.5, 7.62, 2), m('armoire', 6.2, 4.6, 3), m('bureau', 6.12, 1.5, 3), m('chaise', 5.45, 1.5, 1), m('jouets', 2.6, 4.4, 1), m('tapis', 4.2, 3.4, 1), m('biblio', 2.52, 2.2, 1), m('lit', 9.9, 6.8, 2), m('chevet', 8.85, 7.62, 2), m('armoire', 7.05, 4.6, 1), m('commode', 10.65, 3.2, 3), m('bureau', 10.5, 1.2, 3), m('chaise', 9.85, 1.2, 1), m('malle', 7.1, 7.0, 1), m('tapis', 8.8, 3.6, 1),
  m('jouets', -10.6, -6.9 + 0.1, 1), m('jouets', -9.4, -7.6), m('tableBasse', -8.2, -5.0), m('canape', -8.0, -2.52, 2), m('tele', -7.0, -7.65), m('biblio', -4.95, -6.2, 3), m('coffre', -10.6, -4.6, 1), m('tapis', -8.2, -5.2), m('table', -5.9, -4.2), m('etagere', -3.85, -7.64), m('etagere', -1.55, -4.2, 3), m('laveLinge', -1.65, -6.4, 3), m('armoire', -4.18, -4.4, 1), m('baignoire', -0.2, -7.5), m('lavabo', 1.6, -7.62), m('wc', 2.15, -6.2, 3), m('commode', -0.85, -5.2, 1),
  m('bureau', 4.0, -7.5), m('chaise', 4.0, -6.8, 2), m('armoire', 3.03, -4.6, 1), m('commode', 6.62, -6.0, 3), m('fauteuil', 6.3, -2.9, 3), m('biblio', 6.0, -7.7), m('etagere', 7.75, -7.64), m('etagere', 10.3, -7.64), m('rayonnage', 9.0, -3.0), m('malle', 10.6, -5.6, 3), m('malle', 10.6, -4.3, 3), m('matelas', 8.4, -4.9, 1), m('coffre', 7.4, -6.2, 1),
];
/** La maison. Les coups ne servent qu'après l'explosion. */
export function maison(): Modele {
  const al = rng(4242), b: R = { x0: -11, z0: -8, x1: 11, z1: 8 }, h0 = 2.9, h1 = 2.75, y1 = h0 + DALLE, PB = faire(BAS, al), PH = faire(HAUT, al), esc: R = { x0: -2.08, x1: -0.88, z0: 1.75, z1: 6.75 };
  const pB: ['x' | 'z', number, Trou][] = [['x', 0, porte(0.9, 1.9, 2.3)], ['z', -2.2, porte(0.95, 1.1)], ['x', 0, porte(-8.2, 1.0)], ['z', 2.2, porte(6.4, 1.7, 2.3)], ['z', 2.2, porte(1.1, 1.0)], ['x', 2.2, porte(4.6, 1.5, 2.3)], ['z', 7, porte(-1.6)], ['x', 0.6, porte(8.0, 0.95)], ['x', -1.9, porte(-7.8)], ['x', -1.9, porte(-3.2)], ['x', -1.9, porte(0.0, 0.9)], ['x', -3.4, porte(5.9, 0.95)], ['x', -3.4, porte(8.9, 0.95)], ['z', 6.4, porte(-6.6, 0.95)]], pH: typeof pB = [['x', 0, porte(0.9, 2.0, 2.3)], ['x', 0, porte(-8.4)], ['x', 0, porte(-3.0, 0.9)], ['z', -6.4, porte(6.4, 0.9)], ['x', 3.6, porte(-5.0, 0.85)], ['x', 0, porte(3.4)], ['x', 0, porte(7.6)], ['x', -1.9, porte(-6.0)], ['x', -1.9, porte(-2.4)], ['x', -1.9, porte(0.8, 0.9)], ['x', -1.9, porte(4.6)], ['x', -1.9, porte(8.4)]];
  const NB = murs(PB, b, pB, [{ axe: 'x', c: 8, t: porte(0.75, 1.15, 2.25) }, { axe: 'x', c: 8, t: porte(9.0, 3.0, 2.4) }, { axe: 'x', c: -8, t: porte(7.0, 0.95) }], [esc], al), NH = murs(PH, b, pH, [], [esc], al);
  return { id: 'maison', genre: 'maison', boite: [-11, -8, 11, 8], niv: [{ y: 0, h: h0, pieces: PB, murs: NB, meubles: MB }, { y: y1, h: h1, pieces: PH, murs: NH, meubles: MH }], volees: [{ n: 0, x0: esc.x0, x1: esc.x1, z0: 6.75, z1: 1.75, ok: true }], toit: 'pente', faite: 'x', ext: Mat.Crepi, extC: [0.60, 0.52, 0.41], impacts: [[-10.6, -7.8, 6.4, 0.7], [10.4, 7.6, 5.4, 1.6], [5.6, -8.4, 3.6, 3.9]], tas: [[-9.4, -6.6, 3.2, 1.0], [-11.6, -8.6, 3.0, 0.9], [9.6, 6.4, 2.6, 0.9], [11.8, 8.8, 2.8, 0.9]], graine: 11, dens: 5.2, balcons: [], HT: y1 + h1 + DALLE, ep: DALLE, vitrines: [], seuils: [[0.75, 9], [7, -9]] };
}
