// npm run repliques : relit tous les textes du jeu et met à jour voix/repliques.json. À lancer après avoir changé un texte.
import { importTs } from './run-ts.mjs';
await importTs('tools/repliques.ts');
