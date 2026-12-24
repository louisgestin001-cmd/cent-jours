// Ce qui flotte dans le casque : panneaux recopiés de la page, étiquettes, repères, rayon de la main. Dessiné par-dessus l'image finie, à la
// pleine définition du casque, pour que le texte reste net quelle que soit la qualité du décor.
import * as THREE from 'three';
import type { Renderer } from '../engine/Renderer.ts';
import { Peintre, type Zone } from './Peintre.ts';
const VS = /* glsl */`uniform vec4 uMains[2]; out vec2 vUv; out vec3 vP; out vec4 vD,vG; void main(){ vUv=uv; vec4 v=modelViewMatrix*vec4(position,1.); vP=v.xyz; vD=vec4((viewMatrix*vec4(uMains[0].xyz,1.)).xyz,uMains[0].w); vG=vec4((viewMatrix*vec4(uMains[1].xyz,1.)).xyz,uMains[1].w); gl_Position=projectionMatrix*v; }`;
const FS = /* glsl */`uniform sampler2D uTex,uNZ; uniform vec4 uVue,uTeinte; uniform float uPlein; in vec2 vUv; in vec3 vP; in vec4 vD,vG; layout(location=0) out vec4 o;
void main(){ vec4 c=mix(texture(uTex,vUv),vec4(1.),uPlein)*uTeinte; if(c.a<.004) discard;
  if(uVue.z>0.){ float z=texture(uNZ,(gl_FragCoord.xy-uVue.xy)/uVue.zw).a; if(z<-vP.z-.03){ vec3 p=vP*(z/-vP.z); if(distance(p,vD.xyz)<vD.w||distance(p,vG.xyz)<vG.w) c.a*=.10; } }   // seule une main peut passer devant : un mur ne cache jamais un panneau
  o=c; }`;
