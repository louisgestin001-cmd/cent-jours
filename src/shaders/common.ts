// Bibliothèque GLSL partagée par toutes les passes. Uniforms globaux : voir engine/Globals.ts.
import { LEGER } from '../engine/Leger.ts';
/** À mettre avant COMMON quand le shader lit le bruit hors de toute boucle : la carte choisit alors la finesse selon la distance. */
export const LISSE = '#define BRUIT(u) texture(uBruit,u)\n';
export const COMMON = /* glsl */`
${LEGER ? '#define LEGER' : ''}
#ifndef BRUIT
#define BRUIT(u) textureLod(uBruit,u,0.)
#endif
uniform highp sampler3D uBruit;   // voir engine/Bruit.ts
#define PI 3.14159265359
#define SKY_VIS .42   // le ciel visible est retenu : l'oeil ne regarde pas dehors, il regarde la nef
uniform float uTime, uWater, uSunRadius, uReflectPass, uOutX, uCaustic, uClear, uSpace, uHaze, uCote;   // uOutX : abscisse où l'on quitte la zone des sondes
uniform vec3 uSunDir, uSunE, uZenith, uHorizon, uGround;
uniform vec2 uRes; uniform float uApres; uniform vec4 uPlafonniers[10];
float skyVis(){ return mix(SKY_VIS,1.,uCote); }       // sur l'île, on regarde le vrai ciel
float sat(float x){ return clamp(x,0.,1.); }
vec3 sat3(vec3 x){ return clamp(x,0.,1.); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
float vnoise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return BRUIT((i+f+.5)*.015625).r; }
float vnoise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return BRUIT(vec3((i+f+.5)*.015625,.0078125)).r; }
float fbm(vec3 p){ return BRUIT(mat3(.0998,.0672,-.0351,-.0733,.0983,-.0206,.0165,.0369,.1183)*p+.31).g; }   // tournée : la répétition ne suit pas les murs
// Même ciel analytique que skyRadiance() dans gi_core.hpp
vec3 skyBase(vec3 d){
  vec3 c = d.y>=0. ? mix(uHorizon,uZenith,1.-exp(-d.y*3.5)) : mix(uGround,uHorizon,exp(d.y*9.));
  float g=max(0.,dot(d,uSunDir)); g*=g;g*=g;g*=g; return c+uSunE*.02*g;
}
/** Sous terre, la lumière du dessus se découpe en ronds sous chaque plafonnier ; dehors, 1. */
float ronds(vec3 P){ if(uPlafonniers[0].w<=0.) return 1.; float k=0.; for(int i=0;i<10;i++){ vec4 r=uPlafonniers[i]; if(r.w<=0.) break; k+=r.w*exp(-dot(P.xz-r.xy,P.xz-r.xy)/(r.z*r.z)); } return min(k,1.3); }
// Réseau de caustiques : deux nappes de crêtes déformées qui se croisent, moyenne proche de 1.
float caustic(vec2 p){
  float t=uTime*.32; p*=1.9;
  vec2 w=vec2(vnoise2(p*.7+t*.6),vnoise2(p*.7+vec2(7.3,1.9)-t*.5))*1.6;
  float a=1.-abs(vnoise2(p+w+vec2(t,0.))*2.-1.), b=1.-abs(vnoise2(p*1.13-w+vec2(3.1,-t))*2.-1.);
  return mix(1.,.32+3.1*pow(a*b,3.2),uCaustic);
}
`;

