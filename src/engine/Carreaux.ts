// Rendu léger : cuit une fois les matières du décor dans un tableau de textures. Voir shaders/cuisson.ts.
import * as THREE from 'three';
import { CUIRE_FS, CUIRE_VS } from '../shaders/cuisson.ts';
import { CARREAUX } from '../shaders/surfaces-leger.ts';
import { material, u } from './Globals.ts';
import type { Renderer } from './Renderer.ts';
export function cuireCarreaux(R: Renderer, taille = 1024): void {
  const t = new THREE.WebGLArrayRenderTarget(taille, taille, CARREAUX.length, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const m = material(R.g, CUIRE_VS, CUIRE_FS, { uM: u(0), uSol: u(0), uCar: u(new THREE.Vector3()) }, { depthTest: false, depthWrite: false }); t.texture.generateMipmaps = false;
  CARREAUX.forEach((c, i) => { m.uniforms.uM.value = c.m; m.uniforms.uSol.value = c.sol ? 1 : 0; m.uniforms.uCar.value.set(c.w, c.h, c.y ?? 2); R.g.uApres.value = c.m === 15 ? 1 : 0; m.uniformsNeedUpdate = true; if (i === CARREAUX.length - 1) t.texture.generateMipmaps = true; R.plein(m, t, i); });
  R.g.uApres.value = 0; R.g.uCarreaux.value = t.texture; m.dispose();
}
