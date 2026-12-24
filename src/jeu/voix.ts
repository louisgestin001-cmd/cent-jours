// Les voix enregistrées. Le jeu affiche ses textes comme avant ; ici, on retrouve dans chaque texte les morceaux enregistrés, dans l'ordre,
// et on les joue avec la bonne voix, au bon endroit. Un texte sans enregistrement reste muet : le jeu retombe alors sur ses syllabes.
import type { P3, Sons } from './sons.ts';
import { uni, VOIX } from './diction.ts';
/** texte affiché, voix, fichier, durée, 1 : simple remarque */
type Ligne = [string, string, string, number, number];
interface Morceau { v: string; f: string; d: number; /** jusqu'où le texte est dit, 0 à 1 */ k: number }
export interface Options { /** d'où parle le personnage ; le narrateur, lui, est dans la tête */ ou?: P3 | null; effet?: string; /** attendre avant de commencer, s */ delai?: number }
interface Encours { M: Morceau[]; o: Options; i: number; t0: number; joue: { stop: () => void; bouger: (p: P3) => void } | null; mort: boolean; fin: () => void; fini: Promise<void> }
/** Variantes chiffrées, enregistrées sans leur nombre. */
import SANS from '../../voix/sans-nombre.json';
const LISSE = (SANS as [string, string][]).map(([a, b]) => [new RegExp(a, 'g'), b] as const);
export class Diction {
  private debut = new Map<string, Ligne[]>(); private cle = new Map<string, Ligne>(); private chiffres: Record<string, [string, number][]> = {}; private tampons = new Map<string, Promise<AudioBuffer | null>>(); private cours: Encours | null = null; active = true; prete = false; private dites = new Map<string, number>();
  /** la voix du moment, pour animer un visage */ qui = '';
  constructor(private sons: Sons, private lire: (f: string) => Promise<ArrayBuffer>) {}
  async charger(): Promise<void> { try { const m = JSON.parse(new TextDecoder().decode(await this.lire('voix/manifeste.json'))) as { R: Ligne[]; C: Record<string, [string, number][]> }; for (const l of m.R) { if (l[0].startsWith('#')) { this.cle.set(l[0], l); continue; } const k = l[0].slice(0, 6), L = this.debut.get(k); if (L) L.push(l); else this.debut.set(k, [l]); } for (const L of this.debut.values()) L.sort((a, b) => b[0].length - a[0].length); this.chiffres = m.C ?? {}; this.prete = m.R.length > 0; } catch { /* pas de voix : le jeu reste jouable */ } }
  /** Retrouve les enregistrements d'un texte. À chaque endroit, le plus long l'emporte. */
  decouper(brut: string): { M: Morceau[]; note: boolean } { let t = uni(brut); for (const [a, b] of LISSE) t = t.replace(a, b); const M: Morceau[] = []; let v = '', note = true; for (let i = 0; i < t.length;) { const l = this.debut.get(t.slice(i, i + 6))?.find(q => t.startsWith(q[0], i)); if (l) { i += l[0].length; v = l[1]; if (!l[4]) note = false; M.push({ v, f: l[2], d: l[3], k: i / t.length }); continue; } const c = t.charCodeAt(i) - 48, D = this.chiffres[v]; if (c >= 0 && c < 10 && D && M.length && (v !== 'narrateur' || t.includes('chiffres'))) { M.push({ v, f: D[c][0], d: D[c][1], k: (i + 1) / t.length }); i++; continue; } i++; } return { M, note }; }
  private tampon(f: string): Promise<AudioBuffer | null> { let p = this.tampons.get(f); if (p) { this.tampons.delete(f); this.tampons.set(f, p); return p; } p = this.lire(`voix/${f}.opus`).then(b => this.sons.decoder(b), () => null).catch(() => null); this.tampons.set(f, p); if (this.tampons.size > 60) this.tampons.delete(this.tampons.keys().next().value!); return p; }
  /** Prépare un texte qu'on va dire bientôt. */
  preparer(t: string): void { if (this.active && this.sons.heure) for (const m of this.decouper(t).M) void this.tampon(m.f); }
  get parle(): boolean { return !!this.cours; } /** ce qui se dit n'est qu'une remarque, qu'on peut couper */ enRemarque = false; /** Part du texte en cours déjà dite, 0 à 1. */
  get avance(): number { const c = this.cours; if (!c) return 1; const m = c.M[c.i], a = c.i ? c.M[c.i - 1].k : 0; if (!m || !c.t0) return a; return a + (m.k - a) * Math.min(1, Math.max(0, (this.sons.heure - c.t0) / m.d)); }
  /** Dit un texte. Coupe ce qui se disait. Renvoie faux s'il n'est pas enregistré. */
  dire(texte: string, o: Options = {}): boolean { this.taire(); if (!this.active || !this.prete || !this.sons.heure) return false; const { M } = this.decouper(texte); if (!M.length) return false; let fin = () => {}; const fini = new Promise<void>(r => { fin = r; }), c: Encours = { M, o, i: 0, t0: 0, joue: null, mort: false, fin, fini }; this.cours = c; this.enRemarque = false; this.sons.baisser(1); void this.suite(c); return true; }
  private async suite(c: Encours): Promise<void> {
    if (c.o.delai) await new Promise(r => setTimeout(r, c.o.delai! * 1000)); for (; c.i < c.M.length && !c.mort; c.i++) { const m = c.M[c.i], b = await this.tampon(m.f); if (c.mort) break; if (c.M[c.i + 1]) void this.tampon(c.M[c.i + 1].f); if (!b) continue; const V = VOIX[m.v], conteur = m.v === 'narrateur', t = this.sons.heure + 0.03; this.qui = m.v; c.t0 = t; c.joue = this.sons.parole(b, t, conteur ? null : c.o.ou ?? null, conteur ? '' : c.o.effet ?? V?.effet ?? '', conteur ? 0.95 : 1.15); const fin = performance.now() + (b.duration + (c.M[c.i + 1]?.v === m.v ? 0.16 : 0.30)) * 1000; while (!c.mort && performance.now() < fin) await new Promise(r => setTimeout(r, 40)); }
    if (this.cours === c) { this.cours = null; this.qui = ''; this.sons.baisser(0); } c.fin();
  }
  /** Déplace la source : le personnage a bougé. */
  suivre(p: P3): void { const c = this.cours; if (c?.o.ou) { c.o.ou = p; c.joue?.bouger(p); } }
  taire(): void { const c = this.cours; if (!c) return; c.mort = true; c.joue?.stop(); this.cours = null; this.qui = ''; this.sons.baisser(0); }
  /** Attend la fin de ce qui se dit. */
  finie(max = 30): Promise<void> { const c = this.cours; return c ? Promise.race([c.fini, new Promise<void>(r => setTimeout(r, max * 1000))]) : Promise.resolve(); }
  /** Une remarque : seulement si personne ne parle, et pas deux fois la même en deux minutes. */
  remarque(t: string): void { if (this.parle || !this.prete) return; const { M } = this.decouper(t); if (!M.length) return; const u = uni(t), n = performance.now(); if (n - (this.dites.get(u) ?? -1e9) < 120000) return; this.dites.set(u, n); if (this.dire(t)) this.enRemarque = true; }
  /** Un nom de lieu, une phrase : passe devant une remarque, jamais devant un dialogue. */
  annoncer(t: string): void { if ((!this.parle || this.enRemarque) && this.dire(t)) this.enRemarque = true; }
  /** Une réplique jetée en passant : elle ne coupe personne et ne baisse rien. */
  crier(texte: string, ou: P3 | null, effet?: string, force = 1, variante = 0): boolean { if (!this.active || !this.prete || !this.sons.heure) return false; const l = this.cle.get(`${variante ? '##' : '#'}${uni(texte)}`) ?? this.cle.get(`#${uni(texte)}`); if (!l) return false; void this.tampon(l[2]).then(b => { if (b && this.active) this.sons.parole(b, this.sons.heure + 0.02, ou, effet ?? VOIX[l[1]]?.effet ?? '', force); }); return true; }
}
