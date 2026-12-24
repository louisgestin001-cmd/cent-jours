// Particules : carrés instanciés dessinés après l'eau. Prémultiplié : la même passe sait éclairer (braise, éclair)
// et couvrir (fumée, poussière). Les volumes reçoivent le soleil (avec son ombre) et les sondes ; les gouttes s'étirent
// selon leur vitesse. Les empreintes sont projetées sur le relief à partir de la profondeur, sans géométrie de plus.
import * as THREE from 'three';
import { COMMON, FINIR, LIGHTING } from '../shaders/common.ts';
import { LEGER } from './Leger.ts';
import { material, type Globals } from './Globals.ts';
export type FxKind = 'poussiere' | 'eclat' | 'braise' | 'flamme' | 'fumee' | 'note' | 'coeur' | 'etoile' | 'feuille' | 'impact' | 'bulle'
  | 'pluie' | 'vapeur' | 'pollen' | 'sable' | 'ondelette' | 'tir' | 'explosion' | 'lumiere_douce' | 'brume' | 'feu' | 'eclaboussure';
interface Look {
  shape: number; n: number; life: [number, number]; size: [number, number]; grow: number; v: number; up: number; g: number; drag: number; add: number; col: string[]; spin: number;
  /** opacité */ a?: number; /** étirement par m/s ; -1 = à plat sur le sol */ stretch?: number; /** prise au vent */ wind?: number; /** agitation (m/s²) */ turb?: number; /** demi-largeur d'émission par défaut */ spread?: number;
  /** au contact du sol */ sol?: 'meurt' | 'rebond' | 'eclabousse'; /** effets émis avec celui-ci, par particule */ avec?: [FxKind, number][]; /** part de vie de l'apparition */ fade?: number;
}
const S0 = 0, DOT = 1, FLAME = 2, DROP = 9, RING = 10, GLOW = 11, BALL = 12;
export const LOOKS: Record<FxKind, Look> = {
  poussiere: { shape: S0, n: 6, life: [0.7, 1.6], size: [0.09, 0.2], grow: 3.4, v: 0.75, up: 0.45, g: -0.10, drag: 2.8, add: 0, col: ['#cbb08a', '#b39a75'], spin: 0.7, a: 0.55, wind: 0.5, turb: 0.5 },
  eclat: { shape: DROP, n: 12, life: [0.4, 0.9], size: [0.012, 0.030], grow: 0.7, v: 1.7, up: 2.4, g: -8.5, drag: 0.35, add: 0, col: ['#e8f6f5', '#cfe9ea'], spin: 0, a: 0.9, stretch: 0.55, sol: 'meurt' },
  braise: { shape: DOT, n: 4, life: [1.0, 2.6], size: [0.010, 0.022], grow: 0.3, v: 0.35, up: 1.3, g: 0.5, drag: 0.7, add: 1, col: ['#ffb347', '#ff6a2a'], spin: 0, stretch: 0.45, wind: 0.6, turb: 5, sol: 'rebond' },
  flamme: { shape: FLAME, n: 3, life: [0.45, 0.95], size: [0.20, 0.38], grow: 0.55, v: 0.10, up: 0.75, g: 1.3, drag: 0.9, add: 0.9, col: ['#ff9a3c', '#ff8a30', '#ff7424'], spin: 0, wind: 0.25, turb: 0.9, fade: 0.2 },
  fumee: { shape: S0, n: 1, life: [3.0, 5.5], size: [0.22, 0.38], grow: 5.2, v: 0.12, up: 0.95, g: 0.16, drag: 0.42, add: 0, col: ['#8d8580', '#6d6763'], spin: 0.35, a: 0.62, wind: 0.55, turb: 0.35, fade: 0.14 },
  note: { shape: 3, n: 1, life: [1.1, 1.7], size: [0.16, 0.22], grow: 1.15, v: 0.35, up: 1.1, g: 0.1, drag: 0.9, add: 0.35, col: ['#ffd25a', '#8ff0dc', '#ff9a72'], spin: 0.8 },
  coeur: { shape: 4, n: 3, life: [0.9, 1.5], size: [0.13, 0.2], grow: 1.2, v: 0.4, up: 1.2, g: 0.2, drag: 1.1, add: 0.3, col: ['#ff7d8f', '#ffb0a0'], spin: 0.3 },
  etoile: { shape: 5, n: 10, life: [0.5, 1.0], size: [0.07, 0.14], grow: 0.7, v: 2.4, up: 1.2, g: -2.5, drag: 1.6, add: 0.7, col: ['#ffe08a', '#fff6e0'], spin: 4 },
  feuille: { shape: 6, n: 5, life: [1.6, 3.2], size: [0.05, 0.09], grow: 1, v: 0.9, up: 1.0, g: -1.5, drag: 1.7, add: 0, col: ['#a8553a', '#c9963c', '#5c7a3c'], spin: 3, wind: 1, turb: 4, sol: 'meurt' },
  impact: { shape: 7, n: 1, life: [0.22, 0.3], size: [0.35, 0.45], grow: 2.2, v: 0, up: 0, g: 0, drag: 0, add: 0.8, col: ['#fff0cf'], spin: 0 },
  bulle: { shape: 8, n: 5, life: [0.8, 1.8], size: [0.03, 0.08], grow: 1.1, v: 0.3, up: 0.9, g: 0.2, drag: 1, add: 0.2, col: ['#dff7f6'], spin: 0, turb: 1 },
  pluie: { shape: DROP, n: 24, life: [1.6, 2.0], size: [0.007, 0.012], grow: 1, v: 0.15, up: -8.5, g: -2, drag: 0, add: 0, col: ['#dfe8ea'], spin: 0, a: 0.42, stretch: 2.6, wind: 0, spread: 7, sol: 'eclabousse', fade: 0.05 },
  vapeur: { shape: S0, n: 2, life: [1.2, 2.4], size: [0.12, 0.22], grow: 4.2, v: 0.14, up: 0.9, g: 0.35, drag: 0.9, add: 0, col: ['#f4f6f6', '#e6ecee'], spin: 0.4, a: 0.30, wind: 0.6, turb: 0.6, fade: 0.2 },
  pollen: { shape: DOT, n: 6, life: [5, 9], size: [0.008, 0.018], grow: 1, v: 0.12, up: 0.06, g: 0, drag: 0.8, add: 0.12, col: ['#fff2c0', '#f7e7a0'], spin: 0, a: 0.8, wind: 0.5, turb: 0.35, spread: 3, fade: 0.2 },
  sable: { shape: S0, n: 5, life: [0.8, 1.7], size: [0.10, 0.24], grow: 3, v: 0.5, up: 0.22, g: -0.35, drag: 1.1, add: 0, col: ['#d8bd8c', '#c6a874'], spin: 0.3, a: 0.34, stretch: 0.5, wind: 1.8, turb: 0.9 },
  ondelette: { shape: RING, n: 1, life: [1.0, 1.7], size: [0.10, 0.16], grow: 6.5, v: 0, up: 0, g: 0, drag: 0, add: 0, col: ['#ffffff'], spin: 0, a: 0.8, stretch: -1, spread: 0.01, fade: 0.06 },
  tir: { shape: BALL, n: 1, life: [0.07, 0.11], size: [0.26, 0.36], grow: 1.8, v: 0, up: 0, g: 0, drag: 6, add: 1, col: ['#ffd08a'], spin: 0, spread: 0.01, fade: 0.01, avec: [['lumiere_douce', 1], ['braise', 7], ['vapeur', 4], ['fumee', 2]] },
  explosion: { shape: BALL, n: 9, life: [0.45, 0.95], size: [0.35, 0.65], grow: 2.4, v: 1.8, up: 1.7, g: 1.2, drag: 3.2, add: 0.75, col: ['#ff9a3c', '#ffb457'], spin: 1, spread: 0.25, fade: 0.03, avec: [['impact', 0.12], ['lumiere_douce', 0.25], ['braise', 3], ['fumee', 1.2], ['poussiere', 1.6]] },
  lumiere_douce: { shape: GLOW, n: 1, life: [0.35, 0.6], size: [0.9, 1.3], grow: 1.1, v: 0, up: 0, g: 0, drag: 0, add: 1, col: ['#ff9a4a'], spin: 0, a: 0.20, spread: 0.02, fade: 0.3 },
  brume: { shape: S0, n: 2, life: [7, 12], size: [1.4, 2.6], grow: 1.7, v: 0.10, up: 0.02, g: 0, drag: 0.4, add: 0, col: ['#dfe6e8', '#cfd8dc'], spin: 0.06, a: 0.16, wind: 0.6, turb: 0.05, spread: 3, fade: 0.3 },
  feu: { shape: FLAME, n: 2, life: [0.45, 1.0], size: [0.22, 0.42], grow: 0.55, v: 0.10, up: 0.75, g: 1.3, drag: 0.9, add: 0.9, col: ['#ff9a3c', '#ff8a30', '#ff7424'], spin: 0, wind: 0.25, turb: 0.9, fade: 0.2, avec: [['braise', 0.22], ['fumee', 0.10], ['lumiere_douce', 0.16]] },
  eclaboussure: { shape: S0, n: 4, life: [0.35, 0.7], size: [0.08, 0.15], grow: 2.6, v: 0.5, up: 1.0, g: -4, drag: 2, add: 0, col: ['#f2f8f8'], spin: 0.6, a: 0.34, avec: [['eclat', 4.5], ['ondelette', 0.25]] },
};
/** `floor` : altitude du sol pour cette émission, sinon `fx.ground` puis rien. */
export interface FxOptions { n?: number; color?: THREE.ColorRepresentation; scale?: number; spread?: number; dir?: THREE.Vector3; speed?: number; alpha?: number; floor?: number }
/** Émetteur continu : bouger `pos`, régler `taux` (particules par seconde), puis `stop()`. */
export interface FxSource { readonly pos: THREE.Vector3; taux: number; options: FxOptions; stop(): void }
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; r: number; sp: number; k: Look; c: THREE.Color; a: number; seed: number; floor: number; sc: number }
const VS = /* glsl */`in vec4 aPos,aVel,aCol,aInf; in float aAge; out vec2 vQ; out vec4 vC,vI; out float vZ,vAge; out vec3 vP;
void main(){ vQ=position.xy*2.; vC=aCol; vI=aInf; vAge=aAge; vec2 q=vQ; float c=cos(aInf.y),s=sin(aInf.y); vec4 v;
  if(aVel.w<-.5){ vP=aPos.xyz+vec3(c*q.x-s*q.y,0.,s*q.x+c*q.y)*aPos.w; v=viewMatrix*vec4(vP,1.); }
  else { v=viewMatrix*vec4(aPos.xyz,1.); if(aVel.w>0.){ vec2 d=(viewMatrix*vec4(aVel.xyz,0.)).xy; float l=length(d); d=l>1e-4?d/l:vec2(0,1); v.xy+=(vec2(d.y,-d.x)*q.x+d*q.y*(1.+aVel.w*l))*aPos.w; } else v.xy+=mat2(c,s,-s,c)*q*aPos.w; vP=(vec4(v.xyz-viewMatrix[3].xyz,0.)*viewMatrix).xyz; }
  vZ=-v.z; gl_Position=projectionMatrix*v; }`;
