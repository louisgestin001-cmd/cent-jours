// Un monde = décor + lumière cuite + sondes. Chargé une fois, activé à volonté.
import * as THREE from 'three';
import type { BakedGI, StaticScene, Vec3 } from '../core/types.ts';
import { gunzip, lightmapTexture, parseLGI, ProbeField } from '../engine/GI.ts';
import { material } from '../engine/Globals.ts';
import { LEGER } from '../engine/Leger.ts';
import type { Renderer } from '../engine/Renderer.ts';
import { applyLight, lightAt, type KeyBlend } from '../engine/Sun.ts';
import { ENV_FS, ENV_VS } from '../shaders/surfaces.ts';
export interface MondeDef {
  dehors: boolean; exposition: number; densite: number; voile: number; /** rayon et profondeur de la carte d'ombre, qui suit le joueur */ ombre: { rayon: number; profondeur: number };
  /** sous terre : lumière du haut ajoutée au direct, et ses ronds */ dessus?: { dir: Vec3; E: Vec3; plafond: number; ronds: [number, number, number, number][];
  /** plafonniers d'une maison à étages : x, z, rayon, force, niveau ; les plus proches éclairent, sous le plafond du niveau */ lampes?: [number, number, number, number, number][]; niveaux?: { y: number; h: number }[] };
}
/** Rendu léger : le décor en blocs de quelques mètres. La carte saute ceux qu'on ne voit pas et dessine les plus proches d'abord, donc ne calcule presque rien pour rien. */
function quartiers(geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh[] {
  const P = geo.getAttribute('position').array as Float32Array, I = geo.index!.array, B = new Map<string, number[]>(); for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, k = `${Math.floor((P[a] + P[b] + P[c]) / 3 / 5)},${Math.floor(((P[a + 1] + P[b + 1] + P[c + 1]) / 3 + 0.15) / 2.9)},${Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / 5)}`; let q = B.get(k); if (!q) B.set(k, q = []); q.push(I[t], I[t + 1], I[t + 2]); }
  return [...B.values()].map(q => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(q); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const i of q) b.expandByPoint(v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); return new THREE.Mesh(g, mat); });
}
export class Monde {
  readonly fixe = new THREE.Group(); readonly mobile = new THREE.Group(); private lm: THREE.Texture; private champs: ProbeField[]; private fin = -1; cle!: KeyBlend; heure = 0; /** force des plafonniers sous terre, 0 à 1 */ courant = 1;
  private constructor(readonly def: MondeDef, readonly scene: StaticScene, private gi: BakedGI, private R: Renderer) { this.lm = lightmapTexture(gi); this.champs = scene.probes.map(p => new ProbeField(p)); }
  static async charger(def: MondeDef, construire: () => StaticScene, octets: ArrayBuffer, R: Renderer): Promise<Monde> {
    const gi = parseLGI(await gunzip(octets)), s = construire(), geo = new THREE.BufferGeometry(), at = (k: string, a: Float32Array, n: number) => geo.setAttribute(k, new THREE.BufferAttribute(a, n));
    if (gi.size !== s.lightmapSize || gi.keys !== s.keys.length || gi.probes.some((p, i) => p.length !== s.probes[i].dims[0] * s.probes[i].dims[1] * s.probes[i].dims[2] * 12 * gi.keys)) throw new Error('la lumière cuite ne correspond plus au décor : relancer npm run cuire');
    at('position', s.positions, 3); at('normal', s.normals, 3); at('uv', s.uv, 2); at('lmUV', s.lmUV, 2); at('aMat', s.mat, 1); at('aAlbedo', s.albedo, 3); at('aLieu', s.lieu, 2); geo.setIndex(new THREE.BufferAttribute(s.index, 1));
    const w = new Monde(def, s, gi, R), mat = material(R.g, ENV_VS, ENV_FS); if (LEGER) for (const m of quartiers(geo, mat)) w.fixe.add(m); else { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; w.fixe.add(m); } return w;
  }
  entrer(): void {
    const { R, def } = this, g = R.g; g.uVille.value = 0; g.uBatIci.value = -1; R.still.add(this.fixe); R.moving.add(this.mobile); g.uLightmap.value = this.lm; this.champs[0].bind(g, false); this.fin = -1; g.uProbe2A.value.set(1e6, 1e6, 1e6); g.uProbe2Z.value.set(-1e6, -1e6, -1e6); this.champs[Math.min(1, this.champs.length - 1)].bind(g, true); if (this.champs.length === 1) g.uProbe2A.value.set(1e6, 1e6, 1e6);
    R.ambiance = this.ambiance; R.cote = def.dehors ? 1 : 0; g.uHaze.value = def.voile; R.density = def.densite; R.exposure = def.exposition; R.shadows.area.radius = def.ombre.rayon; R.shadows.area.depth = def.ombre.profondeur; g.uPlafond.value = def.dessus?.plafond ?? 1e6;
    g.uPlafonniers.value.forEach((p, i) => { const r = def.dessus?.ronds[i]; if (r) p.set(...r); else p.set(0, 0, 0, 0); }); R.shadows.invalidate(); R.resetExposure();
  }
  /** Lumière moyenne à un endroit, tous côtés confondus : de quoi régler l'œil sans mesurer l'image. Renvoie 1 dehors, 0 sous un toit. */
  private ambiance = (p: THREE.Vector3, o: THREE.Vector3): number => { let c = this.champs[0]; for (let i = 1; i < this.champs.length; i++) { const [a, b] = this.champs[i].spec.box; if (p.x > a[0] && p.y > a[1] && p.z > a[2] && p.x < b[0] && p.y < b[1] && p.z < b[2]) c = this.champs[i]; } const s = c.spec, k = (v: number, e: number) => Math.max(0, Math.min(s.dims[e] - 1, Math.round((v - s.origin[e]) / s.cell[e]))), q = ((k(p.z, 2) * s.dims[1] + k(p.y, 1)) * s.dims[0] + k(p.x, 0)) * 12, C = c.current; o.set(C[q], C[q + 4], C[q + 8]).multiplyScalar(0.282095); return this.def.dehors ? 1 : 0; };
  quitter(): void { this.R.still.remove(this.fixe); this.R.moving.remove(this.mobile); }
  /** Éclaire le monde à l'instant h (0 : première clé, 1 : deuxième...). */
  eclairer(h: number): void { this.heure = h; const b = this.cle = lightAt(this.scene.keys, h); applyLight(this.R.g, b); this.champs.forEach((c, i) => c.melanger(this.gi.probes[i], b.i, b.j, b.t)); this.dessus(); this.R.shadows.invalidate(); }
  dessus(): void { const d = this.def.dessus, g = this.R.g; if (!d) return; g.uSunDir.value.set(...d.dir).normalize(); g.uSunE.value.set(...d.E).multiplyScalar(this.courant); g.uSunRadius.value = 0.05; }
  /** Dans une maison, seules les lampes voisines découpent leur rond, à l'étage où l'on est. */
  private etage = -1; private plafonniers(p: THREE.Vector3): void { const L = this.def.dessus?.lampes, N = this.def.dessus?.niveaux; if (!L || !N) return; let n = 0; for (let i = 1; i < N.length; i++) if (p.y > N[i].y + 0.5) n = i; const g = this.R.g, q = L.filter(l => l[4] === n).map(l => ({ l, d: Math.hypot(l[0] - p.x, l[1] - p.z) })).sort((a, b) => a.d - b.d); g.uPlafonniers.value.forEach((v, i) => { const o = q[i], w = o ? o.l[3] * Math.max(0, Math.min(1, (11 - o.d) / 3)) : 0; if (w > 0) v.set(o.l[0], o.l[1], o.l[2], w); else v.set(0, 0, 0, i ? 0 : 1e-4); }); g.uPlafond.value = N[n].y + N[n].h - 0.03; if (n !== this.etage) { this.etage = n; this.R.shadows.invalidate(); } }
  /** Grille fine du bâtiment le plus proche de la caméra, et carte d'ombre recentrée. */
  suivre(p: THREE.Vector3): void {
    this.plafonniers(p);
    let q = -1, m = 9; for (let i = 1; i < this.champs.length; i++) { const [a, b] = this.champs[i].spec.box, d = Math.hypot(Math.max(a[0] - p.x, 0, p.x - b[0]), Math.max(a[2] - p.z, 0, p.z - b[2])) + (i === this.fin ? -1 : 0); if (d < m) { m = d; q = i; } } if (q > 0 && q !== this.fin) { this.fin = q; this.champs[q].bind(this.R.g, true); }
    const a = this.R.shadows.area; if (Math.hypot(a.center.x - p.x, a.center.z - p.z) > a.radius * 0.22) { a.center.set(p.x, 1, p.z); this.R.shadows.invalidate(); }
  }
}
