// Cent jours. Point d'entrée.
import { EVTS } from "./jeu/evenements.ts";
import { CHANTIERS } from './jeu/chantiers.ts';
import { diag } from './core/diag.ts';
import { Jeu } from './jeu/jeu.ts';
import { decalage } from './monde/ornements.ts';
const echec = (e: Error) => { console.error(e); diag.erreur(e, 'chargement'); const n = document.querySelector('#noir'), b = document.querySelector<HTMLButtonElement>('#b-jouer'); if (b) b.textContent = 'Impossible de démarrer'; if (n) { n.classList.add('on'); n.firstElementChild!.textContent = `Le jeu n’a pas pu démarrer : ${e.message}. Il faut un navigateur récent avec WebGL 2 et l’accélération graphique activée.`; const R = document.createElement('pre'); R.style.cssText = 'font-size:15px;white-space:pre-wrap;text-align:left;margin-top:24px'; R.textContent = diag.texte(); n.firstElementChild!.append(R); } };
let jeu: Jeu;
try { jeu = new Jeu(document.querySelector<HTMLCanvasElement>('#c')!); (globalThis as { JEU?: Jeu; EV?: unknown }).JEU = jeu; (globalThis as { CH?: unknown }).CH = CHANTIERS; (globalThis as { DEC?: unknown }).DEC = decalage; (globalThis as { EV?: unknown }).EV = (id: string) => EVTS.find(v => v.id === id);
  jeu.lancer().catch(echec); } catch (e) { echec(e as Error); }