export class Fabrique {
  /** les deux mains : place dans le monde, et portée de ce qu'elles tiennent */ readonly mains = { value: [new THREE.Vector4(), new THREE.Vector4()] };
  constructor(private R: Renderer) {} private vide = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  matiere(tex: THREE.Texture | null = null): THREE.ShaderMaterial { this.vide.needsUpdate = true; return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: { uTex: { value: tex ?? this.vide }, uNZ: this.R.g.uNZ, uVue: this.R.uVue, uTeinte: { value: new THREE.Vector4(1, 1, 1, 1) }, uPlein: { value: tex ? 0 : 1 }, uMains: this.mains }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }); }
  /** Un rectangle d'un mètre sur un mètre, à mettre à l'échelle. */
  plan(tex: THREE.Texture | null, ordre: number): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> { const m = new THREE.Mesh(GEO, this.matiere(tex)); m.frustumCulled = false; m.renderOrder = ordre; m.visible = false; this.R.dessus.add(m); return m; }
}
const GEO = new THREE.PlaneGeometry(1, 1);
export const texture = (c: HTMLCanvasElement): THREE.CanvasTexture => { const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t; };
const teinte = (m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>, r: number, g: number, b: number, a: number): void => { (m.material.uniforms.uTeinte.value as THREE.Vector4).set(r, g, b, a); };
/** Un panneau : une partie de la page, posée dans le monde, qu'on vise avec la main. */
export class Panneau {
  readonly m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private P: Peintre; private t: THREE.CanvasTexture; racine: HTMLElement | null = null; vise: HTMLElement | null = null; private sale = true; private obs: MutationObserver; private repos = 0; private alpha = 0; /** mètres par pixel de page */ taille = 0.00125;
  constructor(F: Fabrique, ordre: number, echelle = 2) { this.P = new Peintre(echelle); this.t = texture(this.P.c); this.m = F.plan(this.t, ordre); this.obs = new MutationObserver(L => { if (this.racine && L.some(q => this.racine!.contains(q.target))) this.sale = true; }); this.obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'hidden', 'disabled', 'data-v', 'src', 'open', 'data-k'] }); }
  montrer(e: HTMLElement | null): boolean { const neuf = e !== this.racine; if (neuf) { this.racine = e; this.vise = null; this.sale = true; if (e) this.alpha = 0; } return neuf && !!e; }
  salir(): void { this.sale = true; } get ouvert(): boolean { return !!this.racine; } get haut(): number { return this.P.h * this.taille; } get large(): number { return this.P.w * this.taille; }
  maj(dt: number, fond?: string): void {
    this.repos -= dt; if (!this.racine) { this.m.visible = false; return; } if (this.sale && this.repos <= 0) { this.sale = false; this.repos = 0.05; if (this.P.peindre(this.racine, this.vise, fond)) { this.t.dispose(); this.t = texture(this.P.c); this.m.material.uniforms.uTex.value = this.t; } this.t.needsUpdate = true; } this.alpha = Math.min(1, this.alpha + dt * 6); teinte(this.m, 1, 1, 1, this.alpha); this.m.visible = true; this.m.scale.set(this.P.w * this.taille, this.P.h * this.taille, 1);
  }
  /** Où le rayon touche le panneau, en pixels de page ; null s'il passe à côté. */
  toucher(o: THREE.Vector3, d: THREE.Vector3, marge = 0): { x: number; y: number; t: number } | null { const q = this.racine && this.m.visible ? viserPlan(this.m, o, d, marge) : null; return q && { x: q.u * this.P.w, y: q.v * this.P.h, t: q.t }; }
  zone(x: number, y: number): Zone | null { let q: Zone | null = null; for (const z of this.P.zones) if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) q = z; return q; }
  survoler(z: Zone | null): boolean { const e = z?.e ?? null; if (e === this.vise) return false; this.vise = e; this.sale = true; return !!e; }
  /** Appuie sur ce que la main vise. */
  cliquer(z: Zone, x: number, y: number): void {
    const e = z.e, u = (x - z.x) / z.w; this.sale = true; if (e instanceof HTMLInputElement && e.type === 'range') { e.value = String(+e.min + (+e.max - +e.min) * Math.min(1, Math.max(0, u))); e.dispatchEvent(new Event('input', { bubbles: true })); return; } if (e instanceof HTMLSelectElement) { e.selectedIndex = (e.selectedIndex + (u < 0.5 && e.options.length > 2 ? e.options.length - 1 : 1)) % e.options.length; e.dispatchEvent(new Event('change', { bubbles: true })); return; }
    const r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: r.left + x - z.x, clientY: r.top + y - z.y }));
  }
  defiler(d: number): void { const e = this.racine; if (!e) return; const c = e.scrollHeight > e.clientHeight + 2 ? e : e.closest<HTMLElement>('.ecran'); if (c && c.scrollHeight > c.clientHeight + 2) { c.scrollTop += d; this.sale = true; } }
}
const INV = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3();
/** Où un rayon perce un rectangle : (0, 0) en haut à gauche, t en mètres. */
export function viserPlan(m: THREE.Mesh, o: THREE.Vector3, d: THREE.Vector3, marge = 0): { u: number; v: number; t: number } | null { m.updateMatrixWorld(); INV.copy(m.matrixWorld).invert(); A.copy(o).applyMatrix4(INV); B.copy(d).add(o).applyMatrix4(INV).sub(A); if (Math.abs(B.z) < 1e-6) return null; const t = -A.z / B.z; if (t < 0) return null; const u = A.x + B.x * t + 0.5, v = 0.5 - (A.y + B.y * t); return u < -marge || u > 1 + marge || v < -marge || v > 1 + marge ? null : { u, v, t }; }
/** Un petit texte dans le monde. */
export class Etiquette {
  readonly m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private c = document.createElement('canvas'); private x = this.c.getContext('2d')!; private t: THREE.CanvasTexture; private sig = ''; /** largeur sur hauteur */ rapport = 1; lignes = 1;
  constructor(F: Fabrique, ordre: number) { this.c.width = this.c.height = 4; this.t = texture(this.c); this.m = F.plan(this.t, ordre); }
  /** `large` : largeur maximale en pixels avant retour à la ligne (corps de 44 px). */
  ecrire(t: string, o: { couleur?: string; fond?: string; gras?: boolean; large?: number; jauge?: number | null; titre?: string } = {}): void {
    const s = JSON.stringify([t, o]); if (s === this.sig) return; this.sig = s; const x = this.x, f = `${o.gras === false ? 500 : 700} 44px "Barlow Condensed",Arial,sans-serif`, ft = '700 78px "Barlow Condensed",Arial,sans-serif', L: string[] = []; x.font = f; const max = o.large ?? 900; let l = ''; for (const w of t.split(/ +/)) { const q = l ? `${l} ${w}` : w; if (l && x.measureText(q).width > max) { L.push(l); l = w; } else l = q; } if (l) L.push(l); let W = Math.max(8, ...L.map(q => x.measureText(q).width)); if (o.titre) { x.font = ft; W = Math.max(W, x.measureText(o.titre).width); } const p = o.fond ? 26 : 14, ht = o.titre ? 92 : 0, W2 = Math.ceil(W + 2 * p), H2 = Math.ceil(L.length * 54 + 22 + ht + (o.jauge !== undefined && o.jauge !== null ? 16 : 0)); if (this.c.width !== W2 || this.c.height !== H2) { this.c.width = W2; this.c.height = H2; this.t.dispose(); this.t = texture(this.c); this.m.material.uniforms.uTex.value = this.t; } x.clearRect(0, 0, W2, H2);
    if (o.fond) { x.fillStyle = o.fond; x.fillRect(0, 0, W2, H2); } x.textAlign = 'center'; x.lineJoin = 'round'; const ecr = (q: string, y: number) => { if (!o.fond) { x.strokeStyle = '#000000b8'; x.lineWidth = 9; x.strokeText(q, W2 / 2, y); } x.fillText(q, W2 / 2, y); }; x.fillStyle = o.couleur ?? '#f4efe2'; if (o.titre) { x.font = ft; ecr(o.titre, 78); } x.font = f; L.forEach((q, i) => ecr(q, ht + 50 + i * 54)); if (o.jauge !== undefined && o.jauge !== null) { x.fillStyle = '#ffffff38'; x.fillRect(p, H2 - 16, W2 - 2 * p, 8); x.fillStyle = '#f2b632'; x.fillRect(p, H2 - 16, (W2 - 2 * p) * o.jauge, 8); } this.t.needsUpdate = true; this.rapport = W2 / H2; this.lignes = H2 / 54;
  }
  /** Pose le texte à un endroit, face au regard ; `h` : hauteur d'une ligne, en mètres. */
  poser(p: THREE.Vector3, face: THREE.Quaternion, h: number, a = 1): void { const m = this.m; m.position.copy(p); m.quaternion.copy(face); const H = h * this.lignes; m.scale.set(H * this.rapport, H, 1); teinte(m, 1, 1, 1, a); m.visible = a > 0.01; }
  cacher(): void { this.m.visible = false; }
}
/** Rayon de la main et point visé. */
export class Rayon {
  private l: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private p: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private d = new THREE.Vector3(); private s = new THREE.Vector3(); private n = new THREE.Vector3(); private M = new THREE.Matrix4();
  constructor(F: Fabrique) { this.l = F.plan(null, 58); const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.fillStyle = '#000a'; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(32, 32, 21, 0, 7); x.fill(); this.p = F.plan(texture(c), 60); }
  montrer(a: THREE.Vector3, b: THREE.Vector3, oeil: THREE.Vector3, face: THREE.Quaternion, chaud: boolean, force = 1, ep = 1): void { const L = this.d.copy(b).sub(a), len = L.length() || 1; L.divideScalar(len); this.s.copy(L).cross(this.n.copy(oeil).sub(a)).normalize(); this.n.copy(this.s).cross(L); this.M.makeBasis(this.s, L, this.n); this.l.quaternion.setFromRotationMatrix(this.M); this.l.position.copy(a).addScaledVector(L, len / 2); this.l.scale.set(0.0022 * ep, len, 1); teinte(this.l, 1, chaud ? ep > 1 ? 0.62 : 0.80 : 0.95, chaud ? ep > 1 ? 0.10 : 0.35 : 0.88, Math.min(1, 0.55 * ep) * force); this.l.visible = force > 0.01; const r = Math.max(0.006, b.distanceTo(oeil) * 0.0085) * (chaud ? 1.35 : 1); this.p.position.copy(b); this.p.quaternion.copy(face); this.p.scale.set(r * 2, r * 2, 1); teinte(this.p, 1, chaud ? 0.72 : 1, chaud ? 0.22 : 1, 0.95); this.p.visible = true; }
  cacher(): void { this.l.visible = this.p.visible = false; }
}
/** Losanges et ronds des repères, tous dans la même image. */
export class Repere {
  readonly m: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; readonly e: Etiquette; vu = false; constructor(private F: Fabrique, T: THREE.Texture) { this.m = F.plan(T, 40); this.e = new Etiquette(F, 41); } cacher(): void { this.m.visible = false; this.e.cacher(); } poser(p: THREE.Vector3, face: THREE.Quaternion, r: number, c: [number, number, number], a: number): void { void this.F; this.m.position.copy(p); this.m.quaternion.copy(face); this.m.scale.set(r, r, 1); teinte(this.m, ...c, a); this.m.visible = true; }
}
export function losange(): THREE.CanvasTexture { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.translate(32, 32); x.rotate(Math.PI / 4); x.fillStyle = '#000a'; x.fillRect(-20, -20, 40, 40); x.fillStyle = '#fff'; x.fillRect(-14, -14, 28, 28); return texture(c); }
