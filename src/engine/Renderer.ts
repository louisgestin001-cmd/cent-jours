// Orchestration d'une image : ombres -> réflexion planaire -> G-buffer éclairé -> SSAO -> composition
// -> eau -> volumétrique -> particules -> exposition -> bloom -> ACES -> anticrénelage.
import * as THREE from 'three';
import { bruit } from './Bruit.ts';
import { diag } from '../core/diag.ts';
import { LEGER, MOBILE } from './Leger.ts';
import * as P from '../shaders/post.ts';
import { SKY_FS, SKY_VS } from '../shaders/surfaces.ts';
import { createGlobals, material, u, type Globals } from './Globals.ts';
import { ShadowCache } from './ShadowCache.ts';

export type View = 'final' | 'direct' | 'indirect' | 'normales' | 'ssao' | 'volume' | 'reflet';
export interface Quality { scale: number; samples: number }
/** Un œil du casque : sa caméra (projection décentrée) et sa part de l'image envoyée au casque. */
export interface Oeil { cam: THREE.PerspectiveCamera; vue: { x: number; y: number; width: number; height: number } }
const HF = THREE.HalfFloatType, /** le noir du casque : jamais tout à fait noir, pour le distinguer d'un casque éteint */ PENOMBRE = new THREE.Color().setRGB(0.035, 0.032, 0.029, THREE.LinearSRGBColorSpace);
/** Un objet de `still` peut poser `userData.avant` : appelé avant chaque passe avec la caméra qui va le dessiner (tri, niveaux de détail, visibilité). */
export type Avant = (cam: THREE.PerspectiveCamera, passe: 'ombre' | 'vue') => void;

export class Renderer {
  readonly gl: THREE.WebGLRenderer; readonly g: Globals = createGlobals(); readonly shadows: ShadowCache;
  readonly still = new THREE.Scene(); readonly moving = new THREE.Scene(); readonly glow = new THREE.Scene(); /** Corps translucides : réfractent le décor déjà composé, eau comprise. */ readonly glass = new THREE.Scene(); /** x : distance nette, y : force (0 = coupé). */ readonly focus = new THREE.Vector2(10, 0); /** 1 : dehors ; 0 : sous terre */ cote = 0; private sky = new THREE.Scene(); 
  /** x : rayonnement (grésillement), y : blessure, z : grain, w : flash blanc */ readonly effets = new THREE.Vector4(0, 0, 0.35, 0); readonly teinte = new THREE.Vector3(1, 1, 1); /** x : fondu au noir, y : plancher d'adaptation de l'oeil (log2), z : part de l'adaptation */ readonly noir = new THREE.Vector3(0, -5, 1);
  readonly bounds = new THREE.Sphere(new THREE.Vector3(), 1); view: View = 'final'; exposure = 0; density = 0.0062;
  private W = 0; private H = 0; private q: Quality = { scale: 1, samples: 0 };
  private gb!: THREE.WebGLRenderTarget; private hdrA!: THREE.WebGLRenderTarget; private hdrB!: THREE.WebGLRenderTarget; private hdrC!: THREE.WebGLRenderTarget; readonly uScene = u<THREE.Texture | null>(null); private ldr!: THREE.WebGLRenderTarget;
  private aoA!: THREE.WebGLRenderTarget; private aoB!: THREE.WebGLRenderTarget; private volA!: THREE.WebGLRenderTarget; private volB!: THREE.WebGLRenderTarget; private bloom: THREE.WebGLRenderTarget[] = [];
  private lum: THREE.WebGLRenderTarget; private exp: THREE.WebGLRenderTarget[]; private bloomUp: THREE.WebGLRenderTarget[] = [];
  private tri: THREE.Mesh; private fsScene = new THREE.Scene(); private fsCam = new THREE.OrthographicCamera(); 
  private m: Record<string, THREE.ShaderMaterial>; private first = true; private tanF = u(new THREE.Vector2()); private tanC = u(new THREE.Vector2()); /** pas de la lumière dans l'air */ readonly pas = u(30); /** x : 1 dans le casque, y : œillères, z : masque */ readonly casque = new THREE.Vector3(); private grain = 0; /** interface dessinée par-dessus l'image, dans le casque */ readonly dessus = new THREE.Scene(); /** ce dont l'interface a besoin : profondeur du décor, et où elle tombe dans l'image */ readonly uVue = u(new THREE.Vector4()); private camW = u(new THREE.Matrix4());

