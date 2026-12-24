// Végétation : champ de brins, feuillages en cartes découpées, bois et pierres. Teintes et vent partagés avec le terrain.
import { BRDF, COMMON, GOUT, LIGHTING } from './common.ts';
/** Palette de la lande et rafales : la même formule colore les brins et le sol, donc le raccord au loin ne se voit pas. */
export const LANDE = /* glsl */`
uniform sampler2D uCouvert;                      // herbe, sous-bois, sécheresse, pierraille
vec4 couvertAt(vec2 p){ vec2 u=(p-uHeightR.xy)*uHeightR.zw; return texture(uCouvert,u)*step(0.,min(min(u.x,u.y),min(1.-u.x,1.-u.y))); }
vec3 teinteLande(vec2 p,float sec){ float a=vnoise2(p*.10+3.),b=vnoise2(p*.43+17.),c=vnoise2(p*.026+8.);
  vec3 t=mix(vec3(.058,.088,.020),vec3(.104,.122,.030),a); t=mix(t,vec3(.040,.074,.024),smoothstep(.55,.95,b)*.55);
  return mix(t,mix(vec3(.190,.150,.060),vec3(.135,.100,.046),b),sat(sec*.85+.35*(c-.5)+.30*(a-.5))); }
const vec2 VENT=vec2(.93,.37);
float rafale(vec2 p,float t){ float g=vnoise2(p*vec2(.070,.085)-VENT*t*.34),f=vnoise2(p*.31-VENT*t*.95); return smoothstep(.30,.86,g*.78+f*.30); }
/** Balancement d'un arbre : le tronc fléchit en bloc, le houppier respire. */
vec3 balance(vec3 w,vec3 pied,float t){ float h=max(w.y-pied.y,0.),g=rafale(pied.xz,t),ph=pied.x*1.3+pied.z*2.1; vec2 d=VENT*(.0018+.0040*g)*h*h; d+=vec2(sin(t*1.1+ph),cos(t*.9+ph*1.7))*.0011*h*h*(.4+g); return w+vec3(d.x,-.12*length(d)*sat(h*.2),d.y); }
`;
const SOL = /* glsl */`
float hTexel(ivec2 q){ return texelFetch(uHeight,clamp(q,ivec2(0),textureSize(uHeight,0)-1),0).r; }
/** Hauteur bilinéaire (texture flottante non filtrable) et normale tirée des quatre mêmes lectures. */
float solAt(vec2 p,out vec3 n){ vec2 s=vec2(textureSize(uHeight,0)),u=(p-uHeightR.xy)*uHeightR.zw*s-.5; ivec2 i=ivec2(floor(u)); vec2 f=fract(u); float a=hTexel(i),b=hTexel(i+ivec2(1,0)),c=hTexel(i+ivec2(0,1)),d=hTexel(i+ivec2(1)); vec2 pas=1./(uHeightR.zw*s);
  n=normalize(vec3(-mix(b-a,d-c,f.y)/pas.x,1.,-mix(c-a,d-b,f.x)/pas.y)); return mix(mix(a,b,f.x),mix(c,d,f.x),f.y); }
`;
/** Densité de brins au m² selon la distance : les brins d'un carreau forment une suite à faible discrépance, tout préfixe reste régulier. */
export const DENSITE = { d0: 1350, r: 6, fin: 50 };
export const TUILE = 1.5;
export const HERBE_VS = /* glsl */`
${COMMON}${LIGHTING}${LANDE}${SOL}
#ifdef FLEUR
in vec2 aPetale;
#endif
in vec2 aTuile; in vec4 aBrin;                    // cellule monde ; côté, hauteur 0..1, indice, sous-brin
uniform vec4 uPresse[12];
out vec3 vP,vN,vNs,vAlb,vInd; out vec4 vBrin; out float vZ;
void main(){
  float idx=aBrin.z; vec2 h0=h33(vec3(aTuile,3.)).xy; vec2 f=fract(h0+(idx+1.)*vec2(.7548776662,.5698402909));
  vec2 xz=(aTuile+f)*${TUILE.toFixed(2)}; vec3 hs=h33(vec3(aTuile*1.7+31.,idx+aBrin.w*131.)),hr=h33(vec3(aTuile*2.3+11.,idx*1.31+7.+aBrin.w*57.));
  vec4 cv=couvertAt(xz); vec3 Ns; float y=solAt(xz,Ns); vec3 R0=vec3(xz.x,y,xz.y),vd=cameraPosition-R0; float d=length(vd);
  float D=${DENSITE.d0.toFixed(1)}/(1.+d*d/${(DENSITE.r ** 2).toFixed(2)})*${(TUILE * TUILE).toFixed(3)}, fin=smoothstep(${DENSITE.fin.toFixed(1)},${(DENSITE.fin * 0.7).toFixed(1)},d);
  // Touffes : le brin prend le port, la taille et l'espèce du pied le plus proche
  vec2 q=xz/.42,ci=floor(q),bc=vec2(0.); float bd=9.; vec3 bh=vec3(.5); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 g=ci+vec2(i,j); vec3 o=h33(vec3(g,5.)); vec2 r=g+o.xy-q; float l=dot(r,r); if(l<bd){ bd=l; bc=r; bh=vec3(o.z,fract(o.z*17.3),fract(o.z*91.7)); } }
  float garde=cv.r*smoothstep(.02,.35,cv.r+.25*(hr.x-.5)),k=sat((D*garde-idx)/(D*garde*.18+1e-3)); k*=fin;
  bool epi=mod(idx,83.)<.5&&bh.y>.35, large=!epi&&bh.z>.80;       // graminée montée, ou rosette à feuilles larges
  float sec=sat(cv.b+.55*(bh.x-.5)+.30*(hs.x-.5)),haut=(.17+.24*vnoise2(xz*.23+40.)*mix(1.15,.8,cv.b))*(.55+.9*bh.y)*(.62+.6*hs.y)*mix(.45,1.,sqrt(cv.r))*(1.-.35*cv.g);
  float W=mix(.0042,.0068,hs.z)*pow(1.+d*d/${(DENSITE.r ** 2).toFixed(2)},.40);
  if(large){ haut*=.55; W*=2.1; sec*=.4; } if(epi){ haut=haut*1.45+.10; sec=max(sec,.75); }
#ifdef FLEUR
  { float lit=smoothstep(.52,.66,vnoise2(xz*.16+70.)); k=step(hr.y,lit*.9)*smoothstep(16.,11.,d)*step(.45,cv.r); haut=.16+.20*hs.y; W=.0035; sec=.1; large=epi=false; }
#endif
  haut*=k*mix(1.,.62,uApres); float t=aBrin.y;
  vec2 dir=normalize(vec2(cos(hs.x*6.2832+bh.x*6.),sin(hs.x*6.2832+bh.x*6.))-bc*1.3); float pli=(.25+.75*hr.z)*(epi?.35:.85);
  float g=rafale(xz,uTime); vec2 b=dir*pli+VENT*(.10+.75*g)+.10*(.3+g)*vec2(sin(uTime*(2.6+hs.y)+hr.x*30.),cos(uTime*(2.1+hs.z)+hr.y*30.));
  float foule=0.; if(d<30.) for(int i=0;i<12;i++){ vec4 p=uPresse[i]; vec2 e=xz-p.xz; float l=length(e); if(l<p.w&&abs(y-p.y)<1.2+p.w){ float w=smoothstep(p.w,p.w*.35,l); foule=max(foule,w); b=mix(b,e/(l+.02)*1.9,w); } }
  haut*=1.-.45*foule; float L=min(length(b),1.9); b*=L/(length(b)+1e-4);
  float px=d*.00075; W=max(W,px*1.15);                        // jamais plus fin que le pixel : pas de scintillement
  vec3 P=R0+vec3(b.x*.62*haut*t*t,haut*t*(1.-.24*L*t),b.y*.62*haut*t*t)+vec3(0.,-.012,0.); vec3 T=normalize(vec3(b.x*1.24*t,1.-.48*L*t,b.y*1.24*t)+1e-4);
  vec2 df=normalize(vec2(-vd.z,vd.x)+1e-5); vec2 sd=vec2(-dir.y,dir.x); sd*=dot(sd,df)<0.?-1.:1.; sd=normalize(mix(sd,df,mix(.30,.92,smoothstep(6.,24.,d)))); vec3 S=vec3(sd.x,0.,sd.y);
  float prof=epi?(t<.5?.35:(t<.99?1.75:.1)):(t<.01?.75:mix(1.,.55,t)); if(t>.995) prof=0.; if(aBrin.w>0.) P.xz+=(hs.yz-.5)*.12*k;
#ifdef FLEUR
  vec3 cour=normalize(vec3(b.x*.5+.2*(hs.x-.5),1.,b.y*.5+.2*(hs.y-.5))); vec3 X=normalize(cross(cour,vec3(.3,.1,1.))),Y=cross(X,cour); float ro=(.010+.010*hs.z)*step(.01,k)*(1.+d*.05); prof=.6; if(aBrin.w>.5){ P=R0+vec3(b.x*.62*haut,haut*(1.-.24*L),b.y*.62*haut)+(X*aPetale.x+Y*aPetale.y)*ro+cour*dot(aPetale,aPetale)*ro*.35; T=cour; W=0.; }
#endif
  P+=S*aBrin.x*W*prof; vec3 N=normalize(cross(S,T)); if(dot(N,vd)<0.) N=-N; vN=normalize(N+S*aBrin.x*.55+vec3(0.,.35,0.)); vNs=Ns;
  vec3 base=teinteLande(xz,sec); vec3 c=base*mix(.72,1.35,hs.y)*mix(vec3(1.),vec3(1.12,1.,.78),hr.x*.7); if(large) c=mix(c,vec3(.050,.092,.030),.6); if(epi) c=mix(c,vec3(.185,.138,.068),t>.5?.85:.45); c*=1.-.25*foule;
#ifdef FLEUR
  if(aBrin.w>.5){ float s=bh.x; vec3 pc=s<.45?vec3(.72,.70,.62):(s<.75?vec3(.62,.42,.05):vec3(.34,.24,.52)); c=dot(aPetale,aPetale)<.1?vec3(.52,.36,.05):pc; }
#endif
  { float g=dot(c,vec3(.3,.6,.1)); c=mix(c,mix(vec3(.115,.092,.058),vec3(.20,.17,.125),hs.x)*(.55+4.*g),uApres); } vAlb=c; vBrin=vec4(aBrin.x,t,(epi?1.:0.)+(d<9.?0.:2.),cv.r*(1.-foule)*(1.-.5*smoothstep(12.,40.,d)));
  SH3 sh=probeAt(R0+vec3(0.,.35,0.)); vInd=mix(shIrr(sh,vN),shIrr(sh,vec3(0.,1.,0.)),.5); vP=P; if(k<=0.) P=vec3(0.,-1e3,0.);
  vec4 v=viewMatrix*vec4(P,1.); vZ=-v.z; gl_Position=projectionMatrix*v; }`;
