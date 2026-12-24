// Passes plein écran : SSAO, composition, eau, volumétrique, exposition, bloom, ACES, anticrénelage.
import { COMMON, LIGHTING } from './common.ts';
export const FS_VS = /* glsl */`out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = `${COMMON} in vec2 vUv; layout(location=0) out vec4 o;
vec3 sain(vec3 c){ return any(isnan(c))||any(isinf(c))?vec3(0.):c; }`;

export const SSAO_FS = /* glsl */`${HEAD}
uniform sampler2D uNZ; uniform vec2 uTanF,uTanC; uniform float uRadius;   // uTanC : décentrage de la projection, non nul pour chaque œil d'un casque
vec3 vpos(vec2 u,float z){ return vec3((u*2.-1.+uTanC)*uTanF*z,-z); }
void main(){ vec4 g=texture(uNZ,vUv); if(g.a>200.){ o=vec4(1.,g.a,0,0); return; }
  vec3 P=vpos(vUv,g.a),N=normalize(g.xyz); float R=uRadius, rs=min(R/(uTanF.y*g.a)*.5,.22), phi=ign(gl_FragCoord.xy)*6.2831853, s=0.; const int K=16;
  for(int i=0;i<K;i++){ float a=(float(i)+.5)/float(K); float t=a*4.*6.2831853+phi; vec2 u=vUv+vec2(cos(t)*uTanF.y/uTanF.x,sin(t))*rs*a;
    float z=texture(uNZ,u).a; vec3 d=vpos(u,z)-P; float dd=dot(d,d); float f=max(0.,1.-dd/(R*R)); s+=f*f*max(0.,dot(d,N)-.004-.0022*g.a)/(dd+.008); }              // occlusion de contact : cosinus sur distance, portée finie
  float ao=max(0.,1.-s*1.55*R/float(K)*2.); o=vec4(ao*ao*.4+ao*.6,g.a,0.,0.); }`;
export const BLUR_FS = /* glsl */`${HEAD}
uniform sampler2D uTex,uZ; uniform vec2 uDir; uniform float uZComp;   // flou séparable guidé par la profondeur
float zAt(vec2 u){ return uZComp>.5?texture(uTex,u).g:texture(uZ,u).a; }
void main(){ float z0=zAt(vUv); vec4 s=texture(uTex,vUv)*.2; float w=.2; for(int i=1;i<=4;i++){ float k=.2*exp(-float(i*i)*.11); for(int j=-1;j<=1;j+=2){ vec2 u=vUv+uDir*float(i*j); float q=k*exp(-abs(zAt(u)-z0)*9./(z0*.25+.4)); s+=texture(uTex,u)*q; w+=q; } } o=s/w; if(uZComp>.5) o.g=z0; }`;
const UPSAMPLE = /* glsl */`
vec4 upsample(sampler2D t,sampler2D nz,vec2 u,float z){ vec2 r=vec2(textureSize(t,0)),p=u*r-.5,f=fract(p); vec2 b=(floor(p)+.5)/r; vec4 s=vec4(0.); float w=0.;
  for(int j=0;j<2;j++)for(int i=0;i<2;i++){ vec2 q=b+vec2(i,j)/r; float k=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y)+.001; k*=1./(.02+abs(texture(nz,q).a-z)/(z*.1+.05)); s+=texture(t,q)*k; w+=k; } return s/w; }`;
export const COMPOSE_FS = /* glsl */`${HEAD}${UPSAMPLE}
uniform sampler2D uDirect,uIndirect,uNZ,uAO; uniform vec3 uMix; // poids direct, indirect, AO
void main(){ float z=texture(uNZ,vUv).a; float ao=z>200.?1.:mix(1.,upsample(uAO,uNZ,vUv,z).r,uMix.z);
  vec3 a3=vec3(ao); a3=max(a3,((a3*.6-.55)*ao+.95)*ao);    // rebonds dans les creux clairs
  o=vec4(texture(uDirect,vUv).rgb*uMix.x*mix(1.,ao,.18)+texture(uIndirect,vUv).rgb*uMix.y*a3,1.); }`;

export const COPY_FS = /* glsl */`${HEAD} uniform sampler2D uTex; void main(){ o=texture(uTex,vUv); }`;

export const VOL_FS = /* glsl */`${HEAD}${LIGHTING}
uniform sampler2D uNZ; uniform mat4 uCamW; uniform vec2 uTanF,uTanC; uniform float uDensity; uniform int uPas; uniform vec4 uTorche; uniform vec3 uTorcheD;
vec3 torche(vec3 p){ if(uTorche.w<=0.) return vec3(0.); vec3 L=p-uTorche.xyz; float d2=dot(L,L),c=dot(L,uTorcheD)/sqrt(d2+1e-4); return vec3(1.,.93,.80)*uTorche.w*.020*smoothstep(.90,.985,c)/(1.2+d2); }
float hg(float c,float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(1.+g2-2.*g*c,1.5)); }
void main(){ float z=texture(uNZ,vUv).a; vec3 vd=vec3((vUv*2.-1.+uTanC)*uTanF,-1.); vec3 d=mat3(uCamW)*vd; float l=length(d); d/=l; vec3 O=uCamW[3].xyz;
  float tm=min(z*l,28.); if(d.y<0.){ float tw=(uWater-O.y)/d.y; if(tw>0.) tm=min(tm,tw); }
  int S=uPas; float dt=tm/float(S), j=ign(gl_FragCoord.xy), T=1.; vec3 L=vec3(0.); float c=dot(d,uSunDir), ph=.62*hg(c,.68)+.38*hg(c,-.15);
  for(int i=0;i<S;i++){ vec3 p=O+d*(float(i)+j)*dt; float out1=smoothstep(uOutX,uOutX+2.5,p.x);
    float den=uDensity*(.55+.9*vnoise(p*vec3(.7,.9,.7)+vec3(uTime*.05,-uTime*.03,0)))*(1.+1.6*exp(-max(0.,p.y-uWater)*1.5))*mix(1.,.35,out1);
    float v=shadowPCSS(uShStatic,uShStaticZ,uShStaticM,uShStaticI,p,1.,0.,true); if(v>0.&&uDynShade>.9) v*=shadowPCSS(uShDyn,uShDynZ,uShDynM,uShDynI,p,1.,0.,true);
    SH3 sh=probeAt(p); vec3 amb=.282095*vec3(sh.r.x,sh.g.x,sh.b.x); amb=mix(amb,uHorizon*.5,out1);
    float a=exp(-den*dt); L+=T*(1.-a)*(uSunE*ronds(p)*v*ph*2.1+amb*.30+torche(p)); T*=a; }
  o=vec4(L,T); }`;
export const VOLMIX_FS = /* glsl */`${HEAD}${UPSAMPLE} uniform sampler2D uTex,uVol,uNZ; uniform float uAmt; uniform mat4 uCamW; uniform vec2 uTanF,uTanC;
void main(){ float z=texture(uNZ,vUv).a; vec4 v=upsample(uVol,uNZ,vUv,z); vec3 c=texture(uTex,vUv).rgb; 
  if(uCote>.5&&z>6.&&z<800.){ vec3 d=normalize(mat3(uCamW)*vec3((vUv*2.-1.+uTanC)*uTanF,-1.)); float od=(z-6.)*uHaze; od*=mix(1.,.65+.7*fbm(vec3(d*3.2)+vec3(uTime*.05,0.,uTime*.03)),uApres);
    float av=pow(sat(dot(d,uSunDir)),6.); c=mix((skyBase(normalize(vec3(d.x,.02,d.z)))+uSunE*.030*av*uCote)*skyVis(),c,exp(-od)); }   // perspective aérienne
  vec3 r=mix(c,c*v.a+v.rgb,uAmt); if(any(isnan(r))||any(isinf(r))) r=vec3(0.); o=vec4(r,1.); }`;   // un pixel invalide ne doit jamais atteindre le halo

// Faible profondeur de champ : cercle de confusion pris dans la profondeur, 22 échantillons en spirale.
export const DOF_FS = /* glsl */`${HEAD} uniform sampler2D uTex,uNZ; uniform vec2 uFocus; // distance nette, force
float coc(float z){ return clamp(abs(z-uFocus.x)-1.1,0.,14.)/max(z,1.)*uFocus.y; }
void main(){ float z=min(texture(uNZ,vUv).a,60.),c=coc(z); vec3 s=texture(uTex,vUv).rgb; float w=1.; if(c>.0006){ float phi=ign(gl_FragCoord.xy)*6.28; vec2 asp=vec2(uRes.y/uRes.x,1.);
  for(int i=0;i<22;i++){ float r=sqrt((float(i)+.5)/22.),a=float(i)*2.39996+phi; vec2 u=vUv+vec2(cos(a),sin(a))*r*c*asp; float zz=min(texture(uNZ,u).a,60.),k=smoothstep(r*c*.5,r*c+1e-4,coc(zz)+(zz>z?c*.8:0.)); s+=min(texture(uTex,u).rgb,vec3(30.))*k; w+=k; } } o=vec4(s/w,1.); }`;
export const LUM_FS = /* glsl */`${HEAD} uniform sampler2D uTex; void main(){ vec3 c=min(sain(texture(uTex,vUv).rgb),vec3(60.)); vec2 q=vUv*2.-1.; float w=exp(-dot(q,q)*.9); float l=log2(dot(c,vec3(.2126,.7152,.0722))+1e-3); o=vec4(l*w,w,0.,1.); }`;
export const ADAPT_FS = /* glsl */`${HEAD} uniform sampler2D uTex,uPrev; uniform float uDt; void main(){ vec2 m=textureLod(uTex,vec2(.5),10.).rg; float t=m.x/max(m.y,1e-4), p=texelFetch(uPrev,ivec2(0),0).r; bool mt=isnan(t)||isinf(t),mp=isnan(p)||isinf(p); if(mt) t=mp?0.:p; if(mp) p=t; /* une image invalide ne doit pas noircir les suivantes */ float s=t>p?2.6:1.3; o=vec4(uDt<0.?t:mix(p,t,1.-exp(-uDt*s)),0,0,1); }`;
export const BDOWN_FS = /* glsl */`${HEAD} uniform sampler2D uTex,uExp; uniform float uFirst; vec3 S(vec2 u){ vec3 c=sain(texture(uTex,u).rgb); return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.02):c; }
void main(){ vec2 e=.5/uRes; vec3 c=S(vUv)*4.+S(vUv+e)+S(vUv-e)+S(vUv+vec2(e.x,-e.y))+S(vUv+vec2(-e.x,e.y)); o=vec4(c/8.,1.); }`;
export const BUP_FS = /* glsl */`${HEAD} uniform sampler2D uTex,uBase; uniform float uK; void main(){ vec2 e=1./uRes; vec3 c=vec3(0.); c+=texture(uTex,vUv+vec2(-2,0)*e).rgb+texture(uTex,vUv+vec2(2,0)*e).rgb+texture(uTex,vUv+vec2(0,2)*e).rgb+texture(uTex,vUv+vec2(0,-2)*e).rgb;
  c+=2.*(texture(uTex,vUv+vec2(-1,1)*e).rgb+texture(uTex,vUv+vec2(1,1)*e).rgb+texture(uTex,vUv+vec2(1,-1)*e).rgb+texture(uTex,vUv+vec2(-1,-1)*e).rgb); o=vec4(mix(texture(uBase,vUv).rgb,c/12.,uK),1.); }`;
export const FINAL_FS = /* glsl */`${HEAD} uniform sampler2D uTex,uBloom,uExp,uDbg; uniform float uBloomK,uEV; uniform int uDebug; uniform vec4 uFx; uniform vec3 uTeinte,uNoir; uniform vec2 uTanF,uTanC; uniform vec3 uCasque;   // uCasque : 1 dans le casque, œillères de confort, bord du masque à gaz
vec3 aces(vec3 c){ // RRT+ODT ajustés, primaires AP1
  c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;
  return sat3(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b)); }
