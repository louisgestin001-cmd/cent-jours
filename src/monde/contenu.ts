// Ce qu'il y a dans un exemplaire : ses meubles secoués par l'explosion, ses débris, ses collisions. Calculé quand on s'approche, oublié
// quand on s'éloigne, toujours identique pour la même graine.
import * as THREE from 'three';
import { rng } from '../procedural/noise.ts';
import { hTas, reste } from './batir.ts';
import { meubler, porte, type Pose } from './meubler.ts';
import { solidesDe, solDe, type Modele } from './modele.ts';
import { TAILLE, type Boite } from './plans.ts';
import { vers, type Bati } from './tracer.ts';
/** Un paquet d'exemplaires d'un même objet : matrices bout à bout, et l'étage de chacun. */
export interface Paquet { k: string; m: Float32Array; e: Uint8Array; /** hors des murs : éclairé comme la rue */ d: boolean }
export interface Contenu { b: Bati; m: Modele; poses: Pose[]; meubles: Paquet[]; debris: Paquet[]; boites: Boite[] }
const Mt = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
/** Matrice d'un bâtiment. */
export const matriceDe = (b: Bati): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(b.q * Math.PI / 2).setPosition(b.x, 0, b.z);
export const enVille = (b: Bati, x: number, z: number): [number, number] => { const [u, v] = vers(b.q, x, z); return [b.x + u, b.z + v]; };
/** Point de la ville vers le repère du modèle. */
export const enModele = (b: Bati, x: number, z: number): [number, number] => vers((4 - b.q) % 4, x - b.x, z - b.z);
export const boiteEnVille = (b: Bati, o: Boite): Boite => { const [ax, az] = enVille(b, o.x0, o.z0), [cx, cz] = enVille(b, o.x1, o.z1); return { x0: Math.min(ax, cx), x1: Math.max(ax, cx), z0: Math.min(az, cz), z1: Math.max(az, cz), h: o.h, y0: o.y0 }; };
class Panier { private T = new Map<string, { m: number[]; e: number[] }>(); constructor(private B: THREE.Matrix4) {} met(k: string, x: number, y: number, z: number, ry: number, rx: number, rz: number, s: number | [number, number, number], e: number, d = false): void { const cle = d ? `${k}!` : k; let q = this.T.get(cle); if (!q) this.T.set(cle, q = { m: [], e: [] }); Mt.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? Sc.set(s, s, s) : Sc.set(...s)).premultiply(this.B); for (let i = 0; i < 16; i++) q.m.push(Mt.elements[i]); q.e.push(e); } fin(): Paquet[] { return [...this.T].map(([k, q]) => ({ k: k.endsWith('!') ? k.slice(0, -1) : k, m: new Float32Array(q.m), e: new Uint8Array(q.e), d: k.endsWith('!') })); } }
export function contenuDe(b: Bati, m: Modele): Contenu {
  const r = rng(b.gr), poses = meubler(m, rng(b.gr ^ 0x5bd1e995), b.ens).filter(q => porte(m, q.x, q.y, q.z)), B = matriceDe(b), F = new Panier(B), D = new Panier(B), [x0, z0, x1, z1] = m.boite, H = (x: number, z: number) => hTas(m.tas, x, z), boites: Boite[] = solidesDe(m, true).map(o => boiteEnVille(b, o));
  for (const q of poses) { const T = TAILLE[q.k], a = q.r * Math.PI / 2, t = r(), d = Math.min(9, ...m.impacts.map(i => Math.hypot(i[0] - q.x, i[1] - q.z) / i[2])), sol = q.n ? 0 : H(q.x, q.z), y = q.y + sol; let bloque = !T.mou;
    if (T.mou) F.met(q.k, q.x, y + 0.004, q.z, a + 0.15 * (r() - 0.5), 0, 0, 1, q.n);
    else if ((q.k === 'chaise' || q.k === 'plante' || q.k === 'lampadaire' || q.k === 'tabouret' || q.k === 'velo') && t < 0.72) { bloque = false; if (q.k === 'velo') F.met(q.k, q.x, y + 0.10, q.z, a + r(), 0, 1.42, 1, q.n); else F.met(q.k, q.x + (r() - 0.5) * 0.5, y + 0.20, q.z + (r() - 0.5) * 0.5, r() * 6.28, 0, Math.PI / 2 + (r() - 0.5) * 0.2, 1, q.n); }
    else if ((q.k === 'gondole' || q.k === 'etagere' || q.k === 'portant' || q.k === 'rayonnage') && t < 0.32) F.met(q.k, q.x, y, q.z, a, (t < 0.16 ? 1 : -1) * 0.20, 0.03, 1, q.n);
    else F.met(q.k, q.x, y - (sol > 0.1 ? 0.05 : 0), q.z, a + (r() - 0.5) * 0.12, (r() - 0.5) * 0.03, (r() - 0.5) * (d < 1.3 ? 0.12 : 0.02), 1, q.n);
    if (bloque) { const w = (q.r % 2 ? T.d : T.w) / 2, l = (q.r % 2 ? T.w : T.d) / 2; boites.push(boiteEnVille(b, { x0: q.x - w, x1: q.x + w, z0: q.z - l, z1: q.z + l, y0: q.y, h: q.y + T.h })); } }
  // Gravats : denses sur les tas, clairsemés ailleurs
  const jet = (x: number, y: number, z: number, e: number, t: number, s: number): void => { const p = (k: string, dy: number, ss = 1, plat = false) => D.met(k, x, y + dy, z, r() * 6.283, plat ? 0 : (r() - 0.5) * 0.9, plat ? 0 : (r() - 0.5) * 0.9, ss, e); if (t < 0.40) p('caillou', 0.005, s * 1.5); else if (t < 0.56) p('demi', 0.02); else if (t < 0.70) p('brique', 0.02); else if (t < 0.84) p('papier', 0.012, 1, true); else if (t < 0.92) p('planche', 0.015, 0.8, true); else p('beton', 0.03, 0.7); };
  for (const [a, c, R, h] of m.tas) { const n = Math.min(150, Math.round(R * R * 4.2 * (0.6 + 0.4 * Math.min(1.6, h)))); for (let i = 0; i < n; i++) { const an = r() * 6.283, d = Math.sqrt(r()) * R * 1.1, x = a + Math.cos(an) * d, z = c + Math.sin(an) * d, t = r(), y = H(x, z), s = 0.75 + r() * 0.5, hors = x < x0 || x > x1 || z < z0 || z > z1, p = (k: string, dy: number, ss = 1) => D.met(k, x, y + dy, z, r() * 6.283, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, ss, 0, hors); if (t < 0.34) p('brique', 0.02); else if (t < 0.52) p('demi', 0.02); else if (t < 0.66) p('beton', 0.05, s); else if (t < 0.71) p('bloc', 0.10, s); else if (t < 0.90) p('caillou', 0.01, s * 1.6); else if (t < 0.95) p('planche', 0.06); else if (t < 0.975) p('poutre', 0.12); else p('tuile', 0.02); }
    if (h > 0.7) for (let i = 0; i < Math.round(R * 0.6); i++) { const an = r() * 6.283, d = R * (0.2 + 0.5 * r()), x = a + Math.cos(an) * d, z = c + Math.sin(an) * d, dehors = x < x0 - 0.5 || x > x1 + 0.5 || z < z0 - 0.5 || z > z1 + 0.5; D.met(dehors && r() < 0.4 ? 'panneau' : 'dallette', x, H(x, z) + 0.18, z, r() * 6.283, (r() - 0.5) * 0.9, (r() - 0.5) * 0.8, 0.8 + r() * 0.5, 0, x < x0 || x > x1 || z < z0 || z > z1); } }
  m.niv.forEach((N, n) => { const A = (x1 - x0) * (z1 - z0), nb = Math.round(Math.min(150, A * (n ? 0.42 : 0.8))); for (let i = 0; i < nb; i++) { const x = x0 + 0.3 + r() * (x1 - x0 - 0.6), z = z0 + 0.3 + r() * (z1 - z0 - 0.6); if (n && !porte(m, x, N.y, z)) continue; jet(x, N.y + (n ? 0 : H(x, z)), z, n, r(), 0.7 + 0.6 * r()); }
    for (let i = 0; i < A / 26; i++) { const x = x0 + 0.5 + r() * (x1 - x0 - 1), z = z0 + 0.5 + r() * (z1 - z0 - 1), h = reste(m.impacts, m.HT, m.graine, x, z); if (h < N.y + N.h) continue; const e = 0.9, bord = Math.min(...[[e, 0], [-e, 0], [0, e], [0, -e]].map(([a, c]) => reste(m.impacts, m.HT, m.graine, x + a, z + c))) < N.y + N.h; if (r() < (bord ? 0.6 : 0.10)) D.met('cable', x, N.y + N.h, z, r() * 6.28, (r() - 0.5) * 0.5, 0, 0.6 + r() * 0.8, n); if (bord && r() < 0.4) D.met('lattis', x, N.y + N.h - 0.26 - r() * 0.2, z, r() * 6.28, 0.5 + r() * 0.5, (r() - 0.5) * 0.4, 1, n); } });
  return { b, m, poses, meubles: F.fin(), debris: D.fin(), boites };
}
export { solDe };