const FS = /* glsl */`${COMMON}${LIGHTING}${LEGER ? FINIR : 'uniform sampler2D uNZ;'} in vec2 vQ; in vec4 vC,vI; in float vZ,vAge; in vec3 vP; layout(location=0) out vec4 o;
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float puff(vec2 p,float s){ vec3 q=vec3(p*1.25,s*19.+vAge*.9); return .62*vnoise(q)+.27*vnoise(q*2.3+4.1)+.11*vnoise(q*5.1+1.7); }
${LEGER ? 'void dessin(){' : 'void main(){'} int k=int(vI.x+.5); float add=vI.z,seed=vI.w,z=${LEGER ? '1e4' : 'texture(uNZ,gl_FragCoord.xy/uRes).a'}; bool vol=k==0||k==2||k==11||k==12;
  float soft=k==10?step(vZ,z+.02):sat((z-vZ)*(k==11?1.2:vol?3.5:20.)+.5); if(soft<=0.) discard; if(vol) soft*=smoothstep(.15,.9,vZ);
  vec2 p=vQ; float r=length(p),a=0.; if(r>1.42) discard; SH3 sh=probeAt(vP); vec3 L=(shIrr(sh,vec3(0,1,0))+uSunE*.35)/PI, V=normalize(cameraPosition-vP);
  if(k==0){                                                  // bouffée : densité bruitée, relief éclairé, ombre propre
    float n=puff(p,seed), d=sat((1.-r*r)*1.35+(n-.55)*2.1-vAge*.75); a=(1.-exp(-d*2.4))*vC.a*soft; if(a<.004) discard;
    vec2 g=vec2(puff(p+vec2(.16,0.),seed),puff(p+vec2(0.,.16),seed))-n; vec3 N=normalize(vec3(p*.75-g*3.2,sqrt(max(0.,1.-r*r))+.30)); N=(vec4(N,0.)*viewMatrix).xyz;
    float vis=shadowPCSS(uShStatic,uShStaticZ,uShStaticM,uShStaticI,vP,1.6,0.,true), nl=dot(N,uSunDir), fw=pow(sat(dot(-V,uSunDir)),5.);
    vec3 c=vC.rgb*(shIrr(sh,N)+uSunE*vis*(sat(nl*.62+.38)*mix(1.,.62,d)+fw*.9*(1.-d)))/PI; o=vec4(c*a,a); return; }
  if(k==2){                                                  // flamme : langue qui monte, coeur clair, bord saturé
    float y=p.y*.5+.5, n=.65*vnoise(vec3(p.x*2.1,p.y*1.5-uTime*3.1,seed*23.))+.35*vnoise(vec3(p.x*4.6,p.y*3.1-uTime*5.2,seed*31.)); p.x+=(n-.5)*.7*y;
    float f=1.-length(vec2(p.x*mix(1.25,2.7,y),(p.y+.28)*mix(1.25,.92,y)))+(n-.5)*1.25*(.25+y)-vAge*.30; f=sat(f*1.5); float h=f*(1.15-.55*y); a=smoothstep(.02,.45,f)*vC.a*soft; if(a<.004) discard;
    vec3 c=pow(max(vC.rgb,vec3(.002)),vec3(mix(2.1,.62,sat(h))))*(1.2+4.2*h*h); o=vec4(c*a*(.75+.35*L),a*.28); return; }
  if(k==11){ a=pow(sat(1.-r),2.2)*vC.a*soft*(.85+.15*sin(uTime*17.+seed*40.)); o=vec4(vC.rgb*2.2*a,0.); return; }
  if(k==12){                                                 // boule de feu : le chaud se retire dans la suie
    float n=puff(p*1.2,seed), d=sat((1.-r*r)*1.5+(n-.5)*2.3-vAge*.9), h=sat(d*1.3+(n-.5)*1.4-vAge*1.5); a=(1.-exp(-d*3.))*soft*vC.a; if(a<.004) discard; vec3 c=pow(max(vC.rgb,vec3(.002)),vec3(mix(2.4,.4,h)))*(9.*h*h+.25*h); o=vec4((c+vec3(.045,.04,.037)*L*(1.-h))*a,a*mix(.92,.25,h)*(1.-step(.99,add))); return; }
  if(k==9){                                                  // goutte : elle renverse le paysage, claire en bas, un éclat de soleil
    a=smoothstep(1.,.55,length(vec2(p.x,p.y))); float vis=shadowPCSS(uShStatic,uShStaticZ,uShStaticM,uShStaticI,vP,1.6,0.,true); vec3 c=vC.rgb*(shIrr(sh,vec3(0,1,0))*mix(1.25,.45,p.y*.5+.5)/PI+uSunE*vis*(.10+.9*smoothstep(.35,.0,length(p-vec2(.25,.35)))+.35*pow(sat(dot(-V,uSunDir)),8.))); a*=vC.a*soft; if(a<.004) discard; o=vec4(c*a,a*.55); return; }
  if(k==10){                                                 // ondelette : deux crêtes qui penchent la normale de l'eau
    float w=mix(16.,9.,vAge), h=cos((r-.80)*w)*exp(-pow((r-.72)*4.2,2.)); vec2 d=r>1e-3?p/r:vec2(0.); float sl=sin((r-.80)*w)*exp(-pow((r-.72)*4.2,2.))*.42; vec3 N=normalize(vec3(d.x*sl,1.,d.y*sl)),R=reflect(-V,N),R0=reflect(-V,vec3(0,1,0)); R.y=abs(R.y);
    float F=.02+.98*pow(1.-sat(dot(N,V)),5.),F0=.02+.98*pow(1.-sat(V.y),5.); vec3 dl=skyBase(R)*F-skyBase(R0)*F0+uSunE*pow(sat(dot(R,uSunDir)),180.)*1.5; float e=vC.a*soft*smoothstep(1.2,.85,r); o=vec4(max(dl,vec3(0.))*e*1.6+L*.05*sat(h)*e,sat(-dot(dl,vec3(.6)))*e+.04*abs(sl)*e); return; }
  if(k==1) a=smoothstep(1.,.25,r);
  else if(k==3) a=smoothstep(.10,.0,min(length((p-vec2(-.28,-.55))*vec2(.8,1.1))-.24,min(seg(p,vec2(-.02,-.5),vec2(-.02,.62))-.05,seg(p,vec2(-.02,.62),vec2(.42,.30))-.09)));
  else if(k==4){ vec2 q=vec2(abs(p.x),p.y+.1)*1.15; float d=q.x+q.y>1.?length(q-vec2(.25,.75))-.354:min(length(q-vec2(0.,1.)),length(q-.5*max(q.x+q.y,0.)))*sign(q.x-q.y); a=smoothstep(.06,-.04,d); }
  else if(k==5){ float an=atan(p.y,p.x); a=smoothstep(.06,-.06,r-(.42+.40*cos(an*4.))); a+=.4*exp(-r*r*4.); }
  else if(k==6){ float tw=.35+.65*abs(cos(uTime*5.+seed*30.)); p.x/=tw; a=smoothstep(.08,-.04,length(vec2(p.x*2.3,p.y))-.85)*(.75+.25*step(.05,abs(p.x))); }
  else if(k==7) a=smoothstep(.16,.0,abs(r-.8))+.35*smoothstep(.8,.0,r); else a=smoothstep(.12,.0,abs(r-.82))+.35*smoothstep(.2,.0,length(p-vec2(-.35,.35)));
  a=sat(a)*vC.a*soft; if(a<.004) discard; vec3 c=vC.rgb*mix(L*1.2,vec3(2.6)+L,add); if(k==1) c*=1.+5.*add*smoothstep(.5,0.,r); o=vec4(c*a,a*(1.-add)); }
${LEGER ? 'void main(){ dessin(); float k=max(o.a,min(1.,max(o.r,max(o.g,o.b))*uExpo.x)); if(k>.002) o.rgb=fin(o.rgb/k)*k; }' : ''}`;
// Empreintes : le quad ne sert que de cadre, le point réel vient de la profondeur ; creux ombré, bourrelet au soleil.
const STEP_VS = /* glsl */`in vec4 aPrint; in vec3 aMeta; uniform float uTime; out vec3 vP; out float vZ; flat out vec4 vW; flat out vec3 vM;
void main(){ float age=uTime-aMeta.y; vW=aPrint; vM=vec3(aMeta.x,1.-smoothstep(.55,1.,age/22.),aMeta.z); vP=aPrint.xyz+vec3(position.x,0.,position.y)*aMeta.x*5.2; vec4 v=viewMatrix*vec4(vP,1.); vZ=-v.z; gl_Position=aMeta.x>0.&&age<22.&&age>=0.?projectionMatrix*v:vec4(2.,2.,2.,1.); }`;
const STEP_FS = /* glsl */`${COMMON}${LIGHTING} uniform sampler2D uNZ; in vec3 vP; in float vZ; flat in vec4 vW; flat in vec3 vM; layout(location=0) out vec4 o;
float hole(vec2 p){ float d=length((p-vec2(-.15,0.))*vec2(1.05,1.35))-.42; for(int i=-1;i<=1;i++){ float a=float(i)*.52; vec2 q=p-vec2(cos(a),sin(a))*.62; d=min(d,length(q)-.21); } return smoothstep(.20,-.16,d)-.42*exp(-pow((d-.24)*7.,2.)); }
void main(){ vec4 nz=texture(uNZ,gl_FragCoord.xy/uRes); vec3 P=cameraPosition+(vP-cameraPosition)*(nz.a/vZ); if(abs(P.y-vW.y)>vM.x*.9+.02||P.y<uWater-.02) discard; vec3 Nw=(vec4(nz.xyz,0.)*viewMatrix).xyz; if(Nw.y<.55) discard;
  vec2 d=(P.xz-vW.xz)/vM.x; float c=cos(vW.w),s=sin(vW.w); vec2 p=vec2(c*d.x-s*d.y,s*d.x+c*d.y); if(dot(p,p)>4.) discard; p+=(vec2(vnoise2(P.xz*38.),vnoise2(P.xz*38.+7.))-.5)*.16;
  float h=hole(p); vec2 g=vec2(hole(p+vec2(.10,0.)),hole(p+vec2(0.,.10)))-h, su=uSunDir.xz; vec2 sl=vec2(c*su.x-s*su.y,s*su.x+c*su.y); float k=dot(g,sl)*2.2*vM.z, vis=shadowPCSS(uShStatic,uShStaticZ,uShStaticM,uShStaticI,P+vec3(0,.03,0),1.6,0.,true);
  float dark=sat(max(-k,0.)*.75*vis+.30*sat(h)*vM.z)*vM.y; vec3 lit=uSunE*vis*max(k,0.)*vec3(.52,.42,.28)/PI*.55*vM.y; if(dark+lit.r<.004) discard; o=vec4(lit,dark); }`;
