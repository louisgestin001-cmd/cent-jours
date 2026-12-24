// Deux joueurs, une partie. Chacun diffuse son état ; les messages importants sont numérotés et répétés jusqu'à accusé de réception.
// Chemins possibles : une partie à code (ligne.ts), le salon d'une page publiée sur claude.ai, deux onglets du même navigateur, ou une liaison directe
// par code d'invitation à recopier, en secours.
export interface Paquet { /** émetteur */ i: string; n: string; r: 'h' | 'i'; /** code de la partie */ c: string; /** place libre */ l: number; /** jour en cours, 0 : pas commencé */ j: number; /** jeton durable du joueur */ g: string; /** destinataire */ v: string; s?: unknown; m?: [number, string][]; a: number; k: number }
export interface Canal { genre: 'salon' | 'onglets' | 'direct' | 'code'; poste(p: Paquet): void; recu: (p: Paquet) => void; fermer(): void }
const txt = (x: unknown, n: number): string => typeof x === 'string' ? x.slice(0, n) : '', num = (x: unknown): number => typeof x === 'number' && Number.isFinite(x) ? x : 0;
/** Rien de ce qui arrive n'est cru sur parole : tout est reconstruit champ par champ. */
export function lirePaquet(x: unknown): Paquet | null {
  if (!x || typeof x !== 'object') return null; const p = x as Record<string, unknown>, i = txt(p.i, 16), r = p.r === 'h' ? 'h' : p.r === 'i' ? 'i' : null; if (!i || !r) return null;
  const m = Array.isArray(p.m) ? p.m.filter((q): q is [number, string] => Array.isArray(q) && typeof q[0] === 'number' && typeof q[1] === 'string').slice(0, 40) : []; return { i, n: txt(p.n, 18) || 'Quelqu’un', r, c: txt(p.c, 8), l: num(p.l), j: num(p.j), g: txt(p.g, 24), v: txt(p.v, 16), s: p.s, m, a: num(p.a), k: num(p.k) };
}
interface Pair { presence?: { cj?: unknown }; sameTab: boolean }
interface Salon { presence(p: Record<string, unknown>): Promise<void>; peers(): readonly Pair[]; onPeers(f: (c: { joined: readonly Pair[]; updated: readonly Pair[] }) => void, e?: () => void): () => void }
/** Le salon de la page publiée sur claude.ai : toutes les personnes invitées qui l'ont ouverte. */
export async function canalSalon(): Promise<Canal | null> {
  const cl = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude; if (!cl?.use) return null; let room: Salon | null = null; try { room = await cl.use('room') as Salon | null; } catch { return null; } if (!room) return null;
  const R = room, c: Canal = { genre: 'salon', recu: () => {}, poste: p => { R.presence({ cj: p }).catch(() => {}); }, fermer: () => { stop(); R.presence({ cj: null }).catch(() => {}); } }; const stop = R.onPeers(({ joined, updated }) => { for (const q of [...joined, ...updated]) { if (q.sameTab) continue; const p = lirePaquet(q.presence?.cj); if (p) c.recu(p); } }, () => {}); return c;
}
/** Deux fenêtres du même navigateur. */
export function canalOnglets(): Canal | null { if (typeof BroadcastChannel === 'undefined') return null; try { const b = new BroadcastChannel('cent-jours'), c: Canal = { genre: 'onglets', recu: () => {}, poste: p => b.postMessage(p), fermer: () => b.close() }; b.onmessage = e => { const p = lirePaquet(e.data); if (p) c.recu(p); }; return c; } catch { return null; } }
// ---- liaison directe, par code d'invitation
const serrer = async (s: string): Promise<string> => { const b = new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const ouvrir = async (s: string): Promise<string> => { const t = atob(s.trim().replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/')), b = Uint8Array.from(t, x => x.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const complete = (pc: RTCPeerConnection): Promise<void> => new Promise(r => { if (pc.iceGatheringState === 'complete') { r(); return; } const t = setTimeout(r, 3500); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } }); });
const surFil = (pc: RTCPeerConnection, d: RTCDataChannel): Promise<Canal> => new Promise((res, rej) => { const c: Canal = { genre: 'direct', recu: () => {}, poste: p => { if (d.readyState === 'open' && d.bufferedAmount < 60000) d.send(JSON.stringify(p)); }, fermer: () => { d.close(); pc.close(); } }; d.onmessage = e => { try { const p = lirePaquet(JSON.parse(String(e.data))); if (p) c.recu(p); } catch { /* paquet illisible */ } }; if (d.readyState === 'open') res(c); else { d.onopen = () => res(c); pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') rej(new Error('liaison impossible')); }); } });
export const directPossible = (): boolean => typeof RTCPeerConnection !== 'undefined' && typeof CompressionStream !== 'undefined';
export async function inviter(): Promise<{ code: string; finir: (reponse: string) => Promise<Canal> }> { const pc = new RTCPeerConnection(ICE), d = pc.createDataChannel('jeu'), fil = surFil(pc, d); fil.catch(() => {}); await pc.setLocalDescription(await pc.createOffer()); await complete(pc); return { code: await serrer(pc.localDescription!.sdp), finir: async t => { await pc.setRemoteDescription({ type: 'answer', sdp: await ouvrir(t) }); return fil; } }; }
export async function repondre(offre: string): Promise<{ code: string; fil: Promise<Canal> }> { const pc = new RTCPeerConnection(ICE), fil = new Promise<Canal>((res, rej) => { pc.ondatachannel = e => { surFil(pc, e.channel).then(res, rej); }; }); fil.catch(() => {}); await pc.setRemoteDescription({ type: 'offer', sdp: await ouvrir(offre) }); await pc.setLocalDescription(await pc.createAnswer()); await complete(pc); return { code: await serrer(pc.localDescription!.sdp), fil }; }
// ---- la partie à deux
export const hasard = (n: number): string => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (const x of crypto.getRandomValues(new Uint8Array(n))) s += A[x % A.length]; return s; };
/** Tirages identiques chez les deux joueurs. */
export const des = (g: number): (() => number) => { let a = g >>> 0; return () => { a = a + 0x6d2b79f5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const battre = <T>(L: readonly T[], r: () => number): T[] => { const Q = [...L]; for (let i = Q.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [Q[i], Q[j]] = [Q[j], Q[i]]; } return Q; };
export interface Offre { i: string; n: string; c: string; j: number; t: number }
const MAX = 2100, poids = (s: string): number => { let n = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); n += c < 34 || c === 92 || c === 34 ? 2 : c < 128 ? 1 : c < 2048 ? 2 : 3; } return n; };
export class Duo {
  readonly moi = hasard(8); /** l'autre joueur */ ami: { i: string; n: string; g: string } | null = null; etat: unknown = null; offres = new Map<string, Offre>(); jour = 0; private vu = 0; private file: [number, string][] = []; private seq = 0; private lus = 0; private tampon = ''; private k = 0; private dernier = 0; private canal: Canal | null = null; private cible = ''; private oreilles = new Map<string, (d: never) => void>(); private canaux: Canal[]; private ferme = false; private presents = false; private prise = { c: '', t: -1e9 };
  /** `neuf` : page rechargée ou premier contact. */ surArrivee: (neuf: boolean) => void = () => {}; surDepart: () => void = () => {}; private battement: number; private moment: () => unknown = () => null;
  constructor(readonly role: 'h' | 'i', readonly nom: string, public code: string, private jeton: string, canaux: Canal[]) { this.canaux = [...canaux]; for (const c of canaux) c.recu = p => this.recevoir(p, c); this.battement = window.setInterval(() => { if (performance.now() - this.dernier > 380) this.emettre(); this.veiller(); }, 400); }
  /** Ce qu'on dit de soi à chaque envoi. */
  decrire(f: () => unknown): void { this.moment = f; }
  brancher(c: Canal): void { c.recu = p => this.recevoir(p, c); this.canaux.push(c); }
  /** l'hôte cherché répond, mais sa place est prise */ pleine(c: string): boolean { return this.prise.c === c && performance.now() - this.prise.t < 4000; }
  get la(): boolean { return !!this.ami && performance.now() - this.vu < 10000; } get genre(): string { return this.canal?.genre ?? ''; }
  sur<T>(k: string, f: (d: T) => void): void { this.oreilles.set(k, f as (d: never) => void); }
  dire(k: string, d: unknown = null): void { if (!this.ami) return; const t = JSON.stringify([k, d]); for (let i = 0; i < t.length; i += 900) this.file.push([++this.seq, (i + 900 >= t.length ? '1' : '0') + t.slice(i, i + 900)]); this.dernier = Math.min(this.dernier, performance.now() - 30); }
  rejoindre(o: Offre): void { this.cible = o.i; this.code = o.c; this.emettre(); }
  tic(): void { const t = performance.now() - this.dernier; if (t > (this.file.length ? 45 : 70)) this.emettre(); }
  fermer(): void { this.ferme = true; clearInterval(this.battement); this.canaux = this.canaux.slice(); }
  private veiller(): void { const l = this.la; if (this.presents && !l) { this.presents = false; this.surDepart(); } for (const [i, o] of this.offres) if (performance.now() - o.t > 6000) this.offres.delete(i); }
  private emettre(): void {
    if (this.ferme) return; this.dernier = performance.now(); const m: [number, string][] = []; let q = 0; if (this.ami) for (const x of this.file) { const w = poids(x[1]) + 12; if (q + w > MAX && m.length) break; m.push(x); q += w; } const p: Paquet = { i: this.moi, n: this.nom, r: this.role, c: this.code, l: this.role === 'h' && !this.la ? 1 : 0, j: this.jour, g: this.jeton, v: this.ami?.i ?? this.cible, a: this.lus, k: ++this.k }; if (this.ami) p.s = this.moment(); if (m.length) p.m = m; for (const c of this.canal && performance.now() - this.vu < 2500 ? [this.canal] : this.canaux) c.poste(p);
  }
  private lier(p: Paquet, c: Canal): void { const neuf = this.ami?.i !== p.i; if (neuf) { this.file = []; this.seq = 0; this.lus = 0; this.tampon = ''; } this.ami = { i: p.i, n: p.n, g: p.g }; this.canal = c; this.vu = performance.now(); this.presents = true; this.surArrivee(neuf); }
  private recevoir(p: Paquet, c: Canal): void {
    if (this.ferme || p.i === this.moi || p.r === this.role) return; const t = performance.now(); if (p.r === 'h') { if (p.l) this.offres.set(p.i, { i: p.i, n: p.n, c: p.c, j: p.j, t }); else if (p.v !== this.moi) { this.offres.delete(p.i); if (!this.ami) this.prise = { c: p.c, t }; } }
    if (this.ami?.i !== p.i || !this.presents) { if (this.role === 'h') { const meme = this.ami && this.ami.g === p.g; if (p.v !== this.moi || p.c !== this.code || this.la && !meme) return; this.lier(p, c); } else { if (p.c !== this.code || !this.cible) return; if (p.i !== this.cible) { if (!p.l || this.la) return; this.cible = p.i; this.ami = null; this.canal = null; this.emettre(); return; } if (p.v !== this.moi) return; this.lier(p, c); } }
    if (p.v !== this.moi) return; if (t - this.vu > 2500) this.canal = c; this.vu = t; this.etat = p.s; if (p.a) this.file = this.file.filter(([n]) => n > p.a);
    for (const [n, x] of p.m ?? []) { if (n !== this.lus + 1) continue; this.lus = n; this.tampon += x.slice(1); if (x[0] !== '1') { if (this.tampon.length > 200000) this.tampon = ''; continue; } const s = this.tampon; this.tampon = ''; try { const [k, d] = JSON.parse(s) as [string, never]; this.oreilles.get(k)?.(d); } catch (e) { console.error('message ignoré', e); } }
  }
}
