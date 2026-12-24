// L'état d'une partie et les règles de survie. Aucun rendu ici : les simulations d'équilibrage s'en servent telles quelles.
import type { ObjetK } from '../briques/objets.ts';
import { froid } from './atelier.ts';
export interface Etat {
  v: 3; jour: number; faim: number; eau: number; vie: number; rad: number; stock: Partial<Record<ObjetK, number>>; /** graine de la ville */ ville: number; /** drapeaux de l'histoire */ d: Record<string, number>; code: string; indices: { lieu: boolean; debut: boolean; fin: boolean; badge: boolean };
  journal: { j: number; t: string }[]; vus: string[]; evt: string | null; rations: 'normal' | 'serre'; /** usure : cartouche du masque, pile de la lampe, 0 à 100 */ filtre: number; pile: number; /** contenants fouillés : jour */ fouilles: Record<string, number>; sorties: number; malade: boolean; dernier: number; fin: string | null; /** documents lus, lieux visités */ lus?: string[]; vues?: string[]; /** l'autre joueur, en duo */ duo?: Perso | null;
}
export interface Perso { faim: number; eau: number; vie: number; rad: number; malade: boolean }
/** Ce que vaut une prise : une boîte, un repas. */
export const PORTIONS: Partial<Record<ObjetK, number>> = {};
export const LIBELLE: Record<ObjetK, string> = { conserve: 'Conserves', eau: 'Eau', trousse: 'Trousse de soins', radio: 'Radio', lampe: 'Lampe torche', hache: 'Hache', carte: 'Carte de la ville', couverture: 'Couverture', livre: 'Manuel', masque: 'Masque à gaz', valise: 'Grand sac', pile: 'Piles', filtre: 'Cartouche', iode: 'Iode', outils: 'Outils', jeu: 'Jeu de cartes', graines: 'Graines', badge: 'Badge Merle', bois: 'Bois', ferraille: 'Ferraille', tissu: 'Tissu', essence: 'Essence' };
export const neuf = (alea = Math.random): Etat => ({ v: 3, jour: 1, ville: 1 + Math.floor(alea() * 99999), faim: 85, eau: 85, vie: 100, rad: 0, stock: {}, d: {}, code: String(1000 + Math.floor(alea() * 9000)), indices: { lieu: false, debut: false, fin: false, badge: false }, journal: [], vus: [], evt: null, rations: 'normal', filtre: 100, pile: 100, fouilles: {}, sorties: 0, malade: false, dernier: 0, fin: null });
export const a = (e: Etat, k: ObjetK, n = 1): boolean => (e.stock[k] ?? 0) >= n;
export const met = (e: Etat, k: ObjetK, n = 1): void => { e.stock[k] = Math.max(0, (e.stock[k] ?? 0) + n); };
export const borne = (x: number): number => Math.max(0, Math.min(100, x));
/** Combien de bouches à nourrir dans l'abri : un ou deux joueurs, personne d'autre. */
export const bouches = (e: Etat): number => e.duo ? 2 : 1;
/** Besoins quotidiens et valeur d'une portion. */
export const BESOIN = { faim: 20, eau: 26 }, PORTION = 34;
/** Débit de dose dehors, en points de jauge par seconde, sans protection. */
export const debit = (jour: number): number => 0.85 * Math.exp(-jour / 24) + 0.16;
/** Une nuit. Renvoie les lignes à écrire dans le journal. */
export function nuit(e: Etat, alea = Math.random): string[] {
  const L: string[] = []; e.jour++; const gel = froid(e, L), seuil = e.rations === 'normal' ? 55 : 32, sert = (p: { faim: number; eau: number }) => { if (p.eau < seuil && a(e, 'eau')) { met(e, 'eau', -1); p.eau = borne(p.eau + PORTION); } if (p.faim < seuil && a(e, 'conserve')) { met(e, 'conserve', -1); p.faim = borne(p.faim + PORTION); } };
  e.faim = borne(e.faim - BESOIN.faim); e.eau = borne(e.eau - BESOIN.eau); sert(e); let dv = 0; if (e.faim <= 0) dv -= 9; if (e.eau <= 0) dv -= 17; if (e.malade) dv -= 6; if (e.rad > 45) dv -= (e.rad - 45) * 0.16; if (dv === 0 && e.faim > 25 && e.eau > 25) dv = 4.5; dv -= gel; e.vie = borne(e.vie + dv); e.rad = borne(e.rad - 6); if (e.malade && e.faim > 45 && e.eau > 45 && alea() < 0.16) { e.malade = false; L.push('La fièvre est tombée cette nuit.'); }
  if (e.duo) { const p = e.duo; p.faim = borne(p.faim - BESOIN.faim); p.eau = borne(p.eau - BESOIN.eau); sert(p); let v = 0; if (p.faim <= 0) v -= 9; if (p.eau <= 0) v -= 17; if (p.malade) v -= 6; if (p.rad > 45) v -= (p.rad - 45) * 0.16; if (v === 0 && p.faim > 25 && p.eau > 25) v = 4.5; p.vie = borne(p.vie + v - gel); p.rad = borne(p.rad - 6); if (p.malade && p.faim > 45 && p.eau > 45 && alea() < 0.16) p.malade = false; for (const q of [e, p]) if (q.vie <= 0 && a(e, 'trousse')) { met(e, 'trousse', -1); q.vie = 28; q.malade = false; L.push('L’un de vous n’allait pas se réveiller. L’autre a veillé, et une trousse y est passée.'); } }
  if (e.d.chat && e.jour % 9 === 0 && a(e, 'conserve')) met(e, 'conserve', -1); if (e.d.plants && e.jour === e.d.plants) { met(e, 'conserve', 5); L.push('Les plants sous la lampe ont donné : cinq repas frais.'); e.d.plants = e.jour + 22; } if (e.d.pluie && e.jour % 6 === 0) { met(e, 'eau', 3); if (e.jour % 12 === 0) L.push('Le récupérateur a filtré trois rations d’eau.'); }
  { const q = e.vie <= 0 ? e : e.duo && e.duo.vie <= 0 ? e.duo : null; if (q && !e.fin) e.fin = q.eau <= 0 ? 'soif' : q.faim <= 0 ? 'faim' : q.rad > 45 ? 'rayons' : gel > 1.5 ? 'froid' : 'maladie'; } if (e.jour >= 100 && !e.fin) e.fin = 'secours'; for (const t of L) e.journal.push({ j: e.jour, t }); return L;
}
/** Se soigner avec une trousse. */
export function soigner(e: Etat): void { met(e, 'trousse', -1); e.vie = borne(e.vie + 45); e.malade = false; }
