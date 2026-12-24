// L'autre joueur, tel qu'on le voit : un corps qui suit ses déplacements, son masque, sa lampe ou sa hache.
import * as THREE from 'three';
import { geoHumain, Humain, type Allure } from '../briques/Humain.ts';
import type { ObjetK } from '../briques/objets.ts';
import type { Globals } from '../engine/Globals.ts';
export type Ou = 't' | 'l' | 'a' | 'd' | 'm' | 'f';
/** Ce que chacun diffuse de lui, dix à quinze fois par seconde. */
export interface EtatAmi { f: Ou; x: number; y: number; z: number; c: number; t: number; v: number; /** accroupi */ b: boolean; /** masque */ q: boolean; /** en main */ o: '' | 'l' | 'h'; /** lampe allumée */ l: boolean; vi: number; fa: number; so: number; ra: number; ml: boolean; pr: string; T: number; at: number; fr: boolean; oc: boolean; rd: number[][] | null }
const n = (x: unknown, a: number, b: number, d = 0): number => typeof x === 'number' && Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : d;
export function lireAmi(x: unknown): EtatAmi | null {
  if (!x || typeof x !== 'object') return null; const p = x as Record<string, unknown>, f = ['t', 'l', 'a', 'd', 'm', 'f'].includes(p.f as string) ? p.f as Ou : 't';
  return { f, x: n(p.x, -600, 600), y: n(p.y, -5, 60), z: n(p.z, -600, 600), c: n(p.c, -1e4, 1e4), t: n(p.t, -1.6, 1.6), v: n(p.v, 0, 12), b: !!p.b, q: !!p.q, o: p.o === 'l' || p.o === 'h' ? p.o : '', l: !!p.l, vi: n(p.vi, 0, 100, 100), fa: n(p.fa, 0, 100, 80), so: n(p.so, 0, 100, 80), ra: n(p.ra, 0, 100), ml: !!p.ml, pr: typeof p.pr === 'string' ? p.pr.slice(0, 12) : '', T: n(p.T, -5, 400, 360), at: n(p.at, 0, 90), fr: !!p.fr, oc: !!p.oc, rd: Array.isArray(p.rd) ? p.rd.filter((r): r is number[] => Array.isArray(r) && r.length >= 6 && r.every(k => typeof k === 'number' && Number.isFinite(k))).slice(0, 6) : null };
}
const COMMUN: Allure = { peau: '#cf9f80', cheveux: '#33251b', yeux: '#4a5a4a', coupe: 'courte', age: 0.32, barbe: 0.2, tenue: 'manteau', haut: '#41586a', bas: '#2f3236', sac: '#6a5a3a', gants: '#2a2622', taille: 1.76, brassard: '#e0a81e' };
/** Le premier joueur en bleu, le second en brun ; chacun son brassard. */
export const ALLURES: Record<'h' | 'i', Allure> = { h: COMMUN, i: { ...COMMUN, peau: '#b98262', cheveux: '#1c1410', yeux: '#3a2a1a', barbe: 0, haut: '#74492f', bas: '#3a3a34', sac: '#4a5642', brassard: '#58b4e0' } };
export class Ami {
  readonly groupe = new THREE.Group(); private nu: Humain; private gaz: Humain | null = null; h: Humain; readonly pos = new THREE.Vector3(); private neuf = true; private mains = new Map<string, THREE.Mesh>(); private regard = new THREE.Vector3(); private frappe = 0; private chute = 0;
  constructor(private g: Globals, private a: Allure, geo: (k: ObjetK) => THREE.BufferGeometry, mat: THREE.Material) { this.h = this.nu = new Humain(g, a); this.groupe.add(this.nu.racine); for (const [k, o] of [['l', 'lampe'], ['h', 'hache']] as const) { const m = new THREE.Mesh(geo(o), mat); m.frustumCulled = false; m.visible = false; if (k === 'l') { m.position.set(0, -0.07, 0.10); m.rotation.set(0.1, Math.PI / 2, 0); } else { m.position.set(0, -0.05, 0.16); m.rotation.set(0, -Math.PI / 2, 0.2); } this.mains.set(k, m); } }
  /** Sculpte d'avance la version masquée, pour ne pas figer l'image plus tard. */
  preparer(): void { this.gaz ??= new Humain(this.g, { ...this.a, masque: 'gaz' }); }
  sauter(): void { this.neuf = true; }
  maj(dt: number, s: EtatAmi, sol: (x: number, z: number, y: number) => number): void {
    if (s.q && !this.gaz) this.preparer(); const h = s.q ? this.gaz! : this.nu; if (h !== this.h) { this.groupe.remove(this.h.racine); this.groupe.add(h.racine); this.h = h; this.neuf = true; } const R = h.racine, d = Math.hypot(s.x - this.pos.x, s.z - this.pos.z), k = this.neuf || d > 5 ? 1 : 1 - Math.exp(-dt * 11);
    this.pos.x += (s.x - this.pos.x) * k; this.pos.z += (s.z - this.pos.z) * k; const y = Math.max(s.y, sol(this.pos.x, this.pos.z, s.y) - 0.4); this.pos.y += (y - this.pos.y) * (this.neuf ? 1 : 1 - Math.exp(-dt * 9)); R.position.copy(this.pos); const cap = s.c + Math.PI, e = cap - R.rotation.y; R.rotation.y += Math.atan2(Math.sin(e), Math.cos(e)) * k; this.neuf = false; h.v = s.v > 0.25 ? s.v : 0;
    if (s.fr) this.frappe = 0.42; this.frappe = Math.max(0, this.frappe - dt); h.pose = s.at > 0 ? 'debout' : this.frappe > 0 || s.o && s.v < 3.2 ? 'tend' : s.b && s.v < 0.4 ? 'accroupi' : 'debout'; this.chute += ((s.at > 0 ? 1 : 0) - this.chute) * (1 - Math.exp(-dt * 6)); R.rotation.order = 'YXZ'; R.rotation.x = -1.46 * this.chute; R.position.y += 0.16 * this.chute; if (s.at > 0) h.v = 0; const c = Math.cos(s.t); this.regard.set(this.pos.x - Math.sin(s.c) * c * 5, this.pos.y + 1.6 + Math.sin(s.t) * 5, this.pos.z - Math.cos(s.c) * c * 5); h.regard = s.at > 0 ? null : this.regard; h.animer(dt);
    for (const [q, m] of this.mains) { m.visible = s.o === q && !s.at; if (m.parent !== h.os[8]) h.os[8].add(m); }
  }
}
export const sculpterAmi = (a: Allure): void => { geoHumain(a); };
