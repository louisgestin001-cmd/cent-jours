// La distribution : qui parle, avec quelle voix, et ce qui se dit en plus des textes du jeu.
// Ce fichier sert à la fois au jeu (effets, répliques jetées dans la rue) et à l'outil qui prépare l'enregistrement (tools/repliques.mjs).
export type Effet = 'radio' | 'masque' | 'bande';
export interface Voix {
  /** description donnée au moteur, en anglais : c'est elle qui crée le timbre */ invite: string;
  /** phrase d'essai, dite dans le rôle : elle fixe le timbre une fois pour toutes */ ancre: string;
  /** jeu par défaut */ ton?: string; /** traitement appliqué dans le jeu */ effet?: Effet; /** même personne qu'une autre voix */ comme?: string;
}
export const VOIX: Record<string, Voix> = {
  narrateur: { invite: 'A French man in his fifties, low and close voice, unhurried, dry tenderness, intimate audiobook narration very close to the microphone', ancre: 'Au matin, il restait un peu de cendre sur la table. Vous l’avez poussée du doigt, vous avez compté les boîtes, et la journée a commencé.' },
  lea: { invite: 'A French woman of thirty, tired nurse, soft clear voice, direct, gentle and quick', ancre: 'Montrez-moi cette main. Ce n’est pas grand-chose. Vous allez boire, vous asseoir, et me laisser travailler.' },
  marcel: { invite: 'A seventy-five year old French man, thin raspy friendly voice, slight tremble, working class, talkative and shy', ancre: 'Oh, moi, vous savez, je ne suis pas difficile. Un poste, une chaise, et le mur d’en face. Ça tient debout, c’est l’essentiel.' },
  ines: { invite: 'A forty year old French woman, engineer, warm medium-low voice, precise diction, a bit breathless', ancre: 'J’ai refait les calculs trois fois. Il y a de l’air, il y a de l’eau, il y a de la lumière. Il ne manque que les gens.' },
  sofia: { invite: 'A thirty-five year old French mother, clear warm voice, dignified, exhausted but steady', ancre: 'Les petits dorment enfin. Je leur ai dit que demain, on irait marcher au soleil. Il faudra bien que ce soit vrai un jour.' },
  anselme: { invite: 'A jovial fifty year old French street peddler, big rolling baritone voice, theatrical, smiling', ancre: 'Approchez, approchez ! Des lampes, des lacets, du savon presque neuf ! Et pour vous, parce que c’est vous, je baisse le prix.' },
  corbeau: { invite: 'A forty year old French man, very deep cold menacing voice, slow, quiet, controlled', ancre: 'Je ne crie jamais. Ceux qui crient ont peur. Moi, je frappe, j’attends, et la porte finit par s’ouvrir.', effet: 'masque' },
  luc: { invite: '', ancre: '', comme: 'corbeau', ton: 'fragile, moved, quiet' },
  vasseur: { invite: 'A forty-five year old French army captain, firm calm baritone voice, tired, humane authority', ancre: 'Ici le capitaine Vasseur. Nous avançons mètre par mètre. Gardez votre calme, gardez votre eau, et tenez bon.' },
  blaise: { invite: 'A cheerful thirty-five year old French postman, light lively tenor voice, singing intonation, friendly', ancre: 'Tournée numéro douze ! Une lettre pour vous, une carte pour la voisine, et pour moi, si vous en avez, un petit café.' },
  morel: { invite: 'A seventy-eight year old French lady, fragile elegant voice, old-fashioned perfect diction, dignified and gentle', ancre: 'Je vous remercie, monsieur. Je ne resterai pas longtemps. De mon temps, on enlevait ses gants pour dire bonjour.' },
  jeanne: { invite: 'A nineteen year old French woman in 1962, clear neutral bright radio announcer voice, precise, vintage recording', ancre: 'Ici Merle. Je répète, ici Merle. Veuillez noter les chiffres suivants, et rester à l’écoute de cette fréquence.', effet: 'bande' },
  faux: { invite: 'A rough forty year old French man, hoarse aggressive hurried voice, bad actor pretending to be a soldier', ancre: 'Allez, on se dépêche, on n’a pas toute la nuit ! Prenez vos affaires, montez, et posez pas de questions.' },
  pilote: { invite: 'A thirty-five year old French woman, helicopter pilot, dry confident voice, clipped, slightly amused', ancre: 'Le vent tourne au nord, il me reste dix minutes de marge. Vous montez ou vous restez, mais vous décidez maintenant.' },
  paul: { invite: 'A forty year old French man, warm broken voice, tender, exhausted schoolbus driver', ancre: 'Les enfants, on se compte. Un, deux, trois. Bon. Tout le monde est là. Alors on peut éteindre la lampe et dormir.' },
  hamon: { invite: 'A seventy-nine year old French country priest, soft hoarse voice, slow, malicious humour', ancre: 'Entrez, entrez, la porte ne ferme plus depuis longtemps. Asseyez-vous près des cierges, c’est là qu’il fait le moins froid.' },
  vial: { invite: 'A sixty year old French school teacher, clear patient voice, careful articulation, kind and a little ironic', ancre: 'Rangez vos cahiers, s’il vous plaît, et taillez vos crayons. La meilleure question de la journée est toujours la dernière.' },
  fernand: { invite: 'A sixty-five year old French garage mechanic, gruff low smoker voice, laconic, big heart', ancre: 'Ça tourne pas rond, mais ça tourne. Passe-moi la clé de douze. Non, l’autre. Voilà. Tu vois, quand tu veux.' },
  nina: { invite: 'A seven year old French girl, high bright child voice, very serious and quick', ancre: 'Moi je m’appelle Nina, et j’ai compté toutes les marches. Il y en a quarante et une. Tu veux voir mon chat ?' },
  enfant: { invite: 'A ten year old French boy, clear child voice, dreamy, reading aloud', ancre: 'Quand je serai grand, je marcherai jusqu’au bout de la ville, et je regarderai derrière toutes les portes.' },
  odette: { invite: 'A fifty-five year old French station master woman, crisp firm voice, wry, organised', ancre: 'Le seize heures douze est annoncé avec un léger retard. Les voyageurs sont priés de garder leur billet et leur calme.' },
  rosalie: { invite: 'A fifteen year old French teenage girl, small clear voice, very serious, whispering into a radio', ancre: 'Ici Rosalie. Il fait gris, il y a du vent, et je vois quelqu’un marcher du côté de la gare. Il a l’air gentil.', effet: 'radio' },
  emile: { invite: 'A forty-five year old French mason in the nineteen sixties, solid earthy voice, proud, rural accent', ancre: 'Du bon béton, ça ne se presse pas. On coule, on attend, on arrose. Et dans cent ans, ce sera encore là.' },
  morvan: { invite: 'A fifty-eight year old French grocer, round generous voice, talkative, practical', ancre: 'Servez-vous, servez-vous, on verra ça plus tard. Et prenez du pain, il est d’hier, mais il est bon quand même.' },
  aubry: { invite: 'A fifty year old French pharmacist woman, sharp intelligent voice, controlled anger, elegant', ancre: 'J’ai rangé les flacons par ordre d’urgence. Si quelqu’un proteste, dites-lui de venir me voir. J’ai le temps.' },
  rolland: { invite: 'A fifty year old French gendarme, sober low voice, weary, remorseful, reading his own notes', ancre: 'Rien à signaler. C’est ce que j’ai écrit tous les soirs, pendant vingt ans, et ce n’était jamais tout à fait vrai.' },
  pere: { invite: 'A sixty-five year old French officer in the nineteen seventies, stern hoarse voice, formal', ancre: 'Tu feras comme j’ai fait. Tu fermeras à clé, tu garderas la clé, et tu ne demanderas rien à personne.' },
  releveur: { invite: 'A sixty year old French water worker, slow mumbling low voice, curious, countryside', ancre: 'Moi, je relève les compteurs, je ne fais pas les questions. Mais quarante litres toutes les nuits, ça fait réfléchir.' },
  foyer: { invite: 'A forty year old French woman at home, smiling warm voice, light, a little rushed', ancre: 'Mets la table, s’il te plaît, et n’oublie pas le sel. On mange dans dix minutes, enfin, si le four veut bien.' },
  alerte: { invite: 'An official French male radio announcer, grave neutral voice, slow, perfectly articulated emergency broadcast', ancre: 'Ceci est un message du service national d’alerte. Restez à l’écoute. Gardez votre calme et suivez les consignes.', effet: 'radio' },
  rodeur: { invite: 'A rough thirty year old French man, hoarse nasal voice, nervous, violent', ancre: 'Bouge pas, je te dis. On fait vite, on prend ce qu’il y a, et on se tire. T’as entendu ce bruit, là-bas ?', effet: 'masque' },
  rodeur2: { invite: 'A nineteen year old French man, thin anxious voice, hungry, trying to sound tough', ancre: 'Moi, j’y vais pas tout seul, là-dedans. La dernière fois, il y avait quelqu’un. Il nous regardait, il disait rien.', effet: 'masque' },
};
/** Ce qui se crie dans la rue. Tiré au hasard, jamais deux fois de suite. */
export const CRIS = {
  alerte: ['Y a quelqu’un, là ?', 'T’as entendu ?', 'Montre-toi. Je sais que t’es là.', 'Ça a bougé, là-bas.'],
  chasse: ['Là ! Il est là !', 'Ton sac ! Donne-moi ton sac !', 'Cours pas, ça sert à rien !', 'Reviens ici ! On va pas te faire de mal !', 'Il a à manger, attrapez-le !'],
  perdu: ['Où il est passé ?', 'Laisse tomber. Il reviendra.', 'Je l’avais. Je l’avais, là.'],
  fuite: ['Ça va, ça va, je m’en vais !', 'Arrête ! Arrête, je me tire !', 'T’es malade, toi !'],
  coup: ['Aïe !', 'Ah !', 'Lâche ça !'],
} as const;
/** La radio de la maison, pendant l'alerte : à dire quand il reste tant de secondes. */
export const ALERTE: [number, string][] = [
  [350, 'Ceci n’est pas un exercice. Je répète : ceci n’est pas un exercice. Rejoignez un abri. Prenez de l’eau, prenez à manger. Vous avez six minutes.'], [300, 'Cinq minutes.'], [240, 'Quatre minutes. Ne prenez pas la route. Restez chez vous. Descendez.'], [180, 'Trois minutes.'], [120, 'Deux minutes. Emportez de l’eau. Fermez derrière vous.'], [60, 'Une minute. Laissez tout. Descendez.'], [30, 'Trente secondes.'], [10, 'Dix secondes. Bonne chance à tous.'],
];
/** À travers la porte, avant qu'on ouvre. */
export const DERRIERE: Record<string, string[]> = {
  sofia: ['Il y a quelqu’un ? S’il vous plaît.', 'Je sais que vous êtes là. Je ne veux pas entrer.'], marcel: ['C’est Marcel ! D’en face !', 'Je tape doucement, hein. C’est du bon béton.'], anselme: ['Commerce de détail !', 'C’est ouvert ou c’est fermé ?'], corbeau: ['Ouvrez.', 'On a tout notre temps.'], ines: ['Aidez-moi... Fermez derrière moi...'], lea: ['C’est l’infirmière. Quelqu’un est malade ?'], blaise: ['Facteur !', 'Courrier !'], faux: ['Armée ! Ouvrez !', 'Allez, on évacue !'], morel: ['Il y a quelqu’un ? Je ne resterai pas longtemps.'], vasseur: ['Hirondelle. Je répète : hirondelle.'], pilote: ['Dix minutes, pas une de plus !'], rodeur: ['...On vient pas pour ça. Ouvrez.'],
};
/** Voix d'un personnage du jeu. */
export const VOIX_DE: Record<string, string> = { theo: 'enfant', eleve: 'enfant', voyageur: 'narrateur', voyageuse: 'narrateur' };
/** Même texte, quelle que soit la typographie. */
export const uni = (t: string): string => t.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
