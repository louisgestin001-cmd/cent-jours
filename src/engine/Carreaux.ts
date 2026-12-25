// Rendu léger : cuit une fois les matières du décor dans un tableau de textures. Voir shaders/cuisson.ts.
import * as THREE from 'three';
import { CUIRE_FS, CUIRE_VS } from '../shaders/cuisson.ts';
import { diag } from '../core/diag.ts';
import { CARREAUX } from '../shaders/tuiles.ts';
import { material, u } from './Globals.ts';
import type { Renderer } from './Renderer.ts';
export function cuireCarreaux(R: Renderer, taille = 1024): void {
  const t = new THREE.WebGLArrayRenderTarget(taille, taille, CARREAUX.length, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const m = material(R.g, CUIRE_VS, CUIRE_FS, { uM: u(0), uSol: u(0), uCar: u(new THREE.Vector3()) }, { depthTest: false, depthWrite: false }); t.texture.generateMipmaps = false;
  CARREAUX.forEach((c, i) => { m.uniforms.uM.value = c.m; m.uniforms.uSol.value = c.sol ? 1 : 0; m.uniforms.uCar.value.set(c.w, c.h, c.y ?? 2); R.g.uApres.value = c.m === 15 ? 1 : 0; m.uniformsNeedUpdate = true; if (i === CARREAUX.length - 1) t.texture.generateMipmaps = true; R.plein(m, t, i); });
  R.g.uApres.value = 0; R.g.uCarreaux.value = t.texture; m.dispose(); try { controler(R.gl, t.texture, taille); } catch (e) { diag.erreur(e, 'matières'); }
}
/** Certaines puces mobiles ratent les versions réduites d'un tableau de textures : le sol, vu de biais, ne lit presque que celles-là. On relit la
 *  plus petite ; si elle ne ressemble pas à la matière, on refait toutes les réductions à la main. */
function controler(R: THREE.WebGLRenderer, tex: THREE.Texture, taille: number): void {
  const g = R.getContext() as WebGL2RenderingContext, id = (R.properties.get(tex) as { __webglTexture: WebGLTexture }).__webglTexture, f = g.createFramebuffer(), n = Math.log2(taille); g.bindFramebuffer(g.FRAMEBUFFER, f);
  const lire = (niveau: number, couche: number, L: number): Uint8Array | null => { g.framebufferTextureLayer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, id, niveau, couche); if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) return null; const D = new Uint8Array(L * L * 4); g.readPixels(0, 0, L, L, g.RGBA, g.UNSIGNED_BYTE, D); return D; };
  const moyenne = (D: Uint8Array): number[] => { const s = [0, 0, 0, 0]; for (let i = 0; i < D.length; i++) s[i & 3] += D[i]; return s.map(v => v / (D.length / 4)); }, ecart = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  let pire = 0; for (const k of [1, 9, CARREAUX.length - 1]) { const a = lire(0, k, taille), b = lire(n, k, 1), c = lire(3, k, taille >> 3); pire = Math.max(pire, a && b && c ? Math.max(ecart(moyenne(a), [...b]), ecart(moyenne(a), moyenne(c))) : 255); }
  if (pire > 14) { g.bindTexture(g.TEXTURE_2D_ARRAY, id); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); for (let k = 0; k < CARREAUX.length; k++) { let D = lire(0, k, taille), L = taille; if (!D) break; for (let v = 1; v <= n; v++) { const M = L >> 1, E = new Uint8Array(M * M * 4); for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) for (let c = 0; c < 4; c++) { const i = (y * 2 * L + x * 2) * 4 + c; E[(y * M + x) * 4 + c] = (D[i] + D[i + 4] + D[i + L * 4] + D[i + L * 4 + 4] + 2) >> 2; } g.texSubImage3D(g.TEXTURE_2D_ARRAY, v, 0, 0, k, M, M, 1, g.RGBA, g.UNSIGNED_BYTE, E); D = E; L = M; } } }
  diag.info += ` | matières : écart ${Math.round(pire)}${pire > 14 ? ', refaites à la main' : ''}`; g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); R.resetState();
}
