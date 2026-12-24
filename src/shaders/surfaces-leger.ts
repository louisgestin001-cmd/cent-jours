// Le décor en rendu léger : les matières sont déjà cuites en carreaux (engine/Carreaux.ts). Il reste, par pixel, un carreau, deux bruits,
// la lumière cuite et l'ombre. Les usures de l'après, elles, se calculent sur place : c'est ce qui empêche les carreaux de se répéter à l'œil.
import { BRDF, COMMON, GOUT, LIGHTING, LISSE } from './common.ts';
/** Un carreau : matière cuite (`Mat`), taille en mètres, sol ou mur, hauteur au-dessus du plancher au moment de cuire. */
export interface Carreau { m: number; w: number; h: number; sol?: boolean; y?: number }
// Les tailles tombent juste sur les motifs : lames, damier, briques, planches de coffrage. L'ordre fait les numéros de couche plus bas.
export const CARREAUX: Carreau[] = [{ m: 1, w: 4, h: 4 }, { m: 10, w: 4.05, h: 4, sol: true }, { m: 11, w: 3.96, h: 3.96, sol: true }, { m: 12, w: 8 / 3.342, h: 2.5 }, { m: 13, w: 3, h: 3 }, { m: 18, w: 2.4, h: 2.4, y: 1 }, { m: 14, w: 2, h: 2, sol: true }, { m: 17, w: 3.4, h: 3.4 }, { m: 28, w: 2.82, h: 2.808 },
  { m: 20, w: 5.2, h: 4.3, sol: true }, { m: 21, w: 3.6, h: 3.6, sol: true }, { m: 30, w: 3.72, h: 3.72 }, { m: 23, w: 4.8, h: 4.8, sol: true }, { m: 24, w: 4.8, h: 4.8 }, { m: 25, w: 3.2, h: 3.2 }, { m: 26, w: 3.1416, h: 3.1 }, { m: 27, w: 3.4, h: 3.4, sol: true }, { m: 29, w: 2.4, h: 2.4, sol: true }, { m: 15, w: 3.4, h: 3.4, sol: true }];