export const LIGHTING = /* glsl */`
uniform sampler2DShadow uShStatic, uShDyn;
uniform sampler2D uShStaticZ, uShDynZ;
uniform mat4 uShStaticM, uShDynM;
uniform float uDynShade; uniform vec3 uShStaticI, uShDynI;       // étendue (m), profondeur (m), 1/taille
uniform sampler3D uProbeR, uProbeG, uProbeB;
uniform vec3 uProbeO, uProbeS;          // origine, 1/(dims*cellule)
uniform vec3 uProbeH;                   // demi-cellule normalisée
uniform sampler2D uHeight; uniform vec4 uHeightR;

#ifdef LEGER
// Une seule carte d'ombre, deux lectures comparées par le matériel.
float ombreL(vec3 P){ vec3 s=(uShStaticM*vec4(P,1.)).xyz; if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 1.; float e=uShStaticI.z*1.1;
  return .5*(texture(uShStatic,vec3(s.xy+vec2(e,.6*e),s.z))+texture(uShStatic,vec3(s.xy-vec2(e,.6*e),s.z))); }
#define shadowPCSS(a,b,c,d,P,e,f,g) ombreL(P)
float sunVisibility(vec3 P, vec3 N, float phi, bool cheap){ float g=1.-abs(dot(N,uSunDir)); return ombreL(P+N*(.018+.045*g)); }
#else
vec2 vogel(int i,int n,float phi){ float r=sqrt((float(i)+.5)/float(n)), a=float(i)*2.39996323+phi; return r*vec2(cos(a),sin(a)); }
float shadowPCSS(sampler2DShadow cmp, sampler2D zt, mat4 M, vec3 I, vec3 P, float minR, float phi, bool cheap){
  vec3 s=(M*vec4(P,1.)).xyz;
  if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 1.;
  if(cheap) return texture(cmp,s);
  float search=clamp(uSunRadius*3.5/I.x,2.*I.z,.05), zb=0., nb=0.;
  for(int i=0;i<10;i++){ float z=texture(zt,s.xy+vogel(i,10,phi)*search).r; if(z<s.z-.0004){ zb+=z; nb++; } }
  if(nb<.5) return 1.;
  float pen=clamp((s.z-zb/nb)*I.y*uSunRadius*1.6/I.x, minR*I.z, .05), v=0.;
  for(int i=0;i<18;i++) v+=texture(cmp,vec3(s.xy+vogel(i,18,phi+1.7)*pen,s.z));
  return v/18.;
}
// Carte statique en cache + carte dynamique resserrée sur l'entité mobile.
float sunVisibility(vec3 P, vec3 N, float phi, bool cheap){
  float g=1.-abs(dot(N,uSunDir)); vec3 Q=P+N*(.012+.03*g);
  float v=shadowPCSS(uShStatic,uShStaticZ,uShStaticM,uShStaticI,Q,1.6,phi,cheap);
  if(v>0.) v*=mix(1.,shadowPCSS(uShDyn,uShDynZ,uShDynM,uShDynI,P+N*(.004+.012*g),2.5,phi,cheap),uDynShade);
  return v;
}
#endif
uniform sampler3D uProbe2R, uProbe2G, uProbe2B; uniform vec3 uProbe2O, uProbe2S, uProbe2H, uProbe2A, uProbe2Z;   // grille fine du bâtiment voisin ; en ville, les sondes de tous les modèles : 16 textures par shader, pas une de plus
struct SH3 { vec4 r,g,b; };
// La ville : chaque bâtiment est une ligne de uBats (place et quart de tour, grille de sondes, boîte, façade).
uniform highp sampler2D uBats; uniform sampler2D uJour; uniform vec4 uJourR,uCielR,uCielG,uCielB; uniform float uVille; uniform int uBatIci;
int gBat=-1;   // bâtiment du fragment ; -1 : à chercher, -2 : dehors
vec4 bat(int k,int i){ return texelFetch(uBats,ivec2(k,i),0); }
vec3 enBat(int i,vec3 P){ vec4 a=bat(0,i); vec2 d=P.xz-a.xy; return vec3(d.x*a.z-d.y*a.w,P.y,d.x*a.w+d.y*a.z); }
/** Part de ciel visible : mesurée au sol, elle revient à 1 vers les toits. */
float jour(vec3 P){ return mix(texture(uJour,(P.xz-uJourR.xy)*uJourR.zw).r,1.,sat((P.y-2.)/20.)); }
vec4 tourne(vec4 c,vec4 a){ return vec4(c.x,c.y*a.z+c.w*a.w,c.z,-c.y*a.w+c.w*a.z); }
SH3 sondeBat(int i,vec3 P){ vec4 a=bat(0,i); vec3 n=bat(4,i).xyz,g=clamp((enBat(i,P)-bat(1,i).xyz)*bat(2,i).xyz,vec3(0.),n-1.),v=(bat(3,i).xyz+g+.5)/vec3(textureSize(uProbe2R,0)); float k=bat(6,i).y; return SH3(tourne(texture(uProbe2R,v),a)*k,tourne(texture(uProbe2G,v),a)*k,tourne(texture(uProbe2B,v),a)*k); }
SH3 probeAt(vec3 P){ if(uVille>.5){ int i=gBat; if(i==-1&&uBatIci>=0){ vec3 L=enBat(uBatIci,P); vec4 b=bat(5,uBatIci); if(L.x>b.x&&L.z>b.y&&L.x<b.z&&L.z<b.w&&L.y<bat(6,uBatIci).x) i=uBatIci; } if(i>=0) return sondeBat(i,P); float v=jour(P); return SH3(uCielR*v,uCielG*v,uCielB*v); }
  if(all(greaterThan(P,uProbe2A))&&all(lessThan(P,uProbe2Z))){ vec3 v=clamp((P-uProbe2O)*uProbe2S+uProbe2H,uProbe2H,1.-uProbe2H); return SH3(texture(uProbe2R,v),texture(uProbe2G,v),texture(uProbe2B,v)); }
  vec3 u=clamp((P-uProbeO)*uProbeS+uProbeH,uProbeH,1.-uProbeH); return SH3(texture(uProbeR,u),texture(uProbeG,u),texture(uProbeB,u)); }
// Irradiance (convolution cosinus : pi, 2pi/3)
vec3 shIrr(SH3 s, vec3 n){ vec4 k=vec4(.886227,1.023328*n); return max(vec3(dot(s.r,k),dot(s.g,k),dot(s.b,k)),vec3(0.)); }
vec3 shRad(SH3 s, vec3 d){ vec4 k=vec4(.282095,.488603*d); return max(vec3(dot(s.r,k),dot(s.g,k),dot(s.b,k)),.12*.282095*vec3(s.r.x,s.g.x,s.b.x)); }
`;

