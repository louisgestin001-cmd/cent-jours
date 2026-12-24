// Contrats entre le moteur, les décors et le calcul de lumière.
export type Vec3 = [number, number, number];
/** Clé de lumière : 24 flottants, même ordre que `struct Light` dans gi_core.hpp. */
export interface LightKey {
  sunDir: Vec3; sunE: Vec3; zenith: Vec3; horizon: Vec3; ground: Vec3; sunRadius: number;
  /** Multiplicateur des lampes (albédo 10 + émission) puis des lampes de secours (albédo 1000 + émission). */
  lampe: Vec3; urgence: Vec3;
}
/** Grille de sondes. `box` : volume où elle prime sur la grille du monde (l'intérieur d'un bâtiment). */
export interface ProbeGridSpec { origin: Vec3; cell: Vec3; dims: Vec3; box: [Vec3, Vec3] }
export interface BakedGI { keys: number; size: number; lightmaps: Uint32Array; /** par grille : clés x sondes x 12 */ probes: Float32Array[] }
/** Matières du décor cuit, lues par surf() dans shaders/surfaces.ts. */
export enum Mat { Plaster = 1, Parquet = 10, Carrelage, PapierPeint, Peinture, Moquette, Pelouse, Coupe, Crepi, Faience, /** lampe : albédo = 10 + lumière émise */ Lampe, Bitume, Trottoir, Beton, SolBeton, Toit, Planches, Tole, Gravats, Brique, Dalles, BetonBrut, /** vitre des façades */ Vitre, /** eau du large, animée */ Mer, Sable, /** vu du seul baker */ Fantome = 99 }
export interface StaticScene {
  positions: Float32Array; normals: Float32Array; lmUV: Float32Array; uv: Float32Array; mat: Float32Array; albedo: Float32Array;
  /** altitude du plancher et numéro de pièce, par sommet */ lieu: Float32Array; /** premier sommet et premier indice de chaque carreau */ debut: Uint32Array; debutI: Uint32Array; index: Uint32Array; triChart: Uint32Array; lightmapSize: number; probes: ProbeGridSpec[]; keys: LightKey[];
}
