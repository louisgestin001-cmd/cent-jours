// Uniforms partagés par référence : une écriture ici se voit dans tous les matériaux.
import * as THREE from 'three';
import { TUILES } from '../shaders/tuiles.ts';
export const u = <T>(value: T) => ({ value });
const v3 = () => u(new THREE.Vector3()), tx = () => u<THREE.Texture | null>(null);
export function createGlobals() {
  return {
    uTime: u(0), uWater: u(-60), uSunRadius: u(0.012), uReflectPass: u(0), uOutX: u(1e6), uDynShade: u(1), uCaustic: u(0), uClear: u(0), uSpace: u(0), uHaze: u(0.012), uRes: u(new THREE.Vector2(1, 1)),
    uSunDir: u(new THREE.Vector3(0, 1, 0)), uSunE: v3(), uZenith: v3(), uHorizon: v3(), uGround: v3(),
    uShStatic: tx(), uShStaticZ: tx(), uShStaticM: u(new THREE.Matrix4()), uShStaticI: v3(), uShDyn: tx(), uShDynZ: tx(), uShDynM: u(new THREE.Matrix4()), uShDynI: v3(),
    uProbeR: tx(), uProbeG: tx(), uProbeB: tx(), uProbeO: v3(), uProbeS: v3(), uProbeH: v3(),
    uProbe2R: tx(), uProbe2G: tx(), uProbe2B: tx(), uProbe2O: v3(), uProbe2S: v3(), uProbe2H: v3(), /** volume de la grille fine */ uProbe2A: u(new THREE.Vector3(1e6, 1e6, 1e6)), uProbe2Z: u(new THREE.Vector3(-1e6, -1e6, -1e6)),
    uHeight: tx(), uHeightR: u(new THREE.Vector4()), uMatA: tx(), uMatB: tx(), uBruit: tx(), /** rendu léger : matières cuites ; par matière : couche, 1/largeur, 1/hauteur, rugosité */ uCarreaux: tx(), uTuiles: u(TUILES), uLightmap: tx(), uKeyMix: u(new THREE.Vector3(0, 1, 0)), /** planche des enseignes, étiquettes et affiches */ uPlanche: tx(),
    /** 1 : dehors, vrai ciel ; 0 : sous terre */ uCote: u(0), uCouvert: tx(), uFeuilles: tx(), uFoyer: u(new THREE.Vector4()), uPresse: u(Array.from({ length: 12 }, () => new THREE.Vector4(0, -99, 0, 0))),
    uReflection: tx(), uReflMat: u(new THREE.Matrix4()), uNZ: tx(),
    /** la ville : 1 quand on y est ; une ligne par bâtiment, sondes de tous les modèles, part de ciel vue depuis la rue, ciel en harmoniques, bâtiment où l'on se trouve (-1 : dehors) */ uVille: u(0), uBats: tx(), uJour: tx(), uJourR: u(new THREE.Vector4(0, 0, 1, 1)), uCielR: u(new THREE.Vector4()), uCielG: u(new THREE.Vector4()), uCielB: u(new THREE.Vector4()), uBatIci: u(-1),
    /** 0 avant l'explosion, 1 après : cendres, murs troués, végétation morte */ uApres: u(0), /** lampes et lampes de secours : couleur du moment */ uLampe: u(new THREE.Vector3(1, 1, 1)), uUrgence: v3(),
    /** torche : position + force, direction */ uTorche: u(new THREE.Vector4()), uTorcheD: u(new THREE.Vector3(0, 0, -1)), /** lueur ponctuelle (feu, éclair) : position + force, couleur */ uLueur: u(new THREE.Vector4()), uLueurC: u(new THREE.Vector3(1, 0.6, 0.3)),
    /** sous terre : plafonniers (x, z, rayon, force) qui découpent la lumière du haut en ronds ; w = 0 : inutilisé */ uPlafonniers: u(Array.from({ length: 10 }, () => new THREE.Vector4())), /** au-dessus de cette cote, rien ne porte ombre (plafond de l'abri) */ uPlafond: u(1e6),
    /** rendu léger : exposition, densité de l'air, soleil visible dans l'air ; teinte d'écran ; ambiance là où est l'œil */ uExpo: u(new THREE.Vector4(1, 0, 0, 0)), uTeinteG: u(new THREE.Vector3(1, 1, 1)), uAir: v3(),
  };
}
export type Globals = ReturnType<typeof createGlobals>;
type Uniforms = Record<string, THREE.IUniform>;
/** Devant tous les shaders. GLSL laisse « indéfinis » smoothstep à bornes inversées et pow d'un nombre négatif : les PC s'en sortent, la puce du Quest
 *  répond autre chose (chaussée toute blanche, taches dans la lampe). Les bornes inversées servent partout ici : on écrit donc la formule. */
const SUR = /* glsl */`
float lisser(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
vec2 lisser(vec2 a,vec2 b,vec2 x){ vec2 t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
vec2 lisser(float a,float b,vec2 x){ vec2 t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
vec3 lisser(vec3 a,vec3 b,vec3 x){ vec3 t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
vec3 lisser(float a,float b,vec3 x){ vec3 t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float carre(float x){ return x*x; }
#define smoothstep lisser
`;
export function material(g: Globals, vs: string, fs: string, own: Uniforms = {}, extra: THREE.ShaderMaterialParameters = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SUR + vs, fragmentShader: SUR + fs, uniforms: { ...g, ...own }, toneMapped: false, ...extra });
}
