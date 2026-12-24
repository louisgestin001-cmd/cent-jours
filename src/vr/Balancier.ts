// Marcher en balançant les bras. Deux mains qui vont et viennent l'une contre l'autre font avancer ; plus c'est ample et rapide, plus on va vite.
// Une seule main qui bouge (prendre, viser, montrer), ou deux mains qui bougent ensemble (porter, frapper), ne font pas bouger d'un pas.
interface V3 { x: number; y: number; z: number }
/** Tout ce qui se règle. */
export const BRAS = { /** m/s de main sous lesquels on reste sur place */ seuil: 0.22, /** m/s de marche par m/s de main */ gain: 3.2, max: 5, /** à quel point les mains doivent s'opposer, 0 à 1 */ oppose: 0.25, /** part de la main la moins active */ partage: 0.30 };
export class Balancier {
  /** allure voulue, m/s */ allure = 0; private pd = 0; private pg = 0; private c = 0; private arret = 0;
  /** `d`, `g` : vitesse de chaque main, ou null si elle est perdue ou levée ; (`sx`, `sz`) : devant soi. */
  maj(dt: number, d: V3 | null, g: V3 | null, sx: number, sz: number): number {
    // Le long du balancier : surtout d'avant en arrière, un peu de bas en haut (coudes pliés, les mains montent en avançant)
    const s = (v: V3 | null) => v ? 0.86 * (v.x * sx + v.z * sz) + 0.51 * v.y : 0, a = s(d), b = s(g), k = (v: number, vers: number, t: number) => v + (vers - v) * (1 - Math.exp(-dt / t));
    const immobile = Math.max(0.10, 0.22 * Math.sqrt((this.pd + this.pg) / 2)); this.arret = Math.abs(a) < immobile && Math.abs(b) < immobile ? this.arret + dt : 0; const vite = this.arret > 0.095 ? 0.05 : 0; this.pd = k(this.pd, a * a, vite || (a * a > this.pd ? 0.16 : 0.30)); this.pg = k(this.pg, b * b, vite || (b * b > this.pg ? 0.16 : 0.30)); this.c = k(this.c, a * b, vite || 0.24);
    const m = (this.pd + this.pg) / 2, force = Math.sqrt(m), ok = m > 1e-4 && -this.c / m > BRAS.oppose && Math.min(this.pd, this.pg) > BRAS.partage * BRAS.partage * Math.max(this.pd, this.pg) && !!d && !!g, v = ok ? Math.min(BRAS.max, Math.max(0, force - BRAS.seuil) * BRAS.gain) : 0; this.allure = k(this.allure, v, v > this.allure ? 0.10 : 0.13); if (this.allure < 0.12 && v === 0) this.allure = 0; return this.allure;
  }
  oublier(): void { this.allure = this.pd = this.pg = this.c = this.arret = 0; }
}
