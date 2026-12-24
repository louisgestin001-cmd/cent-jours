// Rendu léger ou complet ? Décidé une fois, au chargement. Le léger dessine tout en une seule passe, droit dans l'image du casque : c'est ce
// qu'il faut aux puces de téléphone (Meta Quest, Pico, Android), qui s'étouffent sur les passes plein écran. Le PC garde le rendu complet.
const CLE = 'cent-jours-rendu';
const lireChoix = (): string => { try { return localStorage.getItem(CLE) ?? ''; } catch { return ''; } };
const q = new URLSearchParams(globalThis.location?.search ?? ''), choix = q.has('leger') ? q.get('leger') === '0' ? 'complet' : 'leger' : lireChoix();
/** Une puce de téléphone : casque autonome, tablette, téléphone. */
export const MOBILE = /OculusBrowser|Quest|Pico|Wolvic|Android|iPhone|iPad/i.test(globalThis.navigator?.userAgent ?? '');
export const LEGER = choix === 'leger' || choix !== 'complet' && MOBILE;
/** '' : au choix du jeu. Compte au prochain chargement. */
export const choisirRendu = (c: '' | 'leger' | 'complet'): void => { try { if (c) localStorage.setItem(CLE, c); else localStorage.removeItem(CLE); } catch { /* sans mémoire, tant pis */ } };
export const renduChoisi = lireChoix;
