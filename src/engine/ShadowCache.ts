// Ombres du soleil : carte statique 2048² en cache (redessinée seulement si le soleil ou le décor change)
// et carte dynamique resserrée sur les entités mobiles, redessinée à chaque image.
import * as THREE from 'three';
import { DEPTH_FS, DEPTH_VS } from '../shaders/surfaces.ts';
import type { Globals } from './Globals.ts';
import { LEGER } from './Leger.ts';

class SunMap {
  readonly rt: THREE.WebGLRenderTarget; readonly cam = new THREE.OrthographicCamera(); renders = 0;
  constructor(readonly size: number) {
    const d = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    this.rt = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: d, generateMipmaps: false });
  }
  frame(center: THREE.Vector3, radius: number, dir: THREE.Vector3, depth: number): void {
    const c = this.cam; c.left = c.bottom = -radius; c.right = c.top = radius; c.near = 0; c.far = depth;
    // Accrochage au texel pour éviter le scintillement quand le cadre suit une créature
    c.up.set(0, Math.abs(dir.y) > 0.98 ? 0 : 1, Math.abs(dir.y) > 0.98 ? 1 : 0); c.position.set(0, 0, 0); c.lookAt(dir.clone().negate()); c.updateMatrixWorld();
    const p = center.clone().applyMatrix4(new THREE.Matrix4().copy(c.matrixWorld).invert()), s = (2 * radius) / this.size; p.x = Math.round(p.x / s) * s; p.y = Math.round(p.y / s) * s;
    c.position.copy(p.applyMatrix4(c.matrixWorld)).addScaledVector(dir, depth / 2); c.updateMatrixWorld(true); c.updateProjectionMatrix(); c.matrixWorldInverse.copy(c.matrixWorld).invert();
  }
  matrix(out: THREE.Matrix4): void { out.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse); }
}
export class ShadowCache {
  still = new SunMap(2048); readonly moving = new SunMap(1024); private dirty = true; readonly area = { center: new THREE.Vector3(1.5, 1.8, 0), radius: 12.5, depth: 60 };
  readonly depthMat: THREE.ShaderMaterial;
  constructor(private g: Globals) {
    const g0 = g; this.depthMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DEPTH_VS, fragmentShader: DEPTH_FS, side: THREE.DoubleSide, uniforms: { uFeuilles: g0.uFeuilles, uApres: g0.uApres, uPlafond: g0.uPlafond }, polygonOffset: true, polygonOffsetFactor: 1.2, polygonOffsetUnits: 2 });
    g.uShStatic.value = this.still.rt.depthTexture; g.uShStaticZ.value = this.still.rt.texture; g.uShDyn.value = this.moving.rt.depthTexture; g.uShDynZ.value = this.moving.rt.texture;
  }
  invalidate(): void { this.dirty = true; } get sale(): boolean { return this.dirty; }
  /** Finesse des ombres du décor. */
  taille(n: number): void { if (n === this.still.size) return; this.still.rt.dispose(); this.still = new SunMap(n); this.g.uShStatic.value = this.still.rt.depthTexture; this.g.uShStaticZ.value = this.still.rt.texture; this.dirty = true; }
  private draw(r: THREE.WebGLRenderer, m: SunMap, scene: THREE.Scene, more?: THREE.Scene): void {
    const caches: THREE.Object3D[] = []; scene.traverse(x => { if (x.userData.noShadow && x.visible) { x.visible = false; caches.push(x); } }); const o = scene.overrideMaterial, col = new THREE.Color(), al = r.getClearAlpha(); r.getClearColor(col); scene.overrideMaterial = this.depthMat;
    r.setRenderTarget(m.rt); r.setClearColor(0xffffff, 1); r.clear(true, true, false); r.render(scene, m.cam); scene.overrideMaterial = o; for (const x of caches) x.visible = true; if (more) { const off: THREE.Object3D[] = []; more.traverse(x => { if (x.userData.noShadow && x.visible) { x.visible = false; off.push(x); } }); more.overrideMaterial = this.depthMat; r.render(more, m.cam); more.overrideMaterial = null; for (const x of off) x.visible = true; } r.setClearColor(col, al); m.renders++;
  }
  update(r: THREE.WebGLRenderer, still: THREE.Scene, moving: THREE.Scene, bounds: THREE.Sphere, glass?: THREE.Scene): void {
    const g = this.g, dir = g.uSunDir.value;
    if (this.dirty) { const a = this.area; this.still.frame(a.center, a.radius, dir, a.depth); this.draw(r, this.still, still); this.still.matrix(g.uShStaticM.value); g.uShStaticI.value.set(2 * a.radius, a.depth, 1 / this.still.size); this.dirty = false; }
    if (LEGER) return; const R = Math.max(0.8, bounds.radius * 1.15); this.moving.frame(bounds.center, R, dir, R * 8); this.draw(r, this.moving, moving, glass); this.moving.matrix(g.uShDynM.value); g.uShDynI.value.set(2 * R, R * 8, 1 / this.moving.size);
  }
}