  constructor(canvas: HTMLCanvasElement) {
    // Sur un casque autonome, le contexte est prévu pour la VR dès sa création : le rendre compatible après coup peut le faire perdre, textures comprises.
    const A = { antialias: LEGER && !globalThis.location.search.includes('aa=0'), alpha: false, depth: LEGER, stencil: false, powerPreference: 'high-performance' as const }, context = MOBILE ? canvas.getContext('webgl2', { ...A, xrCompatible: true } as WebGLContextAttributes) : null;
    this.gl = new THREE.WebGLRenderer({ canvas, ...A, ...(context ? { context: context as WebGL2RenderingContext } : {}) }); this.gl.debug.onShaderError = (g, pr, vs, fs) => { const t = [g.getProgramInfoLog(pr), g.getShaderInfoLog(vs), g.getShaderInfoLog(fs)].filter(Boolean).join(' '); console.error(`shader : ${t}`); diag.erreur(t.slice(0, 400), 'matière'); }; diag.carte(this.gl.getContext() as WebGL2RenderingContext); diag.info = `Rendu ${LEGER ? 'léger' : 'complet'}`;
    const c = this.gl.getContext(); if (!c.getExtension('EXT_color_buffer_float')) throw new Error('EXT_color_buffer_float indisponible'); c.getExtension('OES_texture_float_linear');
    this.gl.autoClear = false; this.gl.info.autoReset = false; this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    const g = this.g; g.uBruit.value = bruit(); this.shadows = new ShadowCache(g);
    const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), material(g, SKY_VS, SKY_FS, {}, { side: THREE.BackSide, depthWrite: false, depthFunc: THREE.LessEqualDepth })); dome.frustumCulled = false; this.sky.add(dome);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.tri = new THREE.Mesh(geo); this.tri.frustumCulled = false; this.fsScene.add(this.tri);
    const T = () => u<THREE.Texture | null>(null), fs = (f: string, own: Record<string, THREE.IUniform> = {}) => material(g, P.FS_VS, f, own, { depthTest: false, depthWrite: false });
    this.m = {
      ssao: fs(P.SSAO_FS, { uTanF: this.tanF, uTanC: this.tanC, uRadius: u(0.55) }), blur: fs(P.BLUR_FS, { uTex: T(), uZ: T(), uDir: u(new THREE.Vector2()), uZComp: u(1) }),
      compose: fs(P.COMPOSE_FS, { uDirect: T(), uIndirect: T(), uAO: T(), uMix: u(new THREE.Vector3(1, 1, 1)) }), copy: fs(P.COPY_FS, { uTex: T() }), dof: fs(P.DOF_FS, { uTex: T(), uFocus: u(this.focus) }),
      vol: fs(P.VOL_FS, { uCamW: this.camW, uTanF: this.tanF, uTanC: this.tanC, uDensity: u(0.017), uPas: this.pas }), volmix: fs(P.VOLMIX_FS, { uTex: T(), uVol: T(), uAmt: u(1), uCamW: this.camW, uTanF: this.tanF, uTanC: this.tanC }),
      lum: fs(P.LUM_FS, { uTex: T() }), adapt: fs(P.ADAPT_FS, { uTex: T(), uPrev: T(), uDt: u(0) }), down: fs(P.BDOWN_FS, { uTex: T(), uFirst: u(0) }), up: fs(P.BUP_FS, { uTex: T(), uBase: T(), uK: u(0.6) }),
      final: fs(P.FINAL_FS, { uTex: T(), uBloom: T(), uExp: T(), uDbg: T(), uBloomK: u(0.055), uEV: u(0), uDebug: u(0), uFx: u(this.effets), uTeinte: u(this.teinte), uNoir: u(this.noir), uTanF: this.tanF, uTanC: this.tanC, uCasque: u(this.casque) }), aa: fs(P.AA_FS, { uTex: T() }),
    };
    this.voile = fs(P.VOILE_FS, { uFx: u(this.effets), uNoir: u(this.noir), uTanF: this.tanF, uTanC: this.tanC, uCasque: u(this.casque) }); Object.assign(this.voile, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.lum = new THREE.WebGLRenderTarget(128, 128, { type: HF, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
    this.exp = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }));
  }
  /** Part de l'herbe dessinée, 0,35 à 1. */ detail = 1;
  resetExposure(): void { this.first = true; }
  get size(): [number, number] { return [this.W, this.H]; }

  resize(cssW: number, cssH: number, dpr: number, q: Quality): void {
    const W = Math.max(2, Math.round(cssW * dpr * q.scale)), H = Math.max(2, Math.round(cssH * dpr * q.scale));
    if (W === this.W && H === this.H && q.samples === this.q.samples) return;
    this.W = W; this.H = H; this.q = q; this.gl.setPixelRatio(1); this.gl.setSize(W, H, false); if (LEGER) return;
    for (const t of [this.gb, this.hdrA, this.hdrB, this.hdrC, this.ldr, this.aoA, this.aoB, this.volA, this.volB, ...this.bloom, ...this.bloomUp]) t?.dispose();
    const rt = (w: number, h: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: HF, depthBuffer: false, ...o });
    this.gb = rt(W, H, { count: 3, depthBuffer: true, samples: q.samples }); this.gb.textures[2].minFilter = this.gb.textures[2].magFilter = THREE.NearestFilter;
    this.hdrA = rt(W, H, { depthBuffer: false }); this.hdrB = rt(W, H); this.hdrC = rt(W, H, { depthBuffer: true }); this.ldr = rt(W, H, { type: THREE.UnsignedByteType });
    this.aoA = rt(W / 2, H / 2); this.aoB = rt(W / 2, H / 2); this.volA = rt(W / 2, H / 2); this.volB = rt(W / 2, H / 2);
    this.bloom = []; this.bloomUp = []; for (let i = 1; i <= 6; i++) { this.bloom.push(rt(W >> i, H >> i)); if (i < 6) this.bloomUp.push(rt(W >> i, H >> i)); }
    this.g.uNZ.value = this.gb.textures[2]; this.first = true;
  }
  private pass(mat: THREE.ShaderMaterial, dst: THREE.WebGLRenderTarget | null, set: Record<string, unknown> = {}): void {
    for (const k in set) mat.uniforms[k].value = set[k]; const w = dst ? dst.width : this.W, h = dst ? dst.height : this.H; this.g.uRes.value.set(w, h);
    this.tri.material = mat; this.gl.setRenderTarget(dst); this.gl.render(this.fsScene, this.fsCam);
  }
  /** Un shader plein cadre dans une couche de texture. */
  plein(mat: THREE.ShaderMaterial, dst: THREE.WebGLRenderTarget, couche: number): void { this.tri.material = mat; this.gl.setRenderTarget(dst, couche); this.gl.render(this.fsScene, this.fsCam); this.gl.setRenderTarget(null); }
  private avant(cam: THREE.PerspectiveCamera, passe: 'ombre' | 'vue'): void { for (const o of this.still.children) (o.userData.avant as Avant | undefined)?.(cam, passe); }
  render(cam: THREE.PerspectiveCamera, dt: number): void { if (LEGER) { this.debut(cam); this.avant(cam, 'vue'); this.regler(cam, dt); this.gl.setRenderTarget(null); this.gl.setClearColor(0, 1); this.gl.clear(); this.passe(cam); return; } this.debut(cam); this.avant(cam, 'vue'); this.image(cam, dt, true); this.pass(this.m.aa, null, { uTex: this.ldr.texture }); }
  /** Les deux yeux d'un casque. Ombres, tri du décor et adaptation de l'œil ne se calculent qu'une fois ; `centre` voit au moins ce que voient les deux yeux. */
  renderCasque(centre: THREE.PerspectiveCamera, yeux: Oeil[], cible: (v: Oeil['vue']) => void, dt: number, miroir: boolean): void {
    if (LEGER) { this.casque.x = 1; this.debut(centre); this.avant(centre, 'vue'); this.regler(centre, dt); const [a, b] = [yeux[0].vue, yeux[yeux.length - 1].vue]; cible({ x: 0, y: 0, width: b.x + b.width, height: a.height }); this.gl.setClearColor(0, 1); this.gl.clear(); for (const o of yeux) { cible(o.vue); this.passe(o.cam); this.uVue.value.set(0, 0, -1, 1); this.gl.render(this.dessus, o.cam); if (this.devant?.visible) { this.gl.clear(false, true, false); this.gl.render(this.devant as unknown as THREE.Scene, o.cam); } } this.casque.x = 0; return; }
    this.grain = this.effets.z; this.effets.z = 0; this.casque.x = 1; this.debut(centre); this.avant(centre, 'vue');
    yeux.forEach((o, i) => { this.image(o.cam, dt, i === 0); this.poser(o, cible, this.ldr.texture); if (i === 0 && miroir) this.pass(this.m.aa, null, { uTex: this.ldr.texture }); }); this.effets.z = this.grain; this.casque.x = 0;
  }
  // ---- rendu léger : une seule passe, droit dans l'image, anticrénelée par le matériel
  /** Lumière moyenne là où est l'œil ; donnée par le monde en cours. */ ambiance: ((p: THREE.Vector3, o: THREE.Vector3) => number) | null = null; private air = 0; private oeil = 0; /** ce qui passe devant l'interface : les mains */ devant: THREE.Object3D | null = null;
  /** L'œil s'habitue : la clarté vient des sondes, pas d'une mesure de l'image, qui coûterait une passe et une attente. */
  private regler(cam: THREE.PerspectiveCamera, dt: number): void {
    const g = this.g, A = g.uAir.value; let d = 0; if (this.ambiance) d = this.ambiance(cam.position, A); else A.set(0.3, 0.3, 0.3);
    // Droite ajustée sur les mesures du rendu complet, dans huit lieux ; dehors, le ciel et la brume entrent dans le champ
    const t = Math.log2(Math.max(1e-4, 0.2126 * A.x + 0.7152 * A.y + 0.0722 * A.z)) * 0.7 - 1.55 + 1.5 * d, k = this.first ? 1 : 1 - Math.exp(-dt * (t > this.oeil ? 2.6 : 1.3)); this.oeil += (t - this.oeil) * k; this.air += (d - this.air) * k; this.first = false;
    const n = this.noir, m = Math.min(4, Math.max(n.y, this.oeil)), e = n.y + 2.5 + (m - n.y - 2.5) * n.z; g.uExpo.value.set(0.17 / 2 ** e * 2 ** this.exposure * 1.6, this.density, this.cote * 0.55 * this.air, 0); g.uTeinteG.value.copy(this.teinte);
  }
  /** Relève la teinte du sol à la verticale d'un point, à exposition fixe : une valeur à comparer d'un appareil à l'autre, notée dans le rapport. */
  sonder(x: number, y: number, z: number): number[] {
    const { gl, g } = this, t = new THREE.WebGLRenderTarget(16, 16, { depthBuffer: true }), c = new THREE.PerspectiveCamera(20, 1, 0.05, 60), D = new Uint8Array(1024), e = g.uExpo.value.clone(), avant = gl.getRenderTarget(); c.position.set(x, y + 2, z); c.rotation.set(-Math.PI / 2, 0, 0); c.updateMatrixWorld(true); c.matrixWorldInverse.copy(c.matrixWorld).invert(); this.debut(c); this.avant(c, 'vue'); g.uExpo.value.set(1, 0, 0, 0); gl.setRenderTarget(t); gl.setClearColor(0, 1); gl.clear(); gl.render(this.still, c); gl.readRenderTargetPixels(t, 0, 0, 16, 16, D); g.uExpo.value.copy(e); gl.setRenderTarget(avant); t.dispose();
    return [0, 1, 2].map(k => { let s = 0; for (let i = k; i < 1024; i += 4) s += D[i]; return Math.round(s / 256); });
  }
  get lumiere(): number { return +this.oeil.toFixed(2); }
  /** Le ciel vient en dernier : il ne coûte que là où il se voit. */
  private passe(cam: THREE.PerspectiveCamera): void {
    const { gl } = this, P = cam.projectionMatrix.elements; cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); gl.render(this.moving, cam); gl.render(this.still, cam); if (this.cote) gl.render(this.sky, cam); gl.render(this.glow, cam);
    const e = this.effets, c = this.casque, n = this.noir; if (n.x > 0 || e.y > 0 || e.w > 0 || c.y > 0.01 || c.z > 0) { this.tanF.value.set(1 / P[0], 1 / P[5]); this.tanC.value.set(P[8], P[9]); this.tri.material = this.voile; gl.render(this.fsScene, this.fsCam); }
  }
  private voile!: THREE.ShaderMaterial;
  /** Rien que du noir et l'interface : pendant un chargement, le casque ne doit jamais rester sans image. */
  noirCasque(yeux: Oeil[], cible: (v: Oeil['vue']) => void, blanc: boolean): void { for (const o of yeux) { cible(o.vue); this.gl.setClearColor(blanc ? 0xfff6e4 : PENOMBRE, 1); this.gl.clearColor(); this.gl.setClearColor(0, 0); this.uVue.value.set(o.vue.x, o.vue.y, -o.vue.width, o.vue.height); o.cam.matrixWorldInverse.copy(o.cam.matrixWorld).invert(); this.gl.render(this.dessus, o.cam); } }
  /** Compile d'avance, sur les fils du pilote, les shaders de ces décors, pendant que l'image continue. Sinon la première image d'un lieu fige tout ; dans le casque, c'est insupportable. */
  async prechauffer(objets: THREE.Object3D[], cam: THREE.PerspectiveCamera): Promise<void> {
    const { gl } = this; if (!gl.getContext().getExtension('KHR_parallel_shader_compile')) return; const cible = gl.getRenderTarget(); if (this.gb) gl.setRenderTarget(this.gb);
    if (!this.chaud) { this.chaud = true; gl.compile(this.sky, cam); for (const m of LEGER ? [this.voile] : Object.values(this.m)) { this.tri.material = m; gl.compile(this.fsScene, this.fsCam); } } for (const o of objets) gl.compile(o, cam, this.still); gl.setRenderTarget(cible);
    const fin = performance.now() + 120000; while (performance.now() < fin && (gl.info.programs as unknown as { isReady(): boolean }[]).some(p => !p.isReady())) await new Promise(r => setTimeout(r, 25));
  } private chaud = false;
  private poser(o: Oeil, cible: (v: Oeil['vue']) => void, tex: THREE.Texture): void {
    const m = this.m.aa; cible(o.vue); m.uniforms.uTex.value = tex; this.g.uRes.value.set(this.W, this.H); this.tri.material = m; this.gl.render(this.fsScene, this.fsCam); this.uVue.value.set(o.vue.x, o.vue.y, o.vue.width, o.vue.height); this.gl.render(this.dessus, o.cam);
  }
  /** Ce qui ne dépend pas de l'œil : ombres du soleil. */
  private debut(cam: THREE.PerspectiveCamera): void {
    const { gl, g } = this; gl.info.reset(); cam.updateMatrixWorld(true); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); g.uCote.value = this.cote; g.uFoyer.value.set(this.bounds.center.x, this.bounds.center.y, this.bounds.center.z, 0); this.avant(cam, 'ombre'); this.shadows.update(gl, this.still, this.moving, this.bounds, this.glass.children.length ? this.glass : undefined);
  }
  /** Une vue complète, jusqu'à `ldr`. `adapte` : cette vue règle l'exposition. */
  private image(cam: THREE.PerspectiveCamera, dt: number, adapte: boolean): void {
    const { gl, g, m } = this, P = cam.projectionMatrix.elements; cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); this.tanF.value.set(1 / P[0], 1 / P[5]); this.tanC.value.set(P[8], P[9]); this.camW.value.copy(cam.matrixWorld);
    g.uRes.value.set(this.W, this.H); gl.setRenderTarget(this.gb); gl.setClearColor(0, 0); gl.clear(); gl.render(this.sky, cam); gl.render(this.still, cam); gl.render(this.moving, cam);
    const nz = this.gb.textures[2], px = new THREE.Vector2();
    this.pass(m.ssao, this.aoA); this.pass(m.blur, this.aoB, { uTex: this.aoA.texture, uZ: null, uDir: px.set(1 / this.aoA.width, 0), uZComp: 1 }); this.pass(m.blur, this.aoA, { uTex: this.aoB.texture, uDir: px.set(0, 1 / this.aoA.height) });
    const only = this.view, mix = m.compose.uniforms.uMix.value as THREE.Vector3; mix.set(only === 'indirect' ? 0 : 1, only === 'direct' ? 0 : 1.35, only === 'direct' || only === 'indirect' ? 0 : 1);
    this.pass(m.compose, this.hdrA, { uDirect: this.gb.textures[0], uIndirect: this.gb.textures[1], uAO: this.aoA.texture });
    [this.hdrA, this.hdrB] = [this.hdrB, this.hdrA];
    if (this.glass.children.length && only !== 'indirect' && only !== 'direct') { gl.setRenderTarget(this.hdrC); gl.clear(true, true, false); this.pass(m.copy, this.hdrC, { uTex: this.hdrB.texture }); this.uScene.value = this.hdrB.texture; g.uRes.value.set(this.W, this.H); gl.render(this.glass, cam); this.pass(m.copy, this.hdrB, { uTex: this.hdrC.texture }); }
    this.pass(m.vol, this.volA, { uDensity: this.density }); this.pass(m.blur, this.volB, { uTex: this.volA.texture, uZ: nz, uDir: px.set(1 / this.volA.width, 0), uZComp: 0 }); this.pass(m.blur, this.volA, { uTex: this.volB.texture, uDir: px.set(0, 1 / this.volA.height) });
    this.pass(m.volmix, this.hdrA, { uTex: this.hdrB.texture, uVol: this.volA.texture, uAmt: only === 'indirect' || only === 'direct' ? 0 : 1 });
    if (this.focus.y > 0 && only === 'final') { this.pass(m.dof, this.hdrB, { uTex: this.hdrA.texture }); this.pass(m.copy, this.hdrA, { uTex: this.hdrB.texture }); }
    g.uRes.value.set(this.W, this.H); gl.render(this.glow, cam);
    if (adapte) { this.pass(m.lum, this.lum, { uTex: this.hdrA.texture }); this.pass(m.adapt, this.exp[1], { uTex: this.lum.texture, uPrev: this.exp[0].texture, uDt: this.first ? -1 : dt }); this.exp.reverse(); this.first = false; }
    let src = this.hdrA.texture; for (let i = 0; i < 6; i++) { this.pass(m.down, this.bloom[i], { uTex: src, uFirst: i ? 0 : 1 }); src = this.bloom[i].texture; }
    for (let i = 4; i >= 0; i--) { this.pass(m.up, this.bloomUp[i], { uTex: src, uBase: this.bloom[i].texture, uK: 0.62 }); src = this.bloomUp[i].texture; }
    const dbg = { final: 0, direct: 0, indirect: 0, normales: 1, ssao: 2, volume: 4, reflet: 0 }[only], dt2 = { 1: nz, 2: this.aoA.texture, 4: this.volA.texture }[dbg as 1] ?? null;
    this.pass(m.final, this.ldr, { uTex: this.hdrA.texture, uBloom: src, uExp: this.exp[0].texture, uDbg: dt2, uDebug: dbg, uEV: this.exposure });
  }
}
