// L'établi : ce qu'on fabrique avec ce que la ville a laissé. Et le froid, à partir du quarante-sixième jour.
import type { ObjetK } from '../briques/objets.ts';
import type { MeubleK } from '../monde/plans.ts';
import { a, bouches, met, type Etat } from './etat.ts';
export interface Recette { id: string; nom: string; effet: string; cout: [ObjetK, number][]; /** une seule fois */ unique?: boolean; donne?: [ObjetK, number]; deja?: (e: Etat) => boolean; fait?: (e: Etat) => void; dit: string }
export const RECETTES: Recette[] = [
  { id: 'poele', nom: 'Poêle à bois', effet: 'Une planche tous les deux jours, et l’hiver reste dehors.', cout: [['ferraille', 4]], unique: true, dit: 'Un bidon, un tuyau, une porte de four. Il fume un peu. Il chauffe beaucoup.' },
  { id: 'porte', nom: 'Barre de porte', effet: 'Plus personne ne force l’entrée.', cout: [['bois', 3], ['ferraille', 2]], unique: true, dit: 'Une traverse d’acier entre deux équerres. La porte ne tremble plus quand on la pousse.' },
  { id: 'recup', nom: 'Récupérateur de pluie', effet: 'Trois rations d’eau tous les six jours.', cout: [['ferraille', 3], ['filtre', 1]], unique: true, deja: e => !!e.d.pluie, fait: e => { e.d.pluie = 1; }, dit: 'Un entonnoir de tôle près de la trappe, un tuyau, une cartouche au bout. Il n’y a plus qu’à attendre le mauvais temps.' },
  { id: 'bac', nom: 'Bac de culture', effet: 'Cinq repas frais toutes les trois semaines.', cout: [['bois', 2], ['graines', 1], ['eau', 2]], unique: true, deja: e => !!e.d.plants, fait: e => { e.d.plants = e.jour + 14; }, dit: 'De la terre prise en profondeur, une lampe, des graines. On vient regarder pousser du vide, matin et soir.' },
  { id: 'soin', nom: 'Trousse de fortune', effet: 'Soigne une blessure ou une fièvre.', cout: [['tissu', 2], ['eau', 1]], donne: ['trousse', 1], dit: 'Des draps bouillis, coupés en bandes. L’école d’infirmières n’approuverait pas tout à fait.' },
  { id: 'filtre', nom: 'Cartouche au charbon', effet: 'Une cartouche neuve pour le masque.', cout: [['tissu', 1], ['bois', 1]], donne: ['filtre', 1], dit: 'Du bois brûlé, pilé fin, tassé entre deux épaisseurs de chemise.' },
  { id: 'combi', nom: 'Combinaison doublée', effet: 'Un tiers de radiations en moins, dehors.', cout: [['tissu', 3], ['ferraille', 1]], unique: true, dit: 'Trois épaisseurs, des coutures au fil de fer. Vous avez l’air d’un sac. Un sac bien protégé.' },
  { id: 'sac', nom: 'Grand sac', effet: 'Quatorze objets par sortie au lieu de huit.', cout: [['tissu', 3]], donne: ['valise', 1], unique: true, deja: e => a(e, 'valise'), dit: 'Deux rideaux, une sangle de store. Il tient mieux que ceux du commerce.' },
  { id: 'hache', nom: 'Hache', effet: 'Pour les planches clouées, et pour les mauvaises rencontres.', cout: [['bois', 1], ['ferraille', 2]], donne: ['hache', 1], dit: 'Une plaque affûtée sur le béton du sas. Le manche glisse un peu. Ça ira.' },
  { id: 'dynamo', nom: 'Dynamo', effet: 'La lampe ne s’éteint plus jamais.', cout: [['ferraille', 2], ['pile', 1]], unique: true, dit: 'La dynamo du vieux vélo du garage. Trois tours de manivelle, et le couloir s’éclaire.' },
  { id: 'grille', nom: 'Grillage de réserve', effet: 'Les rats restent derrière le mur.', cout: [['ferraille', 2], ['bois', 1]], unique: true, dit: 'Deux tours de fil autour des étagères. Cette nuit, on les a entendus réfléchir.' },
];
export const fabriquee = (e: Etat, id: string): boolean => !!e.d[`a_${id}`];
export const indisponible = (e: Etat, r: Recette): string | null => (r.unique && (fabriquee(e, r.id) || r.deja?.(e))) ? 'déjà fait' : r.cout.every(([k, n]) => a(e, k, n)) ? null : 'il manque des matériaux';
export function fabriquer(e: Etat, r: Recette): string { for (const [k, n] of r.cout) met(e, k, -n); if (r.donne) met(e, ...r.donne); if (r.unique) e.d[`a_${r.id}`] = 1; r.fait?.(e); return r.dit; }
/** Ce que rend un meuble quand on s'y attaque à la hache ou aux outils. */
export const MATIERE: Partial<Record<MeubleK, 'bois' | 'ferraille' | 'tissu'>> = { table: 'bois', chaise: 'bois', armoire: 'bois', commode: 'bois', biblio: 'bois', bureau: 'bois', pupitre: 'bois', prie: 'bois', banc: 'bois', plan: 'bois', etabli: 'bois', horloge: 'bois', coffre: 'bois', lit: 'tissu', canape: 'tissu', fauteuil: 'tissu', litCamp: 'tissu', tapis: 'tissu', casier: 'ferraille', etagere: 'ferraille', rayon: 'ferraille', bureauAcier: 'ferraille', frigo: 'ferraille', gaziniere: 'ferraille', congelo: 'ferraille', pompe: 'ferraille', cierges: 'ferraille' };
export const NOM_MATIERE = { bois: 'du bois', ferraille: 'de la ferraille', tissu: 'du tissu' } as const;
// ---- le froid
export const HIVER: [number, number] = [46, 94];
export const enHiver = (e: Etat): boolean => e.jour >= HIVER[0] && e.jour <= HIVER[1];
export const chauffe = (e: Etat): boolean => fabriquee(e, 'poele') && a(e, 'bois');
export const degres = (e: Etat): number => !enHiver(e) ? 14 : chauffe(e) ? 17 : Math.round(7 - 5 * Math.sin((e.jour - HIVER[0]) / (HIVER[1] - HIVER[0]) * Math.PI));
/** Une nuit d'hiver : renvoie ce que le froid coûte à chacun. */
export function froid(e: Etat, L: string[]): number {
  if (!enHiver(e)) return 0; if (e.jour === HIVER[0]) L.push('Il gèle dans la citerne. L’hiver est là, et il restera jusqu’au quatre-vingt-quatorzième jour.'); if (chauffe(e)) { if (e.jour % 2 === 0) { met(e, 'bois', -1); if (!a(e, 'bois')) L.push('Le poêle a mangé la dernière planche.'); } return 0; }
  const n = bouches(e), laine = Math.min(1, (e.stock.couverture ?? 0) / n); if (e.jour % 5 === 0) L.push(laine >= 1 ? 'Nuit froide, sous les couvertures.' : 'On a dormi en grelottant. Il faudrait un poêle, du bois, des couvertures.'); return (e.d.froid ? 2.2 : 3.4) * (1 - 0.62 * laine);
}