const f = (n: number): string => { const t = n.toFixed(5); return t; };
/** matière -> couche */ const COUCHES = Array.from({ length: 34 }, (_, m) => m === 22 ? 11 : CARREAUX.findIndex(c => c.m === m));
const RUDE: Record<number, number> = { 10: 0.42, 11: 0.2, 12: 0.86, 13: 0.68, 14: 1, 15: 0.95, 17: 0.9, 18: 0.68, 20: 0.82, 21: 0.88, 22: 0.7, 23: 0.42, 24: 0.84, 25: 0.8, 26: 0.55, 27: 0.95, 28: 0.92, 29: 0.9, 30: 0.86, 31: 0.05 };
export const ENV_LEGER = /* glsl */`${LISSE}
${COMMON}${LIGHTING}${BRDF}${GOUT}
uniform highp sampler2DArray uLightmap,uCarreaux; uniform vec3 uKeyMix,uLampe,uUrgence;
in vec3 vP,vN,vAlb; in vec2 vLm,vUv; flat in int vMat,vBat; flat in vec2 vLieu; in float vZ; flat in vec4 vPeau; flat in float vClair;
const int COUCHE[34]=int[34](${COUCHES.join(',')}); const float RUDE[34]=float[34](${Array.from({ length: 34 }, (_, m) => f(RUDE[m] ?? 0.6)).join(',')});
const vec2 PAS[${CARREAUX.length}]=vec2[${CARREAUX.length}](${CARREAUX.map(c => `vec2(${f(1 / c.w)},${f(1 / c.h)})`).join(',')});
vec3 carreau(int k,vec2 q,vec3 alb){ vec4 t=texture(uCarreaux,vec3(q*PAS[k],float(k))); return t.rgb*t.rgb*mix(vec3(1.),alb*2.,t.a); }   // a : ce qui prend la couleur de l'exemplaire
vec3 gris(vec3 c,float k){ return mix(c,vec3(dot(c,vec3(.3,.6,.1))),k); }
void main(){
  vec3 P=vP,Ng=normalize(vN),A=vAlb; bool ville=uVille>.5; int M=vMat; float Y=P.y-vLieu.x; gVers=P-cameraPosition; vec3 V=-normalize(gVers);
  if(M==19){ vec3 e=A.r>=1000.?(A-1000.)*uUrgence:(A-10.)*uLampe; emitG(e*1.1,uAir*.5,Ng,vZ); return; }
  if(ville&&vPeau.w>=0.){ if(vLieu.y==-2.&&(M==17||M==28||M==30)){ M=vPeau.w<.5?17:vPeau.w<1.5?28:30; A=vPeau.rgb; } else if(vLieu.y>=0.&&(M==12||M==13||M==14||M==18)){ float a=h12(vec2(float(vBat)*.731+3.,vLieu.y)),b=h12(vec2(vLieu.y+7.,float(vBat)*.377)); A*=(a<.2?vec3(1.14,.98,.78):a<.4?vec3(.78,.98,1.14):a<.6?vec3(.88,1.10,.84):a<.8?vec3(1.12,.86,.84):vec3(1.))*mix(.76,1.14,b); } }
  vec3 w=abs(Ng); vec2 q=w.y>.6?P.xz:w.x>.6?P.zy:P.xy; float n=fbm(P*vec3(.62,.75,.62)+13.),n2=fbm(P*3.1+3.),rough=RUDE[clamp(M,0,33)]; vec3 alb,N=Ng; bool mur=w.y<.5;
  if(M==18&&Y>1.42) alb=carreau(4,q,vec3(.64,.62,.56)); else if(M<31) alb=carreau(max(COUCHE[M],0),q,A); else alb=A;
  if(M==12||M==13||M==18){ if(M==18){ if(mur) alb=mix(alb,A*.35,smoothstep(.030,.022,abs(Y-1.42))); if(Y<1.42) rough=.18; } if(mur) alb=mix(alb,vec3(.60,.57,.50)*(1.-.35*smoothstep(.006,.0,abs(Y-.100))),smoothstep(.113,.105,Y));
    if(uApres>0.){ alb*=mix(.44,.96,sat(n*1.5-.22)); float cl=smoothstep(.565,.60,n2*.62+n*.40+.10*smoothstep(1.2,2.6,Y)); alb=mix(alb,vec3(.42,.38,.32)*mix(.74,1.06,n2),cl); rough=.93; } }
  else if(M==17){ alb*=mix(.70,1.,smoothstep(-.15,.5,P.y+.25*n2))*mix(.90,1.06,n); if(uApres>0.){ float nu=smoothstep(.540,.572,n*.74+n2*.30+.10*smoothstep(1.4,.0,P.y)); if(nu>0.) alb=mix(mix(alb,carreau(8,q,vec3(.33,.16,.10)),nu),vec3(.50,.47,.42),.6*smoothstep(0.,.5,nu)*smoothstep(1.,.5,nu)); } }
  else if(M==22&&mur){ float us=smoothstep(.55,.61,n2+.05+.10*smoothstep(.25,.0,Y)-.085*step(A.g,A.b)),h=step(Y,1.18); vec3 pe=mix(mix(vec3(.60,.585,.50),A,h)*mix(.84,1.06,n),vec3(.55,.36,.07),smoothstep(.028,.020,abs(Y-1.18))); alb=mix(pe*mix(1.,dot(alb,vec3(.85)),.45),alb*.92,us); rough=mix(mix(.62,.34,h),.88,us); }
  else if(M==20){ alb*=mix(.78,1.2,n); if(vAlb.g<=vAlb.r){ float li=smoothstep(.070,.056,abs(vUv.x-3.))*step(fract(vUv.y/4.6),.52)+smoothstep(.057,.043,abs(abs(vUv.x-3.)-2.72)); alb=mix(alb,vec3(.56,.55,.50),sat(li)*(.35+.65*smoothstep(.36,.50,n2))*.82); } }
  else if(M==31) alb=vec3(.02,.024,.025);
  else if(M==32){ float t=uTime,s0=-P.z; vec2 a=P.xz*.22+vec2(0.,t*.10),b=P.xz*vec2(.9,1.6)+vec2(t*.25,t*.9); float h=vnoise2(a*vec2(.8,2.)),h1=vnoise2(b),h2=vnoise2(b*2.7+t*.6); N=normalize(Ng+vec3((h1-.5)*.34+(h2-.5)*.2,0.,(h-.5)*.4+(h2-h1)*.3)*mix(.25,1.,1./(1.+vZ*.03))); float ph=s0*.22+t*.16+n*1.5,ec=sat(smoothstep(.80,.985,fract(ph))*smoothstep(1.,.985,fract(ph))*smoothstep(17.,3.,s0)*smoothstep(.40,.60,h1)*1.4+smoothstep(1.6,.1,s0)*smoothstep(.40,.62,h2)); alb=mix(mix(mix(vec3(.16,.30,.26),vec3(.045,.145,.150),sat(s0/9.)),vec3(.008,.040,.058),sat((s0-6.)/34.)),vec3(.78,.80,.78),ec); rough=mix(.085,.85,ec); }
  else if(M==33){ float sw=.135+.055*sin(uTime*.5+P.x*.13+n*4.),mo=smoothstep(sw+.16,sw,P.y+.05*n2); alb=A*mix(.80,1.12,n)*mix(.90,1.08,n2)*(1.+.045*sin(P.z*21.+n*16.+P.x*3.)*(1.-mo)); alb*=mix(vec3(1.),vec3(.46,.43,.40),mo); rough=mix(.95,.14,smoothstep(sw+.02,sw-.03,P.y+.03*n2)); }
  else alb*=mix(.86,1.12,n);
  if(uApres>0.){ bool ext=M==17||M==20||M==21||M==24||M==15||M==27||M==28||M==30; float up=smoothstep(.55,.92,Ng.y),ce=up*(ext?smoothstep(.30,.56,n*.62+n2*.42):smoothstep(.44,.70,n*.55+n2*.45)*.62); alb=mix(alb,vec3(.215,.203,.188)*mix(.74,1.16,n2),ce*.92); rough=mix(rough,1.,ce);
    if(ext){ if(up<.5) alb=gris(alb*mix(1.,.34,smoothstep(.30,.75,n+.32*dot(Ng,vec3(.62,0.,-.62)))),.35); if(vUv.x<-500.){ float x=abs(vUv.x+1000.)*2.,y=max(vUv.y,0.); alb*=mix(1.,.085,sat(1.35*smoothstep(1.,.55,x+.55*(n2-.45)+.12*y)*smoothstep(1.05,-.05,y+.7*(n2-.5))*smoothstep(1.,.86,x))); } } }
  float nv=sat(dot(N,V)),nl=dot(N,uSunDir),vis=dot(Ng,uSunDir)>0.&&nl>0.?sunVisibility(P,Ng,0.,true)*ronds(P):0.; vec3 f0=vec3(.04),direct=vis*uSunE*(alb/PI*max(nl,0.)+(rough<.5?specGGX(N,V,uSunDir,f0,rough):vec3(0.)))+lampes(P,N,V,alb,f0,rough),E0;
  if(vLm.x>=0.){ E0=uKeyMix.z<.004?texture(uLightmap,vec3(vLm,uKeyMix.x)).rgb:mix(texture(uLightmap,vec3(vLm,uKeyMix.x)).rgb,texture(uLightmap,vec3(vLm,uKeyMix.y)).rgb,uKeyMix.z); if(ville) E0*=vLieu.y>=0.?vClair:clamp(jour(P+vec3(Ng.x,0.,Ng.z)*2.5)/.62,.30,1.12); }
  else if(ville) E0=shIrr(SH3(uCielR,uCielG,uCielB),Ng)*jour(P); else E0=shIrr(probeAt(P+Ng*.35),Ng);
  vec3 Lr=E0/PI; if(M>=31&&rough<.5){ vec3 R=reflect(-V,N); R.y=abs(R.y); Lr=skyBase(normalize(R))*(M==31?(ville?.45*jour(P):.75):1.); } direct+=Lr*envSpec(f0,rough,nv)*.8; emitG(direct,E0*alb/PI,N,vZ);
}`;