const PRINTS = 300, BLEND = { transparent: true, depthTest: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
export class Fx {
  readonly object: THREE.Mesh; private ps: P[] = []; private pos: THREE.InstancedBufferAttribute; private vel: THREE.InstancedBufferAttribute; private col: THREE.InstancedBufferAttribute; private inf: THREE.InstancedBufferAttribute; private age: THREE.InstancedBufferAttribute; private geo = new THREE.InstancedBufferGeometry();
  private sources: (FxSource & { kind: FxKind; due: number })[] = []; private traces: THREE.Mesh; private print: THREE.InstancedBufferAttribute; private meta: THREE.InstancedBufferAttribute; private next = 0; private time = 0;
  /** Vent (m/s) qui emporte fumée, poussière, pollen. */ readonly wind = new THREE.Vector3(0.45, 0, 0.22);
  /** Relief facultatif (`fx.ground = world.ground`) : la pluie s'y écrase, les braises y rebondissent. */ ground: { height(x: number, z: number): number } | null = null;
  constructor(private g: Globals, readonly max = 2400) {
    const q = new THREE.PlaneGeometry(1, 1), at = (geo: THREE.BufferGeometry, n: string, s: number, m: number) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(m * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }; this.geo.setAttribute('position', q.getAttribute('position')); this.geo.setIndex(q.index); this.pos = at(this.geo, 'aPos', 4, max); this.vel = at(this.geo, 'aVel', 4, max); this.col = at(this.geo, 'aCol', 4, max); this.inf = at(this.geo, 'aInf', 4, max); this.age = at(this.geo, 'aAge', 1, max); this.geo.instanceCount = 0;
    this.object = new THREE.Mesh(this.geo, material(g, VS, FS, {}, { ...BLEND, side: THREE.DoubleSide })); this.object.frustumCulled = false; this.object.renderOrder = 50; this.object.userData.noShadow = true;
    const t = new THREE.InstancedBufferGeometry(); t.setAttribute('position', q.getAttribute('position')); t.setIndex(q.index); this.print = at(t, 'aPrint', 4, PRINTS); this.meta = at(t, 'aMeta', 3, PRINTS); t.instanceCount = 0; this.traces = new THREE.Mesh(t, material(g, STEP_VS, STEP_FS, {}, { ...BLEND, depthTest: false, side: THREE.DoubleSide })); this.traces.frustumCulled = false; this.traces.renderOrder = -10; this.traces.userData.noShadow = true; if (!LEGER) this.object.add(this.traces);
  }
  /** Direction du ciel sur une planète : la gravité et l'élan de départ s'y accordent. null = l'axe y du monde. */ haut: THREE.Vector3 | null = null; private tourne = new THREE.Quaternion(); private tv = new THREE.Vector3(); private static readonly Y = new THREE.Vector3(0, 1, 0);
  /** Particules vivantes, pour le réglage. */ get count(): number { return this.ps.length; }
  emit(k: FxKind, p: { x: number; y: number; z: number }, o: FxOptions = {}): void {
    const L = LOOKS[k], n = o.n ?? L.n, sc = o.scale ?? 1, R = Math.random, room = this.max - this.ps.length; for (let i = 0; i < n && i < room; i++) {
      const a = R() * 6.283, v = L.v * (0.4 + 0.8 * R()) * (o.speed ?? 1) * Math.sqrt(sc), sp = o.spread ?? (L.spread ?? 0.08) * (L.spread && L.spread > 1 ? 1 : sc); this.ps.push({ x: p.x + (R() - 0.5) * 2 * sp, y: p.y + (R() - 0.5) * Math.min(sp, 1.5), z: p.z + (R() - 0.5) * 2 * sp, vx: Math.cos(a) * v + (o.dir?.x ?? 0), vy: L.up * (0.6 + 0.6 * R()) * (o.speed ?? 1) * (L.up > 0 ? Math.sqrt(sc) : 1) + (o.dir?.y ?? 0), vz: Math.sin(a) * v + (o.dir?.z ?? 0), t: 0, life: L.life[0] + (L.life[1] - L.life[0]) * R(), s: (L.size[0] + (L.size[1] - L.size[0]) * R()) * sc, r: L.spin ? R() * 6.283 * (L.shape === 3 || L.shape === 4 ? 0.06 : 1) : 0, sp: (R() - 0.5) * L.spin, k: L, c: new THREE.Color(o.color ?? L.col[Math.floor(R() * L.col.length)]), a: (L.a ?? 1) * (o.alpha ?? 1), seed: R(), floor: o.floor ?? NaN, sc }); if (this.haut) { const w = this.ps[this.ps.length - 1], D = o.dir, t = this.tv; this.tourne.setFromUnitVectors(Fx.Y, this.haut); t.set(w.x - p.x, w.y - p.y, w.z - p.z).applyQuaternion(this.tourne); w.x = p.x + t.x; w.y = p.y + t.y; w.z = p.z + t.z; t.set(w.vx - (D?.x ?? 0), w.vy - (D?.y ?? 0), w.vz - (D?.z ?? 0)).applyQuaternion(this.tourne); w.vx = t.x + (D?.x ?? 0); w.vy = t.y + (D?.y ?? 0); w.vz = t.z + (D?.z ?? 0); } }
    if (L.avec) for (const [q, m] of L.avec) { const x = m * n, c = Math.floor(x) + (R() < x % 1 ? 1 : 0); if (c) this.emit(q, p, { n: c, scale: sc, dir: q === 'lumiere_douce' || q === 'impact' ? undefined : o.dir, floor: o.floor, color: q === 'lumiere_douce' ? o.color : undefined }); }
  }
  /** Émetteur continu (feu, cheminée, source chaude, pluie) : `taux` particules par seconde jusqu'à `stop()`. */
  source(kind: FxKind, pos: { x: number; y: number; z: number }, taux: number, options: FxOptions = {}): FxSource { const s = { kind, pos: new THREE.Vector3(pos.x, pos.y, pos.z), taux, options, due: Math.random(), stop: () => { this.sources = this.sources.filter(q => q !== s); } }; this.sources.push(s); return s; }
  /** Empreinte de pas : `taille` = rayon du pied en mètres, `force` 0..1 = profondeur. S'efface en une vingtaine de secondes. */
  step(pos: { x: number; y: number; z: number }, yaw: number, taille: number, force = 0.7): void { const i = this.next++ % PRINTS; this.print.setXYZW(i, pos.x, pos.y, pos.z, yaw); this.meta.setXYZ(i, taille, this.g.uTime.value, 0.45 + 0.55 * force); this.print.needsUpdate = this.meta.needsUpdate = true; (this.traces.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.min(PRINTS, this.next); }
  update(dt: number): void {
    this.time += dt; for (const s of [...this.sources]) { s.due += s.taux * dt; const n = Math.floor(s.due); if (n > 0) { s.due -= n; this.emit(s.kind, s.pos, { ...s.options, n: Math.min(n, 200) }); } }
    const keep: P[] = [], W = this.wind, T = this.time, water = this.g.uWater.value, now = this.ps; this.ps = keep;
    for (const p of now) {
      p.t += dt; if (p.t >= p.life) continue; const L = p.k, d = Math.exp(-dt * L.drag), w = (L.wind ?? 0) * (1 - d + dt * 0.25), q = (L.turb ?? 0) * dt; p.vx = p.vx * d + W.x * w; p.vz = p.vz * d + W.z * w; p.vy = p.vy * d + (this.haut ? 0 : L.g * dt); if (this.haut) { p.vx += this.haut.x * L.g * dt; p.vy += this.haut.y * L.g * dt; p.vz += this.haut.z * L.g * dt; }
      if (q) { p.vx += q * Math.sin(p.y * 3.1 + T * 2.3 + p.seed * 19); p.vz += q * Math.sin(p.x * 2.7 - T * 1.9 + p.seed * 31); p.vy += q * 0.5 * Math.sin(p.z * 2.9 + T * 2.7 + p.seed * 11); } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r += p.sp * dt;
      if (L.sol && p.vy < 0 && !this.haut) { const sol = Number.isNaN(p.floor) ? this.ground ? this.ground.height(p.x, p.z) : -1e9 : p.floor, lo = Math.max(sol, water); if (p.y < lo) { if (L.sol === 'rebond' && sol >= water) { p.y = lo; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; } else { if (L.sol === 'eclabousse' && keep.length < this.max - 4) { const at = { x: p.x, y: lo + 0.006, z: p.z }; if (water > sol) this.emit('ondelette', at, { scale: 0.45, alpha: 0.7 }); else if (p.seed < 0.5) this.emit('eclat', at, { n: 2, scale: 0.45, speed: 0.4 }); } continue; } } }
      keep.push(p);
    }
    // Ce qui couvre d'abord, ce qui éclaire ensuite : le feu reste devant sa fumée
    let n = 0; for (const bright of [false, true]) for (const p of keep) { const L = p.k; if ((L.add > 0.5) !== bright || n >= this.max) continue; const u = p.t / p.life, a = Math.min(1, u / (L.fade ?? 0.12)) * (1 - u * u) * p.a; this.pos.setXYZW(n, p.x, p.y, p.z, p.s * (1 + (L.grow - 1) * (L.shape === S0 ? 1 - (1 - u) * (1 - u) : u))); this.vel.setXYZW(n, p.vx, p.vy, p.vz, L.stretch ?? 0); this.col.setXYZW(n, p.c.r, p.c.g, p.c.b, a); this.inf.setXYZW(n, L.shape, p.r, L.add, p.seed); this.age.setX(n++, u); }
    this.geo.instanceCount = n; for (const a of [this.pos, this.vel, this.col, this.inf, this.age]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * a.itemSize); a.needsUpdate = true; }
  }
  /** Efface particules et empreintes ; les émetteurs continus restent en place (les arrêter avec leur `stop`). */
  clear(): void { this.ps = []; this.geo.instanceCount = 0; this.next = 0; (this.traces.geometry as THREE.InstancedBufferGeometry).instanceCount = 0; }
}