export const BRDF = /* glsl */`
float D_GGX(float nh,float a){ float a2=a*a,d=(nh*a2-nh)*nh+1.; return a2/(PI*d*d); }
float V_Smith(float nv,float nl,float a){ float a2=a*a; return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-5); }
vec3 F_Schlick(vec3 f0,float u){ float p=pow(max(1.-u,0.),5.); return f0+(1.-f0)*p; }
vec3 specGGX(vec3 N,vec3 V,vec3 L,vec3 f0,float rough){
  float a=max(rough*rough,.003); vec3 H=normalize(V+L); float nl=sat(dot(N,L)),nv=abs(dot(N,V))+1e-4;
  return D_GGX(sat(dot(N,H)),a)*V_Smith(nv,nl,a)*F_Schlick(f0,sat(dot(V,H)))*nl;
}
// Éclat velouté (duvet, plumes, branchies)
vec3 specSheen(vec3 N,vec3 V,vec3 L,vec3 c,float r){
  vec3 H=normalize(V+L); float nh=sat(dot(N,H)),nl=sat(dot(N,L)),nv=abs(dot(N,V))+1e-4,i=1./r;
  return c*(2.+i)*pow(max(1.-nh*nh,1e-4),i*.5)/(2.*PI)/(4.*(nl+nv-nl*nv))*nl;
}
// Intégrale spéculaire d'environnement, ajustement polynomial de l'albédo directionnel.
vec3 envSpec(vec3 f0,float rough,float nv){
  float b=pow(max(1.-nv,1e-4),5.*exp(-1.6*rough))/(1.+9.*rough*rough), a=1.-.55*rough*rough*nv;
  return f0*a+(1.-f0)*b*.95;
}
// Diffusion sous-cutanée : profil enveloppant par canal, plus transmission selon l'épaisseur réelle
// mesurée dans la carte d'ombre dynamique.
vec3 sssWrap(float ndl,vec3 radius){ vec3 w=radius; return max((ndl+w)/((1.+w)*(1.+w)),0.); }
// Lampe torche et lueur ponctuelle, sans carte d'ombre : la source est presque dans l'oeil.
uniform vec4 uTorche,uLueur; uniform vec3 uTorcheD,uLueurC;
vec3 lampes(vec3 P,vec3 N,vec3 V,vec3 alb,vec3 f0,float rough){ vec3 o=vec3(0.);
  if(uTorche.w>0.){ vec3 L=uTorche.xyz-P; float d2=dot(L,L),d=sqrt(d2); L/=d; float c=dot(-L,uTorcheD); if(c>.80){ float r=acos(min(c,1.)),k=.10*smoothstep(.60,.30,r)+.42*smoothstep(.33,.16,r)+.55*exp(-r*r*90.)+.10*exp(-carre((r-.19)*38.)); o+=uTorche.w*k/(.35+d2)*vec3(1.,.93,.80)*(alb/PI*sat(dot(N,L))+specGGX(N,V,L,f0,max(rough,.12))); } }
  if(uLueur.w>0.){ vec3 L=uLueur.xyz-P; float d2=dot(L,L); L*=inversesqrt(d2); o+=uLueur.w*uLueurC/(.25+d2)*(alb/PI*sat(dot(N,L)*.85+.15)+specGGX(N,V,L,f0,max(rough,.2))); } return o; }
`;

