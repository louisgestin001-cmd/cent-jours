// Architecture procédurale : tout le décor est un ensemble de carreaux paramétriques f(u,v).
// Un carreau = un rectangle de lightmap, donc aucun dépliage UV externe et des bords alignés sur les texels.
import type { LightKey, ProbeGridSpec, StaticScene, Vec3 } from '../core/types.ts';
import { Mat } from '../core/types.ts';
import { fbm3 } from './noise.ts';

export interface Patch {
  f: (u: number, v: number) => Vec3;
  nu: number; nv: number;
  mat: Mat; albedo: Vec3 | ((p: Vec3, n: Vec3) => Vec3);
  /** Direction approximative de la face visible, au centre du carreau. */
  facing: Vec3 | ((p: Vec3) => Vec3);
  density?: number;     // texels / m
  smooth?: boolean;     // normales analytiques (surfaces courbes)
  /** Panache de suie : axe x, axe z, altitude du linteau, demi-largeur, longueur. */ suie?: [number, number, number, number, number];
  /** Altitude du plancher et numéro de la pièce : la plinthe et les teintes en dépendent. */ lieu?: [number, number]; /** Se voit de la rue. */ ext?: boolean;
}
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class PatchBuilder {
  readonly patches: Patch[] = [];
  add(p: Patch): this { this.patches.push(p); return this; }
  quad(o: Vec3, eu: Vec3, ev: Vec3, facing: Vec3, mat: Mat, albedo: Vec3, density?: number): this {
    return this.add({ f: (u, v) => [o[0] + eu[0] * u + ev[0] * v, o[1] + eu[1] * u + ev[1] * v, o[2] + eu[2] * u + ev[2] * v],
      nu: Math.max(1, Math.ceil(len(eu) / 3)), nv: Math.max(1, Math.ceil(len(ev) / 3)), facing, mat, albedo, density });
  }
  box(lo: Vec3, hi: Vec3, mat: Mat, albedo: Vec3, faces = 'xXyYzZ'): this {
    const [a, b, c] = lo, [A, B, C] = hi, dx: Vec3 = [A - a, 0, 0], dy: Vec3 = [0, B - b, 0], dz: Vec3 = [0, 0, C - c];
    if (faces.includes('x')) this.quad([a, b, c], dz, dy, [-1, 0, 0], mat, albedo);
    if (faces.includes('X')) this.quad([A, b, c], dz, dy, [1, 0, 0], mat, albedo);
    if (faces.includes('y')) this.quad([a, b, c], dx, dz, [0, -1, 0], mat, albedo);
    if (faces.includes('Y')) this.quad([a, B, c], dx, dz, [0, 1, 0], mat, albedo);
    if (faces.includes('z')) this.quad([a, b, c], dx, dy, [0, 0, -1], mat, albedo);
    if (faces.includes('Z')) this.quad([a, b, C], dx, dy, [0, 0, 1], mat, albedo);
    return this;
  }
  /** Rocher : cube-sphère déplacé par bruit fractal, facettes érodées. */
  boulder(c: Vec3, r: Vec3, seed: number, albedo: Vec3, density = 24): this {
    const shape = (d: Vec3): Vec3 => {
      const n = 1 + 0.42 * fbm3(d[0] * 1.3 + seed, d[1] * 1.3, d[2] * 1.3 - seed, 3) + 0.1 * Math.abs(fbm3(d[0] * 4 - seed, d[1] * 4 + seed, d[2] * 4, 3));
      return [c[0] + d[0] * r[0] * n, c[1] + d[1] * r[1] * n, c[2] + d[2] * r[2] * n];
    };
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) this.add({
      f: (u, v) => {
        const p: Vec3 = [0, 0, 0]; p[ax] = s; p[(ax + 1) % 3] = Math.tan((u - 0.5) * Math.PI / 2); p[(ax + 2) % 3] = Math.tan((v - 0.5) * Math.PI / 2);
        const l = len(p); return shape([p[0] / l, p[1] / l, p[2] / l]);
      }, nu: 14, nv: 14, mat: Mat.Gravats, albedo, density, smooth: true, facing: p => sub(p, c),
    });
    return this;
  }

  build(size: number, baseDensity: number, probes: ProbeGridSpec[], keys: LightKey[]): StaticScene {
    const rects = this.patches.map((p, id) => {
      let lu = 0, lv = 0; const N = 12;
      for (let j = 0; j <= 2; j++) { let a = 0, b = 0; for (let i = 0; i < N; i++) { a += len(sub(p.f((i + 1) / N, j / 2), p.f(i / N, j / 2))); b += len(sub(p.f(j / 2, (i + 1) / N), p.f(j / 2, i / N))); } lu = Math.max(lu, a); lv = Math.max(lv, b); }
      const d = p.density ?? baseDensity;
      return { id, lu, lv, w: Math.max(3, Math.round(lu * d) + 1), h: Math.max(3, Math.round(lv * d) + 1), x: 0, y: 0 };
    });
    // Rangement en étagères, marge de 2 texels.
    const pad = 2; let x = pad, y = pad, row = 0;
    for (const r of [...rects].sort((a, b) => b.h - a.h || b.w - a.w)) {
      if (r.w + 2 * pad > size) throw new Error(`carreau ${r.id} trop large (${r.w})`);
      if (x + r.w + pad > size) { x = pad; y += row + pad; row = 0; }
      r.x = x; r.y = y; x += r.w + pad; row = Math.max(row, r.h);
      if (y + r.h + pad > size) throw new Error(`atlas ${size}² plein : réduire la densité`);
    }
    return this.emettre(rects, size, probes, keys);
  }
  /** Sans lumière cuite : la carte de lumière est remplacée par le ciel (lmUV négatif). */
  brut(): StaticScene { return this.emettre(null, 0, [], []); }
  private emettre(rects: { lu: number; lv: number; w: number; h: number; x: number; y: number }[] | null, size: number, probes: ProbeGridSpec[], keys: LightKey[]): StaticScene {
    const P: number[] = [], N: number[] = [], L: number[] = [], U: number[] = [], M: number[] = [], A: number[] = [], I: number[] = [], C: number[] = [], Q: number[] = [], D: number[] = [], DI: number[] = [];
    this.patches.forEach((p, id) => {
      const o0 = p.f(0, 0), r = rects ? rects[id] : { lu: len(sub(p.f(1, 0), o0)), lv: len(sub(p.f(0, 1), o0)), w: 0, h: 0, x: 0, y: 0 }, base = P.length / 3, e = 1e-3, lieu = p.lieu ?? [0, -1]; D.push(base); DI.push(I.length);
      const nrm = (u: number, v: number): Vec3 => {
        const u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
        const n = cross(sub(p.f(u1, v), p.f(u0, v)), sub(p.f(u, v1), p.f(u, v0))), l = len(n) || 1; return [n[0] / l, n[1] / l, n[2] / l];
      };
      const mid = p.f(0.5, 0.5), want = typeof p.facing === 'function' ? p.facing(mid) : p.facing, n0 = nrm(0.5, 0.5), bon = Math.abs(dot(n0, want)) > 0.25 * len(want), wl = len(want), nm: Vec3 = bon ? n0 : [want[0] / wl, want[1] / wl, want[2] / wl], sg = dot(nm, want) < 0 ? -1 : 1;
      let sens = sg; if (!bon) { sens = 0; for (let i = 0; i < 24 && Math.abs(sens) < 1e-3; i++) { const q = nrm((i * 7 % 24 + 0.5) / 24, 0.5); sens = dot(q, want); } }
      for (let j = 0; j <= p.nv; j++) for (let i = 0; i <= p.nu; i++) {
        const u = i / p.nu, v = j / p.nv, q = p.f(u, v), n = p.smooth ? nrm(Math.min(0.998, Math.max(0.002, u)), Math.min(0.998, Math.max(0.002, v))) : nm;
        P.push(...q); N.push(n[0] * sg, n[1] * sg, n[2] * sg);
        if (rects) L.push((r.x + 0.5 + u * (r.w - 1)) / size, (r.y + 0.5 + v * (r.h - 1)) / size); else L.push(-1, -1); Q.push(lieu[0], lieu[1]);
        if (p.suie) { const [a, b, y, w, L] = p.suie; U.push(-1000 + (Math.abs(nm[0]) > 0.6 ? q[2] - b : q[0] - a) / w * 0.5, (q[1] - y) / L); } else U.push(u * r.lu, v * r.lv); M.push(p.mat); A.push(...(typeof p.albedo === 'function' ? p.albedo(q, [n[0] * sg, n[1] * sg, n[2] * sg]) : p.albedo));
      }
      for (let j = 0; j < p.nv; j++) for (let i = 0; i < p.nu; i++) {
        const a = base + j * (p.nu + 1) + i, b = a + 1, c = a + p.nu + 1, d = c + 1;
        if (sens > 0) I.push(a, b, d, a, d, c); else I.push(a, d, b, a, c, d);
        C.push(id, id);
      }
    });
    D.push(P.length / 3); DI.push(I.length); return { lieu: new Float32Array(Q), debut: new Uint32Array(D), debutI: new Uint32Array(DI), positions: new Float32Array(P), normals: new Float32Array(N), lmUV: new Float32Array(L), uv: new Float32Array(U), mat: new Float32Array(M), albedo: new Float32Array(A),
      index: new Uint32Array(I), triChart: new Uint32Array(C), lightmapSize: size, probes, keys };
  }
}
