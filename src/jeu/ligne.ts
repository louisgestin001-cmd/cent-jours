// Les parties à code, sans serveur à soi : les deux navigateurs se trouvent par des relais publics, puis se parlent directement (WebRTC, chiffré).
// Deux familles de relais à la fois, Nostr et traqueurs WebTorrent : si l'une est en panne ou filtrée, l'autre prend la suite.
import { getRelaySockets as prisesNostr, joinRoom as parNostr, type Room } from 'trystero';
import { getRelaySockets as prisesTorrent, joinRoom as parTorrent } from '@trystero-p2p/torrent';
import { lirePaquet, type Canal, type Paquet } from './duo.ts';
/** Propre au jeu : deux copies du jeu ne se voient que si cette ligne est la même. */
const JEU = 'cent-jours-tilleuls-1';
/** Certains réseaux (4G, entreprise, école) interdisent la liaison directe. Un relais TURN la rend possible : en créer un gratuit (Cloudflare Realtime, Metered...) et coller ici ses adresses. */
const TURN: { urls: string | string[]; username?: string; credential?: string }[] = [];
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
/** Pour les essais : `?relais=ws://127.0.0.1:7777` */
const ESSAI = new URLSearchParams(globalThis.location?.search ?? '').getAll('relais');
export const CHIFFRES = 6;
export const nouveauCode = (): string => { let s = ''; for (const x of crypto.getRandomValues(new Uint32Array(CHIFFRES))) s += x % 10; return s; };
export const codePropre = (t: string): string => t.replace(/\D/g, '').slice(0, CHIFFRES);
export const codeLisible = (c: string): string => `${c.slice(0, 3)} ${c.slice(3)}`.trim();
/** L'adresse qui mène droit à la partie. */
export const lienPartie = (c: string): string => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('partie', c); return u.href; };
export const possible = (): boolean => typeof RTCPeerConnection !== 'undefined' && typeof WebSocket !== 'undefined' && isSecureContext;
export interface Ligne { canaux: Canal[]; /** relais joints ; l'autre est-il relié ; la liaison directe a-t-elle été refusée */ etat(): { relais: number; pairs: number; refus: boolean }; voix(s: MediaStream | null): void; surVoix: (s: MediaStream) => void; fermer(): void }
export function ouvrirLigne(code: string): Ligne {
  const salles: Room[] = []; let refus = false, micro: MediaStream | null = null, porteur: Room | null = null; const pairs = (r: Room) => Object.keys(r.getPeers()).length;
  /** La voix ne passe que par une des deux liaisons, sinon on s'entend en double. */
  const porter = (r: Room | null): void => { if (porteur && micro) try { porteur.removeStream(micro); } catch { /* déjà parti */ } porteur = r; if (r && micro) void r.addStream(micro).catch(() => {}); };
  const L: Ligne = { canaux: [], etat: () => ({ relais: [...Object.values(prisesNostr()), ...Object.values(prisesTorrent())].filter(s => s.readyState === 1).length, pairs: salles.reduce((n, r) => n + pairs(r), 0), refus }), surVoix: () => {}, voix: s => { const r = porteur; porter(null); micro = s; porter(r); }, fermer: () => { porter(null); for (const c of L.canaux) c.fermer(); } };
  const ajouter = (rejoindre: typeof parNostr, urls: string[] | null): void => {
    let r: Room; try { r = rejoindre({ appId: JEU, password: `cent-jours:${code}`, rtcConfig: { iceServers: [...STUN, ...TURN] }, relayConfig: urls ? { urls } : { redundancy: 6 } }, code); } catch (e) { console.warn('relais indisponible', e); return; }
    salles.push(r); const a = r.makeAction<string>('paquet'), c: Canal = { genre: 'code', recu: () => {}, poste: (p: Paquet) => { if (pairs(r)) a.send(JSON.stringify(p)).catch(() => {}); }, fermer: () => { void r.leave().catch(() => {}); } }; a.onMessage(t => { try { const p = lirePaquet(JSON.parse(String(t))); if (p) c.recu(p); } catch { /* paquet illisible */ } });
    r.onPeerJoin(() => { refus = false; if (!porteur) porter(r); }); r.onPeerLeave(() => { if (porteur === r && !pairs(r)) porter(salles.find(q => q !== r && pairs(q)) ?? null); }); r.onError(e => { if (e.code === 'peer-connect-failed') refus = true; }); r.onPeerStream(q => L.surVoix(q)); L.canaux.push(c);
  };
  if (ESSAI.length) ajouter(parNostr, ESSAI); else { ajouter(parNostr, null); ajouter(parTorrent, null); } return L;
}
