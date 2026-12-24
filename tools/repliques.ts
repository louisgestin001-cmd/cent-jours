// Dresse la liste de tout ce qui se dit dans le jeu, réplique par réplique, avec la voix qui la dit. Écrit voix/repliques.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { EVTS, FICHES, quiDe, type Evt } from '../src/jeu/evenements.ts';
import { COINS, DOCS, texteDe, type Doc } from '../src/jeu/histoire.ts';
import { CHANTIERS } from '../src/jeu/chantiers.ts';
import { fin, GALERIE } from '../src/jeu/fins.ts';
import { RECETTES } from '../src/jeu/atelier.ts';
import { SOURCES } from '../src/jeu/butin.ts';
import { neuf, type Etat } from '../src/jeu/etat.ts';
import { ALERTE, CRIS, DERRIERE, uni, VOIX, VOIX_DE } from '../src/jeu/diction.ts';
interface Replique { v: string; t: string; dit: string; ton?: string; /** seulement si rien d'autre ne parle */ note?: 1 }
// ------------------------------------------------------------------ dire les nombres et les abréviations
const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'], D = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
export function nombre(n: number, fem = false): string {
  if (n === 1 && fem) return 'une'; if (n < 17) return U[n]; if (n < 20) return `dix-${U[n - 10]}`; if (n < 70) { const d = Math.floor(n / 10), u = n % 10; return u === 0 ? D[d] : u === 1 ? `${D[d]} et ${fem ? 'une' : 'un'}` : `${D[d]}-${U[u]}`; }
  if (n < 80) return n === 71 ? 'soixante et onze' : `soixante-${nombre(n - 60)}`; if (n < 100) return n === 80 ? 'quatre-vingts' : `quatre-vingt-${nombre(n - 80, fem)}`; if (n < 1000) { const c = Math.floor(n / 100), r = n % 100; return `${c > 1 ? `${U[c]} ` : ''}cent${c > 1 && !r ? 's' : ''}${r ? ` ${nombre(r, fem)}` : ''}`; } const m = Math.floor(n / 1000), r = n % 1000; return `${m > 1 ? `${nombre(m)} ` : ''}mille${r ? ` ${nombre(r, fem)}` : ''}`;
}
const PRONONCE: [RegExp, string][] = [
  [/\bM\. R\.(?= ?»|$)/g, 'Michel Rolland.'], [/\bO\. L\.(?= ?»|$)/g, 'Odette Lemaire.'], [/\bJ\. M\.$/g, 'Jeanne Morel.'], [/\bF\. B\.$/g, 'Fernand.'], [/\bI\. K\.(?= ?»|$)/g, 'Inès Kessler.'], [/(?<=[.] )F\.(?= ?»|$)/g, 'Fernand.'], [/\bJ’AI RECONNU/g, 'J’ai reconnu'],
  [/\bM\. Garnier père\b/g, 'monsieur Garnier père'], [/\bNina G\./g, 'Nina Garnier'], [/\bLuc M\./g, 'Luc Morel'], [/\bMorel L\./g, 'Morel, Luc.'], [/\bF\. Berthier\b/g, 'Fernand Berthier'], [/\bA\. Vial\b/g, 'Vial'], [/\bI\. Kessler\b/g, 'Inès Kessler'], [/\bM\. (?=[A-ZÉ])/g, 'monsieur '], [/\bMme\b/g, 'madame'], [/\bMlle\b/g, 'mademoiselle'], [/\bn° ?/g, 'numéro '], [/\bkHz\b/g, 'kilohertz'], [/m³/g, 'mètres cubes'], [/\bkg\b/g, 'kilos'], [/\bCM2\b/g, 'C M deux'], [/\bER-74\b/g, 'E R soixante-quatorze'],
  [/2e gauche :/g, 'Deuxième gauche :'], [/3e droite :/g, 'Troisième droite :'], [/1er :/g, 'Premier étage :'], [/\bPS :/g, 'Post-scriptum :'], [/: 4,20\./g, ': quatre francs vingt.'], [/: 31,00\./g, ': trente et un francs.'], [/« ong »/g, 'ong'], [/\.? \(barré\)/g, '. Barré.'],
];
const MAJ = 'A-ZÀÂÉÈÊËÎÏÔÛÇ', LET = `${MAJ}a-zàâéèêëîïôûùç`;
export function dit(t: string): string {
  let s = uni(t); for (const [a, b] of PRONONCE) s = s.replace(a, b); s = s.replace(/(\d{1,2}) [hH] (\d{2})/g, (_, h, m) => `${nombre(+h, true)} heure${+h > 1 ? 's' : ''}${+m ? ` ${nombre(+m)}` : ''}`).replace(/(\d) (\d{3})(?!\d)/g, '$1$2').replace(/\d+/g, (n, o: number, q: string) => nombre(+n, / (ration|minute|heure|personne|conserve)/.test(q.slice(o + n.length, o + n.length + 12))));
  s = s.replace(new RegExp(`(?<![${LET}])[${MAJ}]{2,}(?:[ ’][${MAJ}]+)*(?![${LET}])`, 'g'), w => w.charAt(0) + w.slice(1).toLowerCase()).replace(new RegExp(`(?<=[a-zàâéèêëîïôûùç] )(Notre|Bien)(?= rue| \\?)`, 'g'), w => w.toLowerCase());
  s = uni(s.replace(/[«»“”]/g, ' ').replace(/^[\s.,;:…]+/, '').replace(/\(([^)]*)\)/g, ', $1,').replace(/^[\s,]+/, '').replace(/\.\.\./g, '…')).replace(/ ([,.])/g, '$1').replace(/[,\s]+([.!?])/g, '$1').replace(/\.[.,]+/g, '.').replace(/,\s*,/g, ',').replace(/ :$/, '.').replace(/,$/, '.').replace(/([.!?…] +)([a-zà-ÿ])/g, (_, p, c) => p + c.toUpperCase());
  s = s.charAt(0).toUpperCase() + s.slice(1); return /[.!?…]$/.test(s) ? s : `${s}.`;
}
// ------------------------------------------------------------------ recueil
const R = new Map<string, Replique>(), CODE = ['\ue0f0', '\ue0f1', '\ue0f2', '\ue0f3'], MARQUE = /[\ue0f0-\ue0f3]/; const chiffres = new Set<string>();
/** Une réplique d'une seule voix ; les chiffres du code sont enregistrés à part. */
function pose(v: string, t0: string, ton?: string, note = false): void {
  const v1 = VOIX_DE[v] ?? v; if (!VOIX[v1]) throw new Error(`voix inconnue : ${v}`); if (MARQUE.test(t0)) chiffres.add(v1);
  for (const q of t0.split(MARQUE)) { const t = uni(q).replace(/^[\s,.;:!?)…]+(?=\s|$)/, '').replace(/^[,;:.)\s]+(?=[A-Za-zÀ-ÿ«])/, '').trim(); if (!/[a-zà-ÿ]{2}/i.test(t) || /^et\.?$/.test(t) || /^([A-Z]\. ?){1,3}$/.test(t)) continue; const d = dit(t), k = t; if (d.length < 3) continue; const deja = R.get(k); if (deja) { if (deja.v !== v1) console.log(`  deux voix pour « ${k.slice(0, 60)} » : ${deja.v}, ${v1}`); if (!note) delete deja.note; continue; } R.set(k, { v: v1, t: k, dit: d, ...(ton ? { ton } : {}), ...(note ? { note: 1 as const } : {}) }); }
}
/** Guillemets qui ne sont pas dits par celui qu'on croit. Première règle qui correspond ; « = » : le narrateur garde toute la phrase. */
const GUILLEMETS: [RegExp, string][] = [
  [/^(merci|bien|ong|jardinière|motif du refus|présent|pour le suivant|pour qui passe|autre chose|Hirondelle|pour plus tard|deux derniers|Un bidon par famille|Ne jamais marcher|bout de l)/, '='], [/^(\.\.\.dix, quatre)/, '='],
  [/Ici Merle\. Ici Merle/, 'jeanne'], [/^Ici\.\.\. ici Merle/, '='], [/^Ici Merle\. Accès/, 'morel'], [/Colonne 4, capitaine|^\.\.\.capitaine Vasseur|Bien reçu, rue|^\.\.\.Vasseur|Rue des Tilleuls\. Reçu|Capitaine Vasseur\. C’est fini|colonne quatre|^Cinq personnes|Il en faudrait|^Ce site|Si vous l’ouvrez|Racontez-moi/, 'vasseur'], [/école de fortune|^Papa \?|Il va BIEN|^Les Tilleuls, on vous|Théo, Nina, si on/, 'paul'], [/^C’est ton père|^En dessous$|On l’avait bien coulé|^Tu avais raison$/, 'marcel'], [/monsieur du poste|C’est ici !|Le chat s’appelle/, 'nina'], [/^Ici Rosalie|Le camion du supermarché|Ils dorment au nord|Personne n’avait encore|J’ai le vertige|Je les vois\. Ils sortent/, 'rosalie'],
  [/Les Salins|Quatre ans qu’il ne manquait/, 'fernand'], [/^Tu avais raison\.$/, 'marcel'], [/^C’est quoi, l’église|On va l’enterrer/, 'rodeur2'], [/^Un endroit où on frappe/, '='], [/Il l’a reprise au garage/, 'morel'], [/^\.\.\.Quel mot de passe|Crevez donc/, 'faux'], [/^Alors je sais où l’attendre|^Il la cherche encore|J’avais dix-neuf ans/, 'morel'], [/Elle ne mentait pas|Je n’en ai plus besoin\. Elle/, 'luc'], [/Je reste, moi/, 'lea'], [/^Ceci n’est pas un exercice/, 'alerte'], [/^Ici tout va bien/, '='], [/^Je m’assoi/, '='], [/Il y en a pour tout le monde/, 'ines'], [/16 h 12 pour Lyon/, '='], [/^Elle roule\. Viens/, '='], [/^Aucune$|Mais vos hommes ont|Installez-vous mieux/, '='], [/Il n’y avait du kérosène|Il restait du monde/, 'pilote'], [/^Il y a quelqu’un \?$/, 'vasseur'], [/^Luc \?$/, 'morel'], [/L’eau du plateau/, 'vial'],
];
const regle = (q: string, parleur: string): string => { const s = uni(q.replace(/[«»]/g, '')); for (const [r, v] of GUILLEMETS) if (r.test(s)) return v; return parleur; };
const revue: string[] = [];
/** Découpe un récit : le narrateur hors des guillemets, le personnage dedans. */
function recit(t: string, parleur: string, conteur = 'narrateur', ton?: string, note = false): void {
  let hors = ''; const lache = () => { if (hors.trim()) pose(conteur, hors, undefined, note); hors = ''; }; for (const m of t.split(/(« [^»]*»)/)) { if (!m.startsWith('«')) { hors += m; continue; } const v = regle(m, parleur); revue.push(`${v.padEnd(10)} ${m.slice(0, 110)}`); if (v === '=' || v === conteur) hors += m; else { lache(); pose(v, m, ton, note); } } lache();
}
// ------------------------------------------------------------------ parties d'essai : de quoi faire dire toutes les variantes
const plein = (d: Record<string, number> = {}, plus: Partial<Etat> = {}): Etat => { const e = neuf(() => 0.5); e.code = CODE.join(''); Object.assign(e.d, d); e.stock = { conserve: 20, eau: 20, trousse: 3, radio: 1, lampe: 1, hache: 1, carte: 1, couverture: 2, livre: 1, masque: 1, pile: 9, filtre: 3, iode: 2, outils: 1, jeu: 1, graines: 2, bois: 9, ferraille: 9, tissu: 9, essence: 5 }; return Object.assign(e, plus); };
const DUO = { faim: 50, eau: 50, vie: 50, rad: 0, malade: false }, TOUT = DOCS.map(d => d.id);
const ETATS = (): Etat[] => [plein(), plein({}, { duo: { ...DUO } }), plein({ anselme: 1, corbeau: 1, sofia: 1, marcel: 1, a_porte: 1 }), plein({ ebranle: 1, corbeau: 2, luc: 1, sofia: 3 }), plein({ corbeau: 2, lea: 1, lucmere: 1 }, { lus: TOUT }), plein({ corbeau: 1 }, { stock: {} })];
/** Variantes chiffrées : une seule version enregistrée, sans le nombre. Même table dans src/jeu/voix.ts. */
const SANS = JSON.parse(readFileSync('voix/sans-nombre.json', 'utf8')) as [string, string][]; const lisse = (t: string): string => { for (const [a, b] of SANS) t = t.replace(new RegExp(a, 'g'), b); return t; };
// ------------------------------------------------------------------ événements
for (const v of EVTS as Evt[]) {
  const vus = new Set<string>(), met = (t: string, f: (s: string) => void) => { const s = lisse(t); if (!vus.has(s)) { vus.add(s); f(s); } }; const qui = quiDe(plein(), v), voix = v.id === 'retour' ? 'morel' : qui ?? (v.id === 'nombres' ? 'jeanne' : v.lieu === 'radio' ? 'vasseur' : 'narrateur');
  if (v.judas) met(v.judas, t => recit(t, 'narrateur')); for (const e of ETATS()) met(typeof v.texte === 'function' ? v.texte(e) : v.texte, t => qui && !t.includes('«') ? pose(voix, t) : recit(t, voix));
  for (const c of v.choix) for (const e0 of ETATS()) for (const r of [0, 0.4, 0.65, 0.95]) { const e = structuredClone(e0); met(c.fait(e, () => r), t => recit(t, voix)); }
  if (v.rien) for (const e0 of ETATS()) for (const r of [0, 0.95]) { const e = structuredClone(e0); met(v.rien(e, () => r), t => recit(t, voix)); }
}
// ------------------------------------------------------------------ documents : chacun lit ce qu'il a écrit
type Main = { d: string; g?: string; /** passages d'une autre main */ x?: [RegExp, string][] };
const N = 'narrateur', LECTEURS: Record<string, Main> = {
  a1: { d: 'emile' }, a2: { d: N, g: 'emile' }, a3: { d: 'foyer' }, b1: { d: 'marcel', x: [[/^\(Aucune/, N]] }, b2: { d: N }, b3: { d: 'marcel', x: [[/^Plus bas, souligné/, N]] }, c1: { d: 'morvan', x: [[/^Et en travers/, N]] }, c2: { d: N, g: 'morvan', x: [[/basilic\. Merci/, 'ines']] }, c3: { d: 'morvan', g: 'morvan' }, c4: { d: 'morvan' }, d1: { d: 'aubry' }, d2: { d: N, g: 'aubry' }, d3: { d: 'aubry' }, e1: { d: 'rolland', g: 'ines', x: [[/^La dernière ligne/, N]] }, e2: { d: 'pere' }, e3: { d: 'rolland' }, e4: { d: 'rolland', g: 'vasseur', x: [[/^En dessous/, N]] },
  f1: { d: 'vial', g: 'paul' }, f2: { d: 'vial', g: 'enfant', x: [[/^« autre chose/, 'vial']] }, f3: { d: 'vial', g: 'enfant', x: [[/^Épinglé/, N], [/seize points/, 'vial']] }, g1: { d: 'fernand' }, g2: { d: 'fernand' }, g3: { d: 'fernand' }, g4: { d: 'fernand', g: 'luc' }, h1: { d: N, g: 'jeanne', x: [[/^« Mlle Jeanne/, N]] }, h2: { d: 'morel', x: [[/^\(Tampon/, N]] }, h3: { d: N, g: 'morel' }, i1: { d: 'ines' }, i2: { d: N, g: 'nina' }, i3: { d: 'ines' }, j1: { d: 'releveur' }, j2: { d: N, g: 'rolland' }, j3: { d: N, g: 'luc', x: [[/^PAS LÀ/, 'luc']] }, k1: { d: N, g: 'jeanne' }, k2: { d: N, x: [[/^NON/, 'ines']] }, k3: { d: 'ines' }, k4: { d: N, g: 'ines' },
  l1: { d: 'vasseur' }, l2: { d: 'blaise' }, l3: { d: N, g: 'paul' }, m1: { d: 'odette', g: 'paul', x: [[/Vous m’arrêtez sous/, 'odette']] }, m2: { d: N, g: 'luc' }, m3: { d: 'odette' }, m4: { d: N, g: 'odette' }, n1: { d: N, x: [[/au garage\. Sofia/, 'sofia'], [/J\. M\.$/, 'morel'], [/tes plantes/, 'odette']] }, n2: { d: 'hamon' }, n3: { d: 'hamon' }, n4: { d: 'hamon' },
};
for (const d of DOCS as Doc[]) {
  const L = LECTEURS[d.id]; if (!L) throw new Error(`document sans lecteur : ${d.id}`); const qui = (t: string, defaut: string) => { const s = t.trim(); for (const [r, v] of L.x ?? []) if (r.test(s)) return v; return defaut; };
  /** suites d'une même main ; un mot isolé (« Paul, », « Maman ») rejoint le paragraphe voisin */ const S: { v: string; t: string; p: number }[] = []; texteDe(plein(), d).split('\n\n').forEach((P, p) => { for (const ligne of P.split('\n')) for (const m of ligne.split(/(« [^»]*»)/)) { if (!m.trim()) continue; const v = qui(m, m.startsWith('«') && L.g ? L.g : L.d), u = S[S.length - 1]; if (u && u.v === v && (u.p === p || u.t.length < 34 || P.length < 34)) { u.t += ` ${m}`; u.p = p; } else S.push({ v, t: m, p }); } });
  for (const q of S) pose(q.v, q.t);
}
// ------------------------------------------------------------------ lieux, projets, atelier, sources, fins
for (const k in COINS) { const c = COINS[k]; if (c.entree) pose(N, c.entree); recit(c.suite, N); recit(c.gain, N); }
for (const c of CHANTIERS) { recit(c.avant, N); pose(N, c.but); for (const s of c.etapes) recit(s.dit, N); for (const t of c.depart ?? []) recit(t, N); recit(lisse(c.question(plein(), 'Vous partez seul.')), 'vasseur'); pose(N, 'Vous partez à deux. Le reste, vous le laissez.'); if (c.bloque) for (const e of [plein(), plein({ appel: 3 }), plein({}, { jour: 60 })]) { const t = c.bloque(e); if (t && c.id === 'radio') recit(t, N); } }
for (const t of ['Vous avez la corde en main. Sonner pour qui ?', 'Personne, en ville, ne connaît votre nom.', 'il faut être assez pour se relever les uns les autres. Ouvrez à ceux qui frappent, lisez ce qu’ils ont laissé.', 'Si vous tirez, ils viendront. Et ils resteront. Vous aussi.']) pose(N, t);
for (const r of RECETTES) recit(r.dit, N); for (const s of SOURCES) recit(s.dit, N, N, undefined, true);
const FLAGS: Record<string, number>[] = [{}, { marcel: 1 }, { marcel: 1, garnier: 1 }, { marcel: 1, garnier: 1, paul: 1 }, { paul: 1 }, { lucmere: 1 }, { sofia: 1 }, { lea: 1 }, { corbeau: 3 }, { rosalie: 1 }, { chat: 1 }, { graines: 1 }, { ines: 1 }, { inscrit: 1 }, { h_gendarmerie: 1 }, { lettre: 1 }, { anselme: 1 }, { morel: 1 }, { places: 2 }, { places: 1 }];
const seul = new Set<string>(); for (const k of [...GALERIE.map(g => g.k), 'souffle', 'soif', 'faim', 'froid', 'rayons', 'rodeur', 'maladie']) { const base = new Set(fin(k, plein()).p); for (const f of FLAGS) for (const lus of [[], TOUT]) for (const duo of [null, { ...DUO }]) { const p = fin(k, plein(f, { lus, duo })).p; for (const t of p) if (!seul.has(t) && (base.has(t) || true)) seul.add(t); } }
/** Les paragraphes assemblés se retrouvent par morceaux : on garde les plus courts, et ce qu'ils ne couvrent pas. */
const FINS = [...seul].sort((a, b) => a.length - b.length), gardes: string[] = []; for (const t of FINS) { let s = t; for (const g of [...gardes].sort((a, b) => b.length - a.length)) if (g.length > 14) s = s.split(g).join('\u0001'); for (const q of s.split('\u0001').map(uni)) if (/[a-zà-ÿ]{3}/.test(q)) { gardes.push(q); recit(q, N); } }
// ------------------------------------------------------------------ textes écrits dans le chef d'orchestre
const HISTOIRE = JSON.parse(readFileSync('voix/textes-jeu.json', 'utf8')) as { v?: string; t: string; g?: string; note?: 1; ton?: string }[]; for (const o of HISTOIRE) if (o.v && !o.t.includes('«')) pose(o.v, o.t, o.ton, !!o.note); else recit(o.t, o.g ?? N, o.v ?? N, o.ton, !!o.note);
// ------------------------------------------------------------------ hors texte : cris, radio, derrière la porte
for (const L of Object.values(CRIS)) for (const t of L) R.set(`#${t}`, { v: 'rodeur', t: `#${t}`, dit: dit(t), ton: 'shouting, urgent' }); for (const [k, L] of Object.entries(CRIS)) for (const t of L) { if (k === 'alerte' || k === 'perdu') R.get(`#${t}`)!.ton = 'suspicious, low, tense'; R.set(`##${t}`, { ...R.get(`#${t}`)!, v: 'rodeur2', t: `##${t}` }); }
for (const [, t] of ALERTE) R.set(`#${t}`, { v: 'alerte', t: `#${t}`, dit: dit(t) }); for (const k in DERRIERE) for (const t of DERRIERE[k]) R.set(`#${t}`, { v: k, t: `#${t}`, dit: dit(t), ton: 'calling out, projecting through a door' });
// ------------------------------------------------------------------ sortie
const id = (r: Replique): string => createHash('sha1').update(`${r.v}|${r.dit}|${r.ton ?? ''}`).digest('hex').slice(0, 10), L = [...R.values()].map(r => ({ id: id(r), ...r }));
writeFileSync('voix/repliques.json', JSON.stringify({ voix: VOIX, chiffres: [...chiffres].sort(), repliques: L }, null, 1)); const n = L.reduce((s, r) => s + r.dit.length, 0), par = new Map<string, number>(); for (const r of L) par.set(r.v, (par.get(r.v) ?? 0) + 1);
console.log(`${L.length} répliques, ${n} caractères, environ ${Math.round(n / 15 / 60)} minutes. Chiffres du code : ${[...chiffres].join(', ')}.`); console.log([...par].sort((a, b) => b[1] - a[1]).map(([k, q]) => `${k} ${q}`).join(', ')); if (process.argv.includes('--revue')) { console.log([...new Set(revue)].join('\n')); console.log(FICHES.lea.nom); }
