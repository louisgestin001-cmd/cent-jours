// Le sol de la ville : chaussées, trottoirs, carrefours, quais, ballast, cours. Le maillage et l'altitude sous les pieds sortent des
// mêmes règles, donc ils tombent toujours d'accord.
import * as THREE from 'three';
import { Mat, type Vec3 } from '../core/types.ts';
import { hTas } from './batir.ts';
import { balconDe, solDe, type Modele } from './modele.ts';
import type { Boite } from './plans.ts';
import { enModele } from './contenu.ts';
import { HORS, type Bati, type Ilot, type Rue, type Ville } from './tracer.ts';
const ROUTE = -0.17, TROT = -0.03, COUR = -0.10, EAU = -2.3, BALLAST = -0.11;
interface Ligne { c: number; l: number; t: number; k: Rue['k']; S: [number, number][] }
type Case = 'route' | 'trottoir' | 'cour' | 'eau' | 'voie';
export class Terrain {
  private X: Ligne[]; private Z: Ligne[]; private G = new Map<number, Bati[]>(); private T = new Map<number, Ville['tas']>();
  constructor(readonly V: Ville, readonly M: Modele[]) {
    const L = (axe: 'x' | 'z'): Ligne[] => { const m = new Map<string, Ligne>(); for (const r of V.rues) if (r.axe === axe) { const k = r.c.toFixed(3), q = m.get(k); if (q) q.S.push([r.a, r.b]); else m.set(k, { c: r.c, l: r.l, t: r.t, k: r.k, S: [[r.a, r.b]] }); } return [...m.values()].sort((a, b) => a.c - b.c); }; this.X = L('z'); this.Z = L('x');
    for (const b of V.batis) this.ranger(this.G, b, b.r.x0 - 6, b.r.z0 - 6, b.r.x1 + 6, b.r.z1 + 6); for (const t of V.tas) this.ranger(this.T, t, t[0] - t[2], t[1] - t[2], t[0] + t[2], t[1] + t[2]);
  }
  private cle(i: number, j: number): number { return (i + 60) * 200 + j + 60; }
  private ranger<O>(G: Map<number, O[]>, o: O, x0: number, z0: number, x1: number, z1: number): void { for (let i = Math.floor(x0 / 20); i <= Math.floor(x1 / 20); i++) for (let j = Math.floor(z0 / 20); j <= Math.floor(z1 / 20); j++) { const k = this.cle(i, j), L = G.get(k); if (L) L.push(o); else G.set(k, [o]); } }
  /** Bâtiments à moins de 6 m de ce point. */
  pres(x: number, z: number): Bati[] { return this.G.get(this.cle(Math.floor(x / 20), Math.floor(z / 20))) ?? []; }
  /** Bâtiments dont l'emprise passe à moins de r mètres. */
  autour(x: number, z: number, r: number): Bati[] { const L = new Set<Bati>(); for (let i = Math.floor((x - r) / 20); i <= Math.floor((x + r) / 20); i++) for (let j = Math.floor((z - r) / 20); j <= Math.floor((z + r) / 20); j++) for (const b of this.G.get(this.cle(i, j)) ?? []) if (Math.hypot(Math.max(b.r.x0 - x, 0, x - b.r.x1), Math.max(b.r.z0 - z, 0, z - b.r.z1)) < r) L.add(b); return [...L]; }
  /** Le bâtiment dont l'emprise contient ce point. */
  bati(x: number, z: number, e = 0.12): Bati | null { for (const b of this.pres(x, z)) if (x > b.r.x0 - e && x < b.r.x1 + e && z > b.r.z0 - e && z < b.r.z1 + e) return b; return null; }
  private ligne(L: Ligne[], u: number): Ligne | null { let a = 0, b = L.length - 1; while (a < b) { const m = a + b >> 1; if (L[m].c + L[m].l < u) a = m + 1; else b = m; } const q = L[a]; return q && Math.abs(u - q.c) <= q.l ? q : null; }
  /** Nature du sol nu. */
  nature(x: number, z: number): Case {
    const a = this.ligne(this.X, x), b = this.ligne(this.Z, z), sa = a?.S.find(s => z >= s[0] && z <= s[1]), sb = b?.S.find(s => x >= s[0] && x <= s[1]); if (!sa && !sb) return 'cour';
    const da = a ? Math.abs(x - a.c) : 9, db = b ? Math.abs(z - b.c) : 9; if (b && sb && b.k === 'voie') return db < b.l - b.t ? (a && sa && a.k !== 'canal' && da < a.l - a.t ? 'route' : 'voie') : 'trottoir';
    if (a && sa && a.k === 'canal') { if (b && sb && db <= b.l) return db < b.l - b.t ? 'route' : 'trottoir'; return da < a.l - a.t ? 'eau' : 'trottoir'; }
    let r = false; if (a && sa && da < a.l - a.t) r = !(b && sb && db >= b.l - b.t && (z < b.c ? sa[0] > b.c - b.l - 0.5 : sa[1] < b.c + b.l + 0.5)); if (!r && b && sb && db < b.l - b.t) r = !(a && sa && da >= a.l - a.t && (x < a.c ? sb[0] > a.c - a.l - 0.5 : sb[1] < a.c + a.l + 0.5)); return r ? 'route' : 'trottoir';
  }
  nu(x: number, z: number): number { return { route: ROUTE, trottoir: TROT, cour: COUR, eau: EAU, voie: BALLAST }[this.nature(x, z)]; }
  /** Altitude sous les pieds d'un marcheur qui se trouve à la hauteur y. */
  sol(x: number, z: number, y: number): number {
    let h: number | null = null, g = 0; for (const b of this.pres(x, z)) { const [u, v] = enModele(b, x, z), m = this.M[b.m]; if (x > b.r.x0 - 0.12 && x < b.r.x1 + 0.12 && z > b.r.z0 - 0.12 && z < b.r.z1 + 0.12) { h = solDe(m, u, v, y); if (h !== null) return h; } if (m.balcons.length && y > 1.5) { const q = balconDe(m, u, v, y); if (q !== null) return q; } if (m.tas.length) g = Math.max(g, hTas(m.tas, u, v)); }
    for (const t of this.T.get(this.cle(Math.floor(x / 20), Math.floor(z / 20))) ?? []) if (Math.hypot(x - t[0], z - t[1]) < t[2] * 1.06) g = Math.max(g, hTas([t], x, z)); return Math.max(this.nu(x, z), g > 0.025 ? g - 0.02 : -9);
  }
  /** Parapets du canal et bord de la ville. */
  bords(): Boite[] { const c = this.V.canal, l = c.l - c.t, O: Boite[] = []; for (const s of [-1, 1]) { let a = c.a; const B = this.Z.filter(z => z.S.some(q => q[0] < c.c && q[1] > c.c)).map(z => [z.c - z.l, z.c + z.l]).sort((p, q) => p[0] - q[0]); for (const [p, q] of [...B, [c.b, c.b]]) { if (p - a > 0.5) O.push(s < 0 ? { x0: c.c - l - 0.1, x1: c.c - l + 0.3, z0: a, z1: p, h: 1.1 } : { x0: c.c + l - 0.3, x1: c.c + l + 0.1, z0: a, z1: p, h: 1.1 }); a = Math.max(a, q); } } for (const z of this.Z) if (z.k !== 'voie' && z.S.some(q => q[0] < c.c && q[1] > c.c)) for (const s of [-1, 1]) O.push({ x0: c.c - l, x1: c.c + l, z0: z.c + s * z.l - 0.1, z1: z.c + s * z.l + 0.1, h: 1.1 }); return O; }
  /** Tout le sol en un maillage. */
  maillage(): THREE.BufferGeometry {
    const P: number[] = [], N: number[] = [], U: number[] = [], A: number[] = [], Ma: number[] = [], I: number[] = [], BI: Vec3 = [0.105, 0.102, 0.098], BI2: Vec3 = [0.098, 0.102, 0.098], TR: Vec3 = [0.42, 0.41, 0.385], BO: Vec3 = [0.38, 0.37, 0.35], V = this.V;
    const quad = (o: Vec3, eu: Vec3, ev: Vec3, n: Vec3, m: Mat, c: Vec3, uv: [number, number, number, number] = [0, 0, 1, 1]) => { const b = P.length / 3; for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(o[0] + eu[0] * i + ev[0] * j, o[1] + eu[1] * i + ev[1] * j, o[2] + eu[2] * i + ev[2] * j); N.push(...n); U.push(uv[0] + (uv[2] - uv[0]) * i, uv[1] + (uv[3] - uv[1]) * j); A.push(...c); Ma.push(m); } const s = (eu[1] * ev[2] - eu[2] * ev[1]) * n[0] + (eu[2] * ev[0] - eu[0] * ev[2]) * n[1] + (eu[0] * ev[1] - eu[1] * ev[0]) * n[2]; if (s > 0) I.push(b, b + 1, b + 2, b, b + 2, b + 3); else I.push(b, b + 2, b + 1, b, b + 3, b + 2); };
    const plat = (x0: number, z0: number, x1: number, z1: number, y: number, m: Mat, c: Vec3, uv?: [number, number, number, number]) => { if (x1 - x0 > 0.01 && z1 - z0 > 0.01) quad([x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, 1, 0], m, c, uv); }, bord = (axe: 'x' | 'z', c: number, s: number, a: number, b: number, y0: number, y1: number, m = Mat.BetonBrut, col = BO) => { if (b - a > 0.01) quad(axe === 'x' ? [a, y0, c] : [c, y0, a], axe === 'x' ? [b - a, 0, 0] : [0, 0, b - a], [0, y1 - y0, 0], axe === 'x' ? [0, 0, s] : [s, 0, 0], m, col); };
    // Cours
    const SOL: Record<Ilot['q'], [Mat, Vec3]> = { centre: [Mat.Trottoir, [0.33, 0.32, 0.30]], faubourg: [Mat.Pelouse, [0.125, 0.19, 0.05]], pavillons: [Mat.Pelouse, [0.125, 0.19, 0.05]], cite: [Mat.Bitume, [0.105, 0.112, 0.105]], industrie: [Mat.Bitume, [0.095, 0.10, 0.095]], bureaux: [Mat.Dalles, [0.34, 0.34, 0.32]], parc: [Mat.Pelouse, [0.125, 0.19, 0.05]], lieu: [Mat.Pelouse, [0.125, 0.19, 0.05]] };
    for (const i of V.ilots) { const [m, c] = SOL[i.q]; plat(i.x0, i.z0, i.x1, i.z1, COUR, m, c); bord('x', i.z0, 1, i.x0, i.x1, COUR, TROT); bord('x', i.z1, -1, i.x0, i.x1, COUR, TROT); bord('z', i.x0, 1, i.z0, i.z1, COUR, TROT); bord('z', i.x1, -1, i.z0, i.z1, COUR, TROT); }
    // Le reste par cases : on découpe les rues aux cotes utiles et on lit la nature du milieu de chaque case
    const coupe = (L: Ligne[]): number[] => [...new Set(L.flatMap(q => [q.c - q.l, q.c - q.l + q.t, q.c + q.l - q.t, q.c + q.l]))].sort((a, b) => a - b), CX = coupe(this.X), CZ = coupe(this.Z);
    for (let i = 0; i < CX.length - 1; i++) for (let j = 0; j < CZ.length - 1; j++) { const x0 = CX[i], x1 = CX[i + 1], z0 = CZ[j], z1 = CZ[j + 1], xm = (x0 + x1) / 2, zm = (z0 + z1) / 2, k = this.nature(xm, zm); if (k === 'cour') continue; const a = this.ligne(this.X, xm), b = this.ligne(this.Z, zm), sa = a?.S.some(s => zm >= s[0] && zm <= s[1]), sb = b?.S.some(s => xm >= s[0] && xm <= s[1]);
      if (k === 'route') { if (sa && sb || !sa && !sb) plat(x0, z0, x1, z1, ROUTE, Mat.Bitume, BI2); else if (sa) plat(x0, z0, x1, z1, ROUTE, Mat.Bitume, BI, [0, z0, 6, z1]); else { const q = P.length / 3; plat(x0, z0, x1, z1, ROUTE, Mat.Bitume, BI); if (P.length / 3 > q) for (let v = 0; v < 4; v++) { U[(q + v) * 2] = [0, 0, 6, 6][v]; U[(q + v) * 2 + 1] = [x0, x1, x1, x0][v]; } } }
      else if (k === 'trottoir') { plat(x0, z0, x1, z1, TROT, Mat.Trottoir, TR); for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const xx = dx < 0 ? x0 : dx > 0 ? x1 : xm, zz = dz < 0 ? z0 : dz > 0 ? z1 : zm, v = this.nature(xx + dx * 0.05, zz + dz * 0.05); if (v === 'route' || v === 'voie') { if (dx) bord('z', xx, dx, z0, z1, ROUTE, TROT); else bord('x', zz, dz, x0, x1, ROUTE, TROT); } else if (v === 'eau') { if (dx) bord('z', xx, dx, z0, z1, EAU - 0.5, TROT, Mat.Brique, [0.30, 0.27, 0.24]); else bord('x', zz, dz, x0, x1, -0.9, TROT); } } }
      else if (k === 'voie') plat(x0, z0, x1, z1, BALLAST, Mat.Gravats, [0.24, 0.22, 0.20]); if ((k === 'route' || k === 'voie') && b && a?.k === 'canal') for (const [zz, s] of [[z0, -1], [z1, 1]] as const) bord('x', zz, s, x0, x1, -0.9, ROUTE); }
    const c = V.canal, l = c.l - c.t; plat(c.c - l, c.a, c.c + l, c.b, EAU, Mat.Vitre, [0.03, 0.04, 0.035]); plat(-900, -900, 900, 900, -0.35, Mat.Pelouse, [0.125, 0.19, 0.05]); const n = P.length / 3; for (let v = n - 4; v < n; v++) P[v * 3 + 1] = -3.2; for (const s of [-1, 1]) { bord('x', s * (HORS + 30), -s, -900, 900, -3, 14, Mat.Gravats, [0.12, 0.11, 0.10]); bord('z', s * (HORS + 30), -s, -900, 900, -3, 14, Mat.Gravats, [0.12, 0.11, 0.10]); }
    const G = new THREE.BufferGeometry(), f = (k: string, A0: number[], s: number) => G.setAttribute(k, new THREE.BufferAttribute(new Float32Array(A0), s)); f('position', P, 3); f('normal', N, 3); f('uv', U, 2); f('aAlbedo', A, 3); f('aMat', Ma, 1); G.setAttribute('lmUV', new THREE.BufferAttribute(new Float32Array(n * 2).fill(-1), 2)); { const q = new Float32Array(n * 2); for (let i = 0; i < n; i++) q[i * 2 + 1] = -1; G.setAttribute('aLieu', new THREE.BufferAttribute(q, 2)); } G.setIndex(I); return G;
  }
}
