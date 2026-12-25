// Rendu léger : quelles matières sont cuites, en carreaux de quelle taille, et avec quelle rugosité.
import * as THREE from 'three';
/** Un carreau : matière cuite (`Mat`), taille en mètres, sol ou mur, hauteur au-dessus du plancher au moment de cuire. */
export interface Carreau { m: number; w: number; h: number; sol?: boolean; y?: number }
// Les tailles tombent juste sur les motifs : lames, damier, briques, planches de coffrage. L'ordre fait les numéros de couche plus bas.
export const CARREAUX: Carreau[] = [{ m: 1, w: 4, h: 4 }, { m: 10, w: 4.05, h: 4, sol: true }, { m: 11, w: 3.96, h: 3.96, sol: true }, { m: 12, w: 8 / 3.342, h: 2.5 }, { m: 13, w: 3, h: 3 }, { m: 18, w: 2.4, h: 2.4, y: 1 }, { m: 14, w: 2, h: 2, sol: true }, { m: 17, w: 3.4, h: 3.4 }, { m: 28, w: 2.82, h: 2.808 },
  { m: 20, w: 5.2, h: 4.3, sol: true }, { m: 21, w: 3.6, h: 3.6, sol: true }, { m: 30, w: 3.72, h: 3.72 }, { m: 23, w: 4.8, h: 4.8, sol: true }, { m: 24, w: 4.8, h: 4.8 }, { m: 25, w: 3.2, h: 3.2 }, { m: 26, w: 3.1416, h: 3.1 }, { m: 27, w: 3.4, h: 3.4, sol: true }, { m: 29, w: 2.4, h: 2.4, sol: true }, { m: 15, w: 3.4, h: 3.4, sol: true }];
const RUDE: Record<number, number> = { 10: 0.42, 11: 0.2, 12: 0.86, 13: 0.68, 14: 1, 15: 0.95, 17: 0.9, 18: 0.68, 20: 0.82, 21: 0.88, 22: 0.7, 23: 0.42, 24: 0.84, 25: 0.8, 26: 0.55, 27: 0.95, 28: 0.92, 29: 0.9, 30: 0.86, 31: 0.05 };
/** Par matière : couche, 1/largeur, 1/hauteur, rugosité. En uniforme plutôt qu'en constante du shader : les puces mobiles lisent mal les tableaux constants. */
export const TUILES = Array.from({ length: 34 }, (_, m) => { const k = Math.max(0, m === 22 ? 11 : CARREAUX.findIndex(c => c.m === m)), c = CARREAUX[k]; return new THREE.Vector4(k, 1 / c.w, 1 / c.h, RUDE[m] ?? 0.6); });