/** Du léger : la couleur finie sort directement du shader. Même étalonnage que FINAL_FS (post.ts), sans halo ni occlusion d'écran. */
export const FINIR = /* glsl */`
uniform vec4 uExpo; uniform vec3 uTeinteG,uAir;   // uExpo : exposition, densité de l'air, soleil visible dans l'air ; uAir : lumière ambiante là où l'on est
vec3 fin(vec3 c){ c*=uExpo.x; c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081; c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.05)*mix(vec3(.985,1.,1.03),vec3(1.018,1.,.975),smoothstep(.02,.6,l)); c=clamp(c,0.,1.); c=mix(12.92*c,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c))*uTeinteG;
  c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),.24*uApres*uCote); return mix(c,c*c*(3.-2.*c),mix(.16,.32,uCote)); }
/** Brume et air éclairé entre l'œil et le point ; D va de l'un à l'autre. */
vec3 brume(vec3 c,vec3 D,float z){ float l=length(D); vec3 d=D/l; float m=sat(dot(d,uSunDir)); if(uCote>.5&&z>6.){ float m2=m*m*m; vec3 h=skyBase(normalize(vec3(d.x,.02,d.z)))+uSunE*.030*m2*m2; c=mix(h,c,exp(-(z-6.)*uHaze)); }
  float T=exp(-uExpo.y*min(l,28.)); return c*T+(1.-T)*(uAir*.30+uSunE*uExpo.z*(.07+1.5*pow(m,10.))); }
`;
export const GOUT = LEGER ? /* glsl */`${FINIR}
layout(location=0) out vec4 o0; vec3 gVers=vec3(0.,0.,-1.);   // de l'œil au point ; à remplir avant emitG
void emitG(vec3 direct, vec3 indirect, vec3 Nw, float z){ vec3 c=direct+indirect*1.26; if(z<800.) c=brume(c,gVers,z); o0=vec4(fin(c),1.); }
` : /* glsl */`
layout(location=0) out vec4 oDirect;    // direct + spéculaire + émissif
layout(location=1) out vec4 oIndirect;  // diffus indirect, modulé ensuite par le SSAO
layout(location=2) out vec4 oNZ;        // normale vue, profondeur linéaire
void emitG(vec3 direct, vec3 indirect, vec3 Nw, float z){
  if(uReflectPass>.5){ oDirect=vec4(direct+indirect,1.); oIndirect=vec4(0.); oNZ=vec4(0.); return; }
  oDirect=vec4(direct,1.); oIndirect=vec4(indirect,1.); oNZ=vec4(normalize((viewMatrix*vec4(Nw,0.)).xyz),z);
}
`;
