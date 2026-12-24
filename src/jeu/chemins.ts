// Chemins des rôdeurs : A* sur une fenêtre de 90 m qui suit un joueur. La ville est trop grande pour une grille entière, alors la fenêtre
// se recalcule par bandes, quelques rangées par image, et ne remplace la précédente qu'une fois finie.
import * as THREE from 'three';
import type { Obstacles } from './joueur.ts';
const N = 150, C = 0.6, L = N * C;
export class Chemins {
  private b = new Uint8Array(N * N); private x0 = 1e9; private z0 = 1e9; private w = new Uint8Array(N * N); private wx = 0; private wz = 0; private j = -1; prete = false;
  /** Fait avancer le calcul autour de ce point. */
  suivre(o: Obstacles, x: number, z: number, lignes = 10): void {
    if (this.j < 0) { if (this.prete && Math.max(Math.abs(x - this.x0 - L / 2), Math.abs(z - this.z0 - L / 2)) < 14) return; this.wx = Math.round((x - L / 2) / C) * C; this.wz = Math.round((z - L / 2) / C) * C; this.j = 0; }
    for (let k = 0; k < lignes && this.j < N; k++, this.j++) for (let i = 0; i < N; i++) this.w[this.j * N + i] = o.bloque(this.wx + (i + 0.5) * C, this.wz + (this.j + 0.5) * C, 0.34) ? 1 : 0;
    if (this.j >= N) { [this.b, this.w] = [this.w, this.b]; this.x0 = this.wx; this.z0 = this.wz; this.j = -1; this.prete = true; }
  }
  oublier(): void { this.prete = false; this.j = -1; }
  contient(x: number, z: number): boolean { return this.prete && x > this.x0 + 1 && z > this.z0 + 1 && x < this.x0 + L - 1 && z < this.z0 + L - 1; }
  private libre(i: number): number { if (!this.b[i]) return i; for (let r = 1; r < 5; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { const q = i + dj * N + di; if (q >= 0 && q < this.b.length && !this.b[q]) return q; } return i; }
  trouver(ax: number, az: number, bx: number, bz: number, max = 9000): THREE.Vector2[] {
    const n = N, K = (x: number, z: number) => this.libre(Math.max(0, Math.min(n - 1, Math.floor((z - this.z0) / C))) * n + Math.max(0, Math.min(n - 1, Math.floor((x - this.x0) / C)))), s = K(ax, az), g = K(bx, bz), G = new Map<number, number>([[s, 0]]), D = new Map<number, number>(), H: [number, number][] = [[0, s]], h = (q: number) => Math.hypot(q % n - g % n, Math.floor(q / n) - Math.floor(g / n)); let it = 0, proche = s, hp = h(s);
    const push = (f: number, q: number) => { H.push([f, q]); let i = H.length - 1; while (i) { const p = i - 1 >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const t = H[0], l = H.pop()!; if (H.length) { H[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < H.length && H[a][0] < H[m][0]) m = a; if (b < H.length && H[b][0] < H[m][0]) m = b; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return t; };
    while (H.length && it++ < max) { const [, q] = pop(); if (q === g) { proche = q; break; } const d0 = G.get(q)!, x = q % n, z = Math.floor(q / n), e = h(q); if (e < hp) { hp = e; proche = q; } for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= n || Z >= n) continue; const w = Z * n + X; if (this.b[w] || (dx && dz && (this.b[z * n + X] || this.b[Z * n + x]))) continue; const d = d0 + (dx && dz ? 1.414 : 1); if (d < (G.get(w) ?? 1e9)) { G.set(w, d); D.set(w, q); push(d + h(w), w); } } }
    const R: THREE.Vector2[] = []; let q: number | undefined = proche; while (q !== undefined && q !== s) { R.push(new THREE.Vector2(this.x0 + (q % n + 0.5) * C, this.z0 + (Math.floor(q / n) + 0.5) * C)); q = D.get(q); } return R.reverse();
  }
}