export const HERBE_FS = /* glsl */`
${COMMON}${LIGHTING}${BRDF}${GOUT}
in vec3 vP,vN,vNs,vAlb,vInd; in vec4 vBrin; in float vZ;
void main(){ float t=vBrin.y; bool epi=mod(vBrin.z,2.)>.5;
  if(epi&&t>.55&&vBrin.z<1.5){ float s=abs(vBrin.x),e=fract(t*17.+sign(vBrin.x)*.25); if(s>.45+.55*e) discard; }        // épillets
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN); float nl=dot(N,uSunDir),dens=vBrin.w,vis=sunVisibility(vP+uSunDir*.05,vNs,0.,true);
  float creux=mix(1.,mix(.20,1.,smoothstep(0.,.85,t)),dens),ciel=mix(1.,mix(.22,1.,smoothstep(-.05,.9,t)),dens);          // le pied des brins est dans l'ombre des autres
  vec3 alb=vAlb*mix(.62,1.16,t)*(1.-.18*smoothstep(.35,0.,abs(vBrin.x))*step(vBrin.z,1.5));                               // nervure
  vec3 tr=alb*vec3(1.35,1.45,.42); float dos=pow(sat(dot(-V,uSunDir)),3.);
  vec3 direct=uSunE*vis*creux*(alb/PI*max(nl,0.)*.85+alb/PI*.22+tr/PI*(max(-nl,0.)*.75+dos*.85*t)+specGGX(N,V,uSunDir,vec3(.035),.46)*.55*t);
  direct+=lampes(vP,N,V,alb,vec3(.03),.6); emitG(direct,vInd*ciel*(alb*.8+tr*.2)/PI,normalize(vNs+N*.25),vZ); }`;

