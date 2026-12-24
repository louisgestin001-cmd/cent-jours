// Matières réalistes synthétisées par src/cpp-matieres : deux tableaux de textures 512² x 16, avec mipmaps.
import * as THREE from 'three';
import type { Globals } from './Globals.ts';
import { fichier } from '../core/fichiers.ts';
/** Indice de couche, identique dans le générateur C++ et dans les shaders. */
export enum Matiere { Herbe, Humus, Sable, Vase, Galets, RocheLitee, Granit, Mousse, Ecorce, Chaume, Planches, Moellons, Enduit, Tuiles, Tole, Paves }
const S = 512, N = 16;
async function strip(path: string): Promise<Uint8Array<ArrayBuffer>> {
  const b = await createImageBitmap(new Blob([await fichier(path)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'), out = new Uint8Array(S * S * N * 4); c.width = c.height = S; const x = c.getContext('2d', { willReadFrequently: true })!;
  for (let k = 0; k < N; k++) { x.drawImage(b, 0, k * S, S, S, 0, 0, S, S); out.set(x.getImageData(0, 0, S, S).data, k * S * S * 4); } b.close(); return out;
}
let once: Promise<void> | null = null;
/** Charge une fois pour toutes ; à attendre avant d'afficher un monde qui s'en sert. */
export function loadMatieres(g: Globals, aniso = 8): Promise<void> {
  return once ??= Promise.all([strip('tex/albedo.jpg'), strip('tex/relief.jpg')]).then(([a, b]) => { const mk = (d: Uint8Array<ArrayBuffer>, srgb: boolean) => { const t = new THREE.DataArrayTexture(d, S, S, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; }; g.uMatA.value = mk(a, true); g.uMatB.value = mk(b, false); }).catch((e: unknown) => { once = null; throw e; });
}
