// Le casque : session WebXR, position de la tête et des mains, boutons, cadence. Rien ici ne connaît le jeu.
import * as THREE from 'three';
import { LEGER } from '../engine/Leger.ts';
import type { Oeil } from '../engine/Renderer.ts';
export type Cote = 'left' | 'right';
export type Bouton = 'gachette' | 'prise' | 'manche' | 'a' | 'b';
/** Une manette, dans le repère de la pièce. */
export class Manette {
  vue = false; readonly p = new THREE.Vector3(); readonly q = new THREE.Quaternion(); /** visée */ readonly vp = new THREE.Vector3(); readonly vq = new THREE.Quaternion(); /** vitesse de la main, m/s */ readonly v = new THREE.Vector3(); x = 0; y = 0; gachette = 0; prise = 0;
  private etat = new Set<Bouton>(); private avant = new Set<Bouton>(); private pads: Gamepad | null = null; private p0 = new THREE.Vector3(); private neuve = true;
  tenu(b: Bouton): boolean { return this.etat.has(b); } presse(b: Bouton): boolean { return this.etat.has(b) && !this.avant.has(b); } lache(b: Bouton): boolean { return !this.etat.has(b) && this.avant.has(b); }
  lire(f: XRFrame, s: XRInputSource | null, ref: XRReferenceSpace, dt: number): void {
    this.avant = new Set(this.etat); this.etat.clear(); this.pads = s?.gamepad ?? null; const G = s ? (s.gripSpace && f.getPose(s.gripSpace, ref)) || f.getPose(s.targetRaySpace, ref) : null, R = s ? f.getPose(s.targetRaySpace, ref) : null; this.vue = !!G && !!R; if (!G || !R) { this.x = this.y = this.gachette = this.prise = 0; this.neuve = true; return; }
    const a = G.transform, b = R.transform; this.p0.copy(this.p); this.p.set(a.position.x, a.position.y, a.position.z); this.q.set(a.orientation.x, a.orientation.y, a.orientation.z, a.orientation.w); this.vp.set(b.position.x, b.position.y, b.position.z); this.vq.set(b.orientation.x, b.orientation.y, b.orientation.z, b.orientation.w); if (this.neuve) { this.neuve = false; this.v.set(0, 0, 0); } else { const k = 1 - Math.exp(-dt * 28), w = Math.max(dt, 0.004); this.v.x += ((this.p.x - this.p0.x) / w - this.v.x) * k; this.v.y += ((this.p.y - this.p0.y) / w - this.v.y) * k; this.v.z += ((this.p.z - this.p0.z) / w - this.v.z) * k; }
    const P = this.pads, B = P?.buttons, A = P?.axes ?? []; if (!B) return; const on = (i: number, seuil = 0.5) => !!B[i] && (B[i].pressed || B[i].value > seuil), zm = (v: number) => Math.abs(v) < 0.16 ? 0 : (Math.abs(v) - 0.16) / 0.84 * Math.sign(v); this.gachette = B[0]?.value ?? 0; this.prise = B[1]?.value ?? 0; if (on(0, 0.55)) this.etat.add('gachette'); if (on(1, 0.6)) this.etat.add('prise'); if (on(3)) this.etat.add('manche'); if (on(4)) this.etat.add('a'); if (on(5)) this.etat.add('b');
    let x = A[2] ?? 0, y = A[3] ?? 0; if (!x && !y && A.length >= 2 && (B[2]?.pressed || A.length === 2)) { x = A[0]; y = A[1]; } this.x = zm(x); this.y = zm(y);
  }
  /** Petite vibration : force 0 à 1, durée en ms. */
  vibrer(force: number, ms: number): void { const h = (this.pads as unknown as { hapticActuators?: { pulse?: (f: number, d: number) => Promise<unknown> }[] } | null)?.hapticActuators?.[0]; try { void h?.pulse?.(Math.min(1, force), ms)?.catch?.(() => {}); } catch { /* manette sans moteur */ } }
}
const V = new THREE.Vector3(1, 1, 1);
export class Casque {
  session: XRSession | null = null; readonly gauche = new Manette(); readonly droite = new Manette(); /** tête, repère de la pièce */ readonly tete = new THREE.Vector3(0, 1.6, 0); readonly regard = new THREE.Quaternion(); pose = false;
  readonly yeux: (Oeil & { p: THREE.Vector3; q: THREE.Quaternion })[] = []; private couche: XRWebGLLayer | null = null; private ref: XRReferenceSpace | null = null; private cible = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: LEGER }); /** part de l'image du casque qu'on remplit, 0,5 à 1 : le casque agrandit le reste */ part = 1; private repli = 0; /** le casque montre bien nos images */ visible = true;
  /** ce que doit durer une image, ms */ periode = 1000 / 72; autonome = false;
  constructor(private gl: THREE.WebGLRenderer) {}
  static async present(): Promise<boolean> { try { return !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr'); } catch { return false; } }
  /** À appeler depuis un clic. */
  async entrer(quandFini: () => void): Promise<void> {
    const c = this.gl.getContext() as WebGL2RenderingContext, s = await navigator.xr!.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); try {
      await (c as unknown as { makeXRCompatible: () => Promise<void> }).makeXRCompatible(); this.couche = new XRWebGLLayer(s, c, { antialias: true, alpha: false, depth: LEGER, stencil: false, framebufferScaleFactor: 1 }); if (LEGER && 'fixedFoveation' in this.couche) (this.couche as { fixedFoveation: number }).fixedFoveation = 0.8; await s.updateRenderState({ baseLayer: this.couche, depthNear: 0.045, depthFar: 470 }); this.repli = 0; try { this.ref = await s.requestReferenceSpace('local-floor'); } catch { this.ref = await s.requestReferenceSpace('local'); this.repli = 1.6; }
    } catch (e) { void s.end().catch(() => {}); throw e; }
    this.session = s; this.pose = false; this.visible = true; this.autonome = /OculusBrowser|Quest|Pico|Wolvic|Android/i.test(navigator.userAgent); s.addEventListener('visibilitychange', () => { this.visible = s.visibilityState === 'visible'; }); s.addEventListener('end', () => { this.session = null; this.couche = null; this.yeux.length = 0; this.gl.setRenderTarget(null); quandFini(); });
    const X = s as unknown as { supportedFrameRates?: Float32Array; frameRate?: number; updateTargetFrameRate?: (n: number) => Promise<void> }, F = X.supportedFrameRates; if (F?.length && X.updateTargetFrameRate) { const f = [...F].includes(72) ? 72 : F[0]; try { await X.updateTargetFrameRate(f); } catch { /* la cadence reste celle du casque */ } this.periode = 1000 / f; } else this.periode = 1000 / (X.frameRate || 90);
  }
  sortir(): void { void this.session?.end().catch(() => {}); }
  /** Taille d'un œil dans l'image du casque, en pixels. */
  get taille(): [number, number] { const v = this.yeux[0]?.vue; return v ? [v.width, v.height] : [this.couche ? this.couche.framebufferWidth / 2 : 1024, this.couche?.framebufferHeight ?? 1024]; }
  get direct(): boolean { return !!this.couche?.framebuffer; }
  /** Lit tout ce que le casque sait à cette image. Faux si la tête est perdue. */
  lire(f: XRFrame, dt: number): boolean {
    const s = this.session, r = this.ref, L = this.couche; if (!s || !r || !L) return false; let g: XRInputSource | null = null, d: XRInputSource | null = null; for (const i of s.inputSources) { if (i.targetRayMode !== 'tracked-pointer') continue; if (i.handedness === 'left') g ??= i; else d ??= i; } this.gauche.lire(f, g, r, dt); this.droite.lire(f, d, r, dt); const P = f.getViewerPose(r); if (!P) return this.pose = false;
    const t = P.transform; this.tete.set(t.position.x, t.position.y + this.repli, t.position.z); this.regard.set(t.orientation.x, t.orientation.y, t.orientation.z, t.orientation.w); if (this.repli) for (const m of [this.gauche, this.droite]) if (m.vue) { m.p.y += this.repli; m.vp.y += this.repli; }
    let n = 0; for (const v of P.views) { if (LEGER) (v as unknown as { requestViewportScale?: (n: number) => void }).requestViewportScale?.(this.part); const w = L.getViewport(v); if (!w || !w.width) continue; let o = this.yeux[n]; if (!o) { o = this.yeux[n] = { cam: new THREE.PerspectiveCamera(), vue: { x: 0, y: 0, width: 1, height: 1 }, p: new THREE.Vector3(), q: new THREE.Quaternion() }; o.cam.matrixAutoUpdate = true; } n++; o.vue = { x: w.x, y: w.y, width: w.width, height: w.height }; o.cam.projectionMatrix.fromArray(v.projectionMatrix); o.cam.projectionMatrixInverse.copy(o.cam.projectionMatrix).invert(); const a = v.transform; o.p.set(a.position.x, a.position.y + this.repli, a.position.z); o.q.set(a.orientation.x, a.orientation.y, a.orientation.z, a.orientation.w); }
    this.yeux.length = n; return this.pose = n > 0;
  }
  /** Place les deux yeux dans le monde. */
  placer(origine: THREE.Vector3, cap: THREE.Quaternion): void { for (const o of this.yeux) { o.cam.position.copy(o.p).applyQuaternion(cap).add(origine); o.cam.quaternion.copy(cap).multiply(o.q); o.cam.scale.copy(V); o.cam.updateMatrixWorld(true); } }
  /** Dirige le dessin vers l'image du casque, dans la part d'un œil. */
  readonly viser = (v: Oeil['vue']): void => {
    const L = this.couche!, fb = L.framebuffer as WebGLFramebuffer | null; if (fb) { const t = this.cible; (this.gl as unknown as { setRenderTargetFramebuffer: (t: THREE.WebGLRenderTarget, f: WebGLFramebuffer) => void }).setRenderTargetFramebuffer(t, fb); t.viewport.set(v.x, v.y, v.width, v.height); t.scissor.set(v.x, v.y, v.width, v.height); t.scissorTest = true; this.gl.setRenderTarget(t); }
    else { this.gl.setViewport(v.x, v.y, v.width, v.height); this.gl.setScissor(v.x, v.y, v.width, v.height); this.gl.setRenderTarget(null); }
  };
}