vec3 srgb(vec3 c){ return mix(12.92*c,1.055*pow(max(c,vec3(1e-6)),vec3(1./2.4))-.055,step(.0031308,c)); }
void main(){ float ex=.17/exp2(mix(uNoir.y+2.5,clamp(texelFetch(uExp,ivec2(0),0).r,uNoir.y,4.),uNoir.z))*exp2(uEV);
  if(uDebug>0){ vec4 t=texture(uDbg,vUv); vec3 c=uDebug==1?t.rgb*.5+.5:(uDebug==2?vec3(t.r):(uDebug==3?srgb(aces(t.rgb*ex*1.8)):srgb(aces(t.rgb*ex*4.)))); if(uDebug==1&&t.a>200.) c=vec3(.5,.5,1.)*.2; o=vec4(c,1.); return; }
  vec3 c=mix(sain(texture(uTex,vUv).rgb),texture(uBloom,vUv).rgb,uBloomK)*ex; vec2 q=vUv-.5; if(uCasque.x>.5) q=(vUv*2.-1.+uTanC)*uTanF*.42; else c*=1.-dot(q,q)*.45; c=aces(c*1.60);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.05); c*=mix(vec3(.985,1.,1.03),vec3(1.018,1.,.975),smoothstep(.02,.6,l)); c=srgb(sat3(c)); c*=uTeinte; c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),.24*uApres*uCote); c=mix(c,c*c*(3.-2.*c),mix(.16,.32,uCote)); { float r2=dot(q,q); c=mix(c,c*vec3(1.,.25,.2)*.7+vec3(.16,0.,0.),uFx.y*smoothstep(.10,.55,r2)); vec2 gp=floor(gl_FragCoord.xy); float ft=floor(uTime*24.); c+=(h12(gp+fract(ft*.137)*977.)-.5)*.045*uFx.z*(1.-.5*l); if(uFx.x>0.){ float b=h12(floor(gp/vec2(2.,1.))+fract(ft*.371)*1931.); c+=vec3(.9,.95,1.)*step(1.-.0035*uFx.x,b); c+=vec3(.05,.07,.02)*uFx.x*(h12(vec2(floor(gl_FragCoord.y/3.),ft))-.5); } c=mix(c,vec3(1.,.96,.88),uFx.w); if(uCasque.x>.5){ float a=length(q)/.42, b=mix(1.75,.62,uCasque.y); c*=smoothstep(b+.34,b,a); c*=mix(1.,smoothstep(1.24,.92,length(q/.42*vec2(.86,1.06)))*.985+.015,uCasque.z); } c*=1.-uNoir.x; }   // étalonnage : ombres un peu froides, lumières un peu chaudes, pied et épaule doux
  o=vec4(c+(ign(gl_FragCoord.xy)-.5)/255.,1.); }`;
// Anticrénelage : on suit la tangente du gradient de luminance et on refuse les échantillons hors plage locale.
export const AA_FS = /* glsl */`${HEAD} uniform sampler2D uTex; float Y(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){ vec2 e=1./uRes; vec3 m=texture(uTex,vUv).rgb,ca=texture(uTex,vUv+e*vec2(-1,-1)).rgb,cb=texture(uTex,vUv+e*vec2(1,-1)).rgb,cc=texture(uTex,vUv+e*vec2(-1,1)).rgb,cd=texture(uTex,vUv+e).rgb; float a=Y(ca),b=Y(cb),c=Y(cc),d=Y(cd),y=Y(m); vec3 flou=(ca+cb+cc+cd)*.25;
  float lo=min(y,min(min(a,b),min(c,d))),hi=max(y,max(max(a,b),max(c,d))); float net=.30*(1.-smoothstep(.05,.30,hi-lo));             // netteté : seulement hors des arêtes franches
  if(hi-lo<max(.03,hi*.08)){ o=vec4(sat3(m+(m-flou)*net),1.); return; }
  vec2 t=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03,.004); t=clamp(t/(min(abs(t.x),abs(t.y))+r),-7.,7.)*e;
  vec3 A=.5*(texture(uTex,vUv-t/6.).rgb+texture(uTex,vUv+t/6.).rgb),B=.5*A+.25*(texture(uTex,vUv-t*.5).rgb+texture(uTex,vUv+t*.5).rgb); float yb=Y(B); o=vec4(yb<lo||yb>hi?A:B,1.); }`;

/** Rendu léger : tout ce qui se pose sur l'image finie (noir, éclair blanc, coup reçu, œillères, bord du masque), en un seul voile. */
export const VOILE_FS = /* glsl */`${HEAD} uniform vec4 uFx; uniform vec3 uNoir,uCasque; uniform vec2 uTanF,uTanC;
void main(){ vec2 q=vUv-.5; if(uCasque.x>.5) q=(vUv*2.-1.+uTanC)*uTanF*.42; float r2=dot(q,q),r=uFx.y*smoothstep(.10,.55,r2),a=length(q)/.42,b=mix(1.75,.62,uCasque.y),k=1.; if(uCasque.x>.5){ k*=smoothstep(b+.34,b,a); k*=mix(1.,smoothstep(1.24,.92,length(q/.42*vec2(.86,1.06)))*.985+.015,uCasque.z); }
  vec4 v=vec4(.16*r,0.,0.,.55*r); v=vec4(mix(v.rgb,vec3(1.,.96,.88),uFx.w),mix(v.a,1.,uFx.w)); k*=1.-uNoir.x; o=vec4(v.rgb*k,1.-(1.-v.a)*k); }`;
