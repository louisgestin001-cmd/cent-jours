// Matériaux du décor cuit (sols, murs, plafonds), ciel, et passe de profondeur des ombres.
import { BRDF, COMMON, GOUT, LIGHTING, LISSE } from './common.ts';
import { MATIERE } from './matiere.ts';
import { LEGER } from '../engine/Leger.ts';
import { ENV_LEGER } from './surfaces-leger.ts';
/** Toutes les matières, calculées : le rendu complet les évalue à chaque pixel, le rendu léger les cuit au démarrage (cuisson.ts). */
export const MATIERES = /* glsl */`
struct Surf { vec3 alb; float rough; float bump; };
float tileMask(vec2 p,float joint,out vec2 id,out vec2 q){ vec2 w=fwidth(p); float px=max(w.x,w.y); w=min(w,vec2(px)); id=floor(p); q=fract(p)-.5; vec2 d=.5-abs(q);
  vec2 k=smoothstep(vec2(0.),max(vec2(joint),w*1.2),d); float far=sat(joint*1.6/max(px,1e-5)); return mix(1.-joint*2.,min(k.x,k.y),far*sat(1.5-px)); }
vec3 gris(vec3 c,float k){ return mix(c,vec3(dot(c,vec3(.3,.6,.1))),k); }
float houle(vec2 w,float t){ return .34*vnoise2(w*vec2(.16,.42)+vec2(0.,t*.42))+.16*vnoise2(w*vec2(.62,1.15)+vec2(t*.22,t*.80))+.060*vnoise2(w*2.9+vec2(-t*.7,t*1.2))+.022*vnoise2(w*7.3+vec2(t*1.3,t*1.7)); }
float fissure(vec2 p,float w){ float n=fbm(vec3(p*.55,8.)),m=smoothstep(.40,.62,vnoise2(p*.23+4.)); return smoothstep(w,0.,abs(n-.47))*m; }
Surf surf(vec3 P,vec3 N,out vec3 tilt){
  Surf s=Surf(gAlb,.7,0.); tilt=vec3(0.); float lod=sat(1.4-vZ*.07); vec2 q=abs(N.y)>.6?P.xz:(abs(N.x)>.6?P.zy:P.xy);
  if(gM==1){ float a=fbm(P*1.1),b=fbm(P*vec3(4.,7.,4.)+3.); s.alb*=mix(.78,1.14,a)*mix(.92,1.07,b); s.rough=.55+.25*b; s.bump=b*.004*lod; }
  else if(gM==10){     // parquet : lames décalées, veinage étiré, joints
    vec2 p=vec2(q.x/1.35,q.y/.125); p.x+=h12(vec2(floor(p.y),3.))*7.; vec2 id=floor(p),c=fract(p),g=max(fwidth(p),vec2(1e-5)); float r=h12(id),v=fbm(vec3(q.x*1.6+r*40.,q.y*34.,r*9.)),f=vnoise2(vec2(q.x*5.+r*70.,q.y*210.));
    float j=min(smoothstep(0.,max(.030,g.y*1.2),min(c.y,1.-c.y)),smoothstep(0.,max(.0028,g.x*1.2),min(c.x,1.-c.x))); j=mix(1.,j,sat(.05/g.y)); s.alb*=mix(.72,1.24,r)*mix(.62,1.28,v)*mix(.94,1.05,f); s.alb=mix(s.alb,s.alb*vec3(1.08,.95,.80),h12(id+5.)); s.alb*=mix(.32,1.,j); s.rough=mix(.8,.30+.22*v,j); s.bump=(j*.0016+v*.0006)*lod; tilt=vec3(h12(id+1.)-.5,0.,h12(id+2.)-.5)*.012;
  } else if(gM==11){   // carrelage en damier
    vec2 id,c; float m=tileMask(q/.33,.016,id,c),d=mod(id.x+id.y,2.),r=h12(id); s.alb=mix(s.alb,s.alb*vec3(.20,.27,.29),d)*mix(.92,1.06,r)*mix(.93,1.04,fbm(vec3(q*2.,1.))); s.alb=mix(vec3(.30,.28,.25),s.alb,m); s.rough=mix(.9,.14+.10*r,m); s.bump=m*.0016*lod; tilt=vec3(h12(id+1.)-.5,0.,h12(id+2.)-.5)*.010;
  } else if(gM==12||gM==13||gM==18){   // murs intérieurs : papier peint, peinture, faïence ; plinthe commune
    float n=fbm(P*3.),pl=smoothstep(.112,.106,gY); if(gM==12){ float b=smoothstep(-.12,.12,sin(q.x*21.)),y=q.y*2.4+.5*mod(floor(q.x*3.342),2.); vec2 k=vec2(fract(q.x*3.342)-.5,(fract(y)-.5)*1.25); float a=atan(k.y,k.x),fl=smoothstep(.02,-.02,length(k)-.15*(.62+.38*cos(a*4.)))+.6*smoothstep(.012,-.012,abs(length(k)-.235)-.010); s.alb*=mix(.86,1.05,b)*mix(.94,1.04,n); s.alb=mix(s.alb,s.alb*1.55+.03,sat(fl)*.55); s.rough=.86; }
    else if(gM==13){ s.alb*=mix(.93,1.04,n)*mix(.98,1.02,vnoise(P*70.)); s.rough=.66; s.bump=vnoise(P*70.)*.0006*lod; } else { float h=step(gY,1.42); vec2 id,c; float m=tileMask(q/.15,.028,id,c); vec3 e=mix(vec3(.55,.54,.50),s.alb*mix(.86,1.08,h12(id)),m); float li=smoothstep(.030,.022,abs(gY-1.42)); s.alb=mix(vec3(.66,.64,.58)*mix(.95,1.03,n),e,h); s.alb=mix(s.alb,gAlb*.35,li); s.rough=mix(.66,mix(.85,.12,m),h); s.bump=m*h*.0016*lod; tilt=vec3(h12(id+1.)-.5,h12(id+2.)-.5,h12(id+4.)-.5)*.018*h; }
    if(abs(N.y)<.5){ float ar=smoothstep(.004,.0,abs(gY-.100))*pl; s.alb=mix(s.alb,vec3(.60,.57,.50)*(1.-.35*ar),pl); s.rough=mix(s.rough,.42,pl); if(pl>.5){ tilt=vec3(0.); s.bump=0.; } }
    if(uApres>0.){ float sa=fbm(P*vec3(1.1,.5,1.1)+20.),cl=smoothstep(.60,.64,fbm(P*1.9+31.)+.10*smoothstep(1.2,2.6,gY)); s.alb*=mix(1.,mix(.46,.95,sa),uApres); s.alb=mix(s.alb,vec3(.42,.38,.32)*mix(.7,1.1,vnoise(P*22.)),cl*uApres); s.rough=mix(s.rough,.95,uApres*.7); s.bump+=cl*.004*lod*uApres; }   // papier décollé, plâtre à nu
  } else if(gM==14){   // moquette
    float n=fbm(P*2.2),f=vnoise2(q*260.),g=vnoise2(q*vec2(34.,30.)); s.alb*=mix(.84,1.12,n)*mix(.78,1.18,f*lod+.5*(1.-lod))*mix(.95,1.04,g); s.rough=1.; s.bump=(f*.0014+g*.0012)*lod;
  } else if(gM==15){   // pelouse, puis terre brûlée
    Mtl m=mtlTri(0,P,N,1.6,.9); float n=fbm(P*.5),b=smoothstep(-.25,.25,sin(P.x*3.9)); vec3 v=gAlb*(m.alb/vec3(.211,.264,.075))*mix(.80,1.10,n)*mix(.90,1.08,b); Mtl h=mtlTri(1,P,N,1.7,1.1); s.alb=mix(v,gris(h.alb,.62)*mix(.55,.95,n),uApres); s.rough=.95; tilt=mix(m.n,h.n,uApres)-N;
  } else if(gM==17){   // crépi extérieur ; après : plaques tombées, brique à nu, fissures fines
    Mtl m=mtlTri(12,P,N,3.4,.45); float g0=dot(m.alb,vec3(1.64))/3.02; s.alb*=mix(1.,g0,.55)*mix(.86,1.05,fbm(P*.7))*mix(.94,1.05,vnoise(P*48.)); s.alb*=mix(.70,1.,smoothstep(-.15,.5,P.y+.25*vnoise(P*2.))); s.rough=.9; tilt=m.n-N; s.bump=vnoise(P*70.)*.0008*lod;
    float co=vnoise(vec3(P.x*5.,P.y*.45,P.z*5.)); s.alb*=1.-.16*smoothstep(.55,.9,co);
    if(uApres>0.){ float n=fbm(P*vec3(.62,.75,.62)+13.),n2=fbm(P*3.1+3.),nu=smoothstep(.545,.570,n*.74+n2*.30+.10*smoothstep(1.4,.0,P.y))*uApres; vec2 bq=q/vec2(.235,.078); bq.x+=.5*mod(floor(bq.y),2.); vec2 id=floor(bq),f=fract(bq),d=min(f,1.-f)*vec2(.235,.078),px=fwidth(q); float jo=smoothstep(.0025,.0065+max(px.x,px.y)*.6,min(d.x,d.y)); jo=mix(jo,.86,sat(max(px.x,px.y)*45.-.4)); float r=h12(id);
      vec3 br=mix(vec3(.265,.110,.068),vec3(.36,.19,.125),r)*mix(.6,1.15,n2)*mix(1.,.45,step(.88,h12(id+5.))); br=mix(vec3(.36,.335,.30)*mix(.7,1.,n2),br,jo); s.alb=mix(s.alb,br,nu); s.bump=mix(s.bump,(jo*.006+r*.003)*lod,nu); float le=smoothstep(.0,.5,nu)*smoothstep(1.,.5,nu); s.alb=mix(s.alb,vec3(.52,.49,.44),le*.6); tilt*=1.-nu; s.bump-=nu*.012*lod; s.alb*=1.-.6*fissure(q*1.3,.006)*(1.-nu); }
  } else if(gM==20){   // bitume : granulat, réparations, fissures, ligne blanche (uv.x en travers de la chaussée)
    float g=vnoise2(q*150.),g2=vnoise2(q*64.+9.),n=fbm(vec3(q*.35,2.)); vec2 rp=floor(q/vec2(2.6,4.3)); float re=step(.80,h12(rp))*step(.12,fract(q.x/2.6))*step(.10,fract(q.y/4.3)); s.alb=gAlb*mix(.70,1.28,n)*mix(.80,1.25,g*lod+.5*(1.-lod))*mix(.86,1.2,smoothstep(.62,.8,g2)*lod)*mix(1.,.66,re);
    float tr=exp(-pow((abs(vUv.x-3.)-1.45)*2.1,2.)); s.alb*=1.+.18*tr; float fi=fissure(q,.010)+.6*fissure(q.yx*1.7+31.,.012); s.alb*=1.-.72*sat(fi); s.rough=mix(.86,.72,tr); s.bump=(g*.0014+g2*.0012-sat(fi)*.006)*lod;
    if(gAlb.g<=gAlb.r){ float us=.55+.45*step(.38,vnoise2(q*17.)*.6+vnoise2(q*61.)*.4); float li=smoothstep(.068,.058,abs(vUv.x-3.))*step(fract(vUv.y/4.6),.52)+smoothstep(.055,.045,abs(abs(vUv.x-3.)-2.72)); s.alb=mix(s.alb,vec3(.56,.55,.50),sat(li)*us*.82); }
  } else if(gM==21){   // trottoir : dalles coulées, taches
    vec2 id,c; float m=tileMask(q/vec2(1.2,1.2),.008,id,c); Mtl t=mtlTri(12,P,N,1.9,.5); float n=fbm(vec3(q*.9,4.)),ta=smoothstep(.62,.72,fbm(vec3(q*2.3,7.))); s.alb=gAlb*dot(t.alb,vec3(.546))*mix(.80,1.12,h12(id))*mix(.80,1.10,n)*mix(1.,.74,ta); s.alb*=mix(.42,1.,m); s.alb*=1.-.5*fissure(q+50.,.008); s.rough=.88; s.bump=m*.003*lod+vnoise2(q*90.)*.0008*lod; tilt=(t.n-N)*.7+vec3(h12(id+1.)-.5,0.,h12(id+2.)-.5)*.014;
  } else if(gM==22||gM==30){   // béton banché : planches de coffrage, trous de banche, coulures ; 22 : soubassement peint
    float n=fbm(P*1.3),n2=fbm(P*5.1+4.),ba=q.y/.62,id=floor(ba),fr=fract(ba),jo=smoothstep(.030,.0,min(fr,1.-fr)),pl=q.y*9.; bool mur=abs(N.y)<.6; float pp=vnoise2(vec2(floor(pl),q.x*.35))-.5; vec3 bt=mix(vec3(.30,.295,.275),vec3(.46,.45,.42),n)*mix(.86,1.10,n2)*(1.+.14*pp)*(1.-.30*jo)*mix(.93,1.05,h12(vec2(id,3.)));
    vec2 t=vec2(fract(q.x/1.24)-.5,fr-.5); float tb=smoothstep(.024,.018,length(t*vec2(1.24,.62))); bt*=1.-.62*tb; float bu=smoothstep(.70,.78,vnoise(P*21.))*smoothstep(.45,.6,n); bt*=1.-.42*bu; float co=smoothstep(.55,.92,vnoise(vec3(q.x*3.3,q.y*.28,1.)))*smoothstep(.2,2.2,q.y); bt=mix(bt,bt*vec3(.62,.52,.42),co*.62);
    s.alb=bt; s.rough=.86; s.bump=(n2*.0024-jo*.004-tb*.006-bu*.003)*lod;
    if(gM==22&&mur){ float us=smoothstep(.55,.63,-.085*step(gAlb.g,gAlb.b)+fbm(P*2.6+7.)+.10*vnoise(P*30.)+.10*smoothstep(.25,.0,gY)),ba2=step(gY,1.18),li=smoothstep(.026,.020,abs(gY-1.18)); vec3 pe=mix(vec3(.60,.585,.50),gAlb,ba2)*mix(.84,1.06,n)*mix(.95,1.04,n2); pe=mix(pe,vec3(.55,.36,.07),li); pe*=1.-.35*co; s.alb=mix(pe,bt*.92,us); s.rough=mix(mix(.62,.34,ba2),.88,us); s.bump*=mix(.45,1.,us); s.bump-=us*.0008*lod; }
  } else if(gM==23){   // sol de béton lissé et peint, usé au passage
    float n=fbm(vec3(q*.8,2.)),n2=fbm(vec3(q*4.2,5.)),us=smoothstep(.46,.60,n*.7+n2*.36),g=vnoise2(q*120.); vec2 id,c; float m=tileMask(q/2.4,.0045,id,c); vec3 be=mix(vec3(.27,.262,.245),vec3(.40,.39,.365),n2); s.alb=mix(gAlb*mix(.80,1.10,n),be,us)*mix(.95,1.05,g)*mix(.45,1.,m)*(1.-.55*fissure(q*1.4,.007)); s.rough=mix(.26+.16*n2,.74,us); s.bump=(m*.0018+n2*.0010-us*.0005)*lod;
    float fl=smoothstep(.66,.70,fbm(vec3(q*.55,13.))); s.rough=mix(s.rough,.07,fl); s.alb*=1.-.40*fl; s.bump*=1.-fl;
  } else if(gM==24){ Mtl m=mtlTri(13,P,N,2.4,1.1); s.alb=m.alb*gAlb/vec3(.42,.25,.16)*mix(.75,1.15,fbm(P*.6)); s.rough=.84; tilt=m.n-N; }
  else if(gM==25){ Mtl m=mtlTri(10,P,N,1.6,.9); s.alb=m.alb/vec3(.329,.266,.204)*gAlb*mix(.8,1.12,fbm(P*.9)); s.rough=.8; tilt=m.n-N; }
  else if(gM==26){ float o=sin(q.x*42.); Mtl m=mtlTri(14,P,N,3.1,.5); float ro=smoothstep(.10,.24,m.alb.r-m.alb.b); s.alb=mix(gAlb*mix(.8,1.1,fbm(P*.8)),vec3(.20,.10,.055),ro)*(.86+.14*o); s.rough=mix(.45,.85,ro); s.bump=o*.004*lod; tilt=(m.n-N)*.5; }
  else if(gM==27){   // gravats : moellons, briques, plâtre écrasé, cendre dans les creux
    Mtl a=mtlTri(11,P,N,1.15,1.5),b=mtlTri(4,P,N,.70,1.6),c=mtlTri(12,P,N,1.4,.8); a.alb=gris(a.alb,.35)*vec3(.95,.86,.78)*.85; b.alb=gris(b.alb,.35)*.80; c.alb=gris(c.alb,.4)*.62; float n=fbm(P*.9),n2=fbm(P*2.7+7.); Mtl m=mtlMix(b,a,smoothstep(.42,.60,n),.18); m=mtlMix(m,c,smoothstep(.52,.70,n2)*.85,.25);
    vec2 bq=P.xz/vec2(.23,.115)+floor(P.y*7.)*.37; vec2 id=floor(bq); float br=step(.80,h12(id+floor(P.y*5.)))*smoothstep(.45,.6,fbm(P*1.7+19.)); m.alb=mix(m.alb,vec3(.30,.125,.075)*mix(.6,1.25,h12(id+3.)),br*.75); s.alb=m.alb*mix(.55,1.1,m.h); s.rough=.95; tilt=(m.n-N); s.bump=m.h*.02*lod; }
  else if(gM==28){ vec2 bq=q/vec2(.235,.078); bq.x+=.5*mod(floor(bq.y),2.); vec2 id=floor(bq),f=fract(bq),d=min(f,1.-f)*vec2(.235,.078),px=fwidth(q); float mp=max(px.x,px.y),jo=smoothstep(.0025,.0065+mp*.6,min(d.x,d.y)),r=h12(id),n=fbm(P*.8),n2=fbm(P*4.1); jo=mix(jo,.86,sat(mp*45.-.4)); s.alb=mix(vec3(.38,.355,.32)*mix(.7,1.,n2),gAlb*mix(.68,1.25,r)*mix(.7,1.15,n2)*mix(1.,.5,step(.9,h12(id+5.))),jo)*mix(.8,1.1,n); s.rough=.92; s.bump=(jo*.006+r*.003)*lod; }
  else if(gM==31){ s.alb=vec3(.02,.024,.025)*mix(.6,1.3,h12(floor(q*.9))); s.rough=.05; tilt=(vec3(vnoise(P*1.9),vnoise(P*1.9+5.),vnoise(P*1.9+9.))-.5)*.05; }
  else if(gM==32){   // mer : houle qui avance vers la plage (z = 0), écume sur les crêtes et au bord
    float t=uTime,k=1./(1.+vZ*.030),e=.05; vec3 h=vec3(houle(P.xz,t),houle(P.xz+vec2(e,0.),t),houle(P.xz+vec2(0.,e),t));
    tilt=vec3((h.x-h.y)/e,0.,(h.x-h.z)/e)*mix(.10,.62,k); float s0=-P.z,br=fbm(vec3(P.x*.22,P.z*.22,3.)),ph=s0*.22+t*.16+br*1.5,cr=smoothstep(.80,.985,fract(ph))*smoothstep(1.,.985,fract(ph))*smoothstep(17.,3.,s0)*smoothstep(.34,.58,vnoise2(P.xz*vec2(1.5,3.2)+t*.3)+.25*h.x),bo=smoothstep(1.5+.5*sin(t*.5+br*5.),.1,s0)*smoothstep(.36,.62,vnoise2(P.xz*5.+t*.4)); float ec=sat(cr*1.4+bo);
    s.alb=mix(mix(vec3(.16,.30,.26),vec3(.045,.145,.150),sat(s0/9.)),vec3(.008,.040,.058),sat((s0-6.)/34.)); s.alb=mix(s.alb,vec3(.78,.80,.78),ec); s.rough=mix(.085,.85,ec); }
  else if(gM==33){   // sable : grain, rides du vent, laisse de mer, bord mouillé qui respire
    float n=fbm(P*.7),g=vnoise2(P.xz*170.),n2=fbm(vec3(P.xz*2.6,2.)); float ri=sin(P.z*21.+n*16.+P.x*3.); float sw=.135+.055*sin(uTime*.5+P.x*.13+n*4.),mo=smoothstep(sw+.16,sw,P.y+.05*n2),nap=smoothstep(sw+.02,sw-.03,P.y+.03*n2),li=smoothstep(.030,.0,abs(P.y+.03*n2-sw));
    s.alb=gAlb*mix(.80,1.12,n)*mix(.86,1.12,g*lod+.5*(1.-lod))*(1.+.045*ri*(1.-mo)); float al=smoothstep(.045,.0,abs(P.y-.34-.07*(n2-.5)-.03*sin(P.x*.9)))*smoothstep(.50,.66,vnoise2(P.xz*vec2(7.,19.))); s.alb=mix(s.alb,vec3(.10,.085,.05),al*.75); s.alb=mix(s.alb,s.alb*vec3(.46,.43,.40),mo); s.alb=mix(s.alb,vec3(.74),li*smoothstep(.35,.6,vnoise2(P.xz*6.+uTime*.2))*.8); s.rough=mix(.95,.10,nap*.95); s.bump=((ri*.0022+g*.0011)*(1.-mo)+n2*.006*(1.-nap))*lod; }
  else if(gM==29){ vec2 id,c; float m=tileMask(q/.6,.011,id,c),h=vnoise2(q*75.),tr=smoothstep(.72,.80,vnoise2(q*48.)); s.alb*=mix(.93,1.04,h12(id))*mix(1.,.72,tr*lod); s.alb=mix(vec3(.50,.50,.48),s.alb,m); s.alb*=mix(1.,mix(.35,1.,smoothstep(.36,.56,fbm(vec3(q*1.1,3.)))),uApres); s.rough=.9; s.bump=(m*.003+h*.0006)*lod; }
  return s;
}
`;
export const ENV_VS = /* glsl */`
in vec2 lmUV,aLieu; in float aMat; in vec3 aAlbedo; out vec3 vP,vN,vAlb; out vec2 vLm,vUv; flat out int vMat,vBat; flat out vec2 vLieu; out float vZ;
#ifdef USE_INSTANCING
in float aBat;
#endif
${LEGER ? 'uniform highp sampler2D uBats; uniform float uVille; flat out vec4 vPeau; flat out float vClair;' : ''}
void main(){ mat4 M=modelMatrix; vBat=-1;
#ifdef USE_INSTANCING
  M=M*instanceMatrix; vBat=int(aBat+.5)-1;
#endif
  vec4 w=M*vec4(position,1.); vP=w.xyz; vN=mat3(M)*normal; vAlb=aAlbedo; vLm=lmUV; vUv=uv; vLieu=aLieu; int m=int(aMat+.5); vMat=m;
  vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v; if(vMat==99) gl_Position=vec4(2.,2.,2.,1.);
  ${LEGER ? 'vPeau=vec4(0.,0.,0.,-1.); vClair=1.; if(uVille>.5&&vBat>=0){ vPeau=texelFetch(uBats,ivec2(7,vBat),0); vClair=texelFetch(uBats,ivec2(6,vBat),0).y; }' : ''} }`;   // 99 : masses vues du seul baker
const ENV_COMPLET = /* glsl */`${LISSE}
${COMMON}${MATIERE}${LIGHTING}${BRDF}${GOUT}
uniform highp sampler2DArray uLightmap; uniform vec3 uKeyMix,uLampe,uUrgence;
in vec3 vP,vN,vAlb; in vec2 vLm,vUv; flat in int vMat,vBat; flat in vec2 vLieu; in float vZ;
int gM; vec3 gAlb; float gY;   // gM : matière de l'exemplaire ; gY : hauteur au-dessus du plancher
${MATIERES}void main(){
  vec3 V=normalize(cameraPosition-vP),Ng=normalize(vN),tilt; float phi=ign(gl_FragCoord.xy)*6.2831853; bool ville=uVille>.5; gM=vMat; gAlb=vAlb; gY=vP.y-vLieu.x; vec4 peau=vec4(0.,0.,0.,-1.);
  if(ville){ gBat=vBat>=0&&vLieu.y>=0.?vBat:-2; if(vBat>=0){ peau=bat(7,vBat); if(peau.w>=0.){ if(vLieu.y==-2.&&(vMat==17||vMat==28||vMat==30)){ gM=peau.w<.5?17:peau.w<1.5?28:30; gAlb=peau.rgb; }
    else if(vLieu.y>=0.&&(vMat==12||vMat==13||vMat==14||vMat==18)){ float a=h12(vec2(float(vBat)*.731+3.,vLieu.y)),b=h12(vec2(vLieu.y+7.,float(vBat)*.377)); gAlb*=(a<.2?vec3(1.14,.98,.78):a<.4?vec3(.78,.98,1.14):a<.6?vec3(.88,1.10,.84):a<.8?vec3(1.12,.86,.84):vec3(1.))*mix(.76,1.14,b); } } } }
  if(vMat==19){ vec3 e=vAlb.r>=1000.?(vAlb-1000.)*uUrgence:(vAlb-10.)*uLampe; 
    SH3 s0=probeAt(vP+Ng*.3); emitG(e*1.1,vec3(.55)*shIrr(s0,Ng)/PI,Ng,vZ); return; }
  Surf s=surf(vP,Ng,tilt); bool ext=gM==17||gM==20||gM==21||gM==24||gM==15||gM==27||gM==28||gM==30;
  if(uApres>0.){ // cendre sur ce qui regarde le ciel, suie sur les façades tournées vers l'explosion
    float n=fbm(vP*vec3(.55,.9,.55)+40.),n2=fbm(vP*3.7+11.),up=smoothstep(.55,.92,Ng.y),d=ext?smoothstep(.30,.56,n*.62+n2*.42):smoothstep(.44,.70,n*.55+n2*.45)*.62; float ce=up*d*uApres; vec3 cc=vec3(.215,.203,.188)*mix(.74,1.16,n2)*mix(.92,1.06,vnoise(vP*60.)); s.alb=mix(s.alb,cc,ce*.92); s.rough=mix(s.rough,1.,ce); s.bump=mix(s.bump,n2*.006,ce); tilt*=1.-.7*ce;
    float gr=smoothstep(.79,.84,vnoise(vP*26.))*up*uApres; s.alb*=1.-.6*gr*(ext?.6:1.); if(ext&&up<.5){ float su=smoothstep(.30,.75,fbm(vP*vec3(.9,.35,.9)+5.)+.32*dot(Ng,vec3(.62,0.,-.62))); s.alb*=mix(1.,.30,su*uApres); s.alb=gris(s.alb,.35*uApres); }
    if(ext&&vUv.x<-500.){ float x=abs(vUv.x+1000.)*2.,y=max(vUv.y,0.),m3=fbm(vP*vec3(2.6,.9,2.6)+21.),fl=smoothstep(1.,.55,x+.55*(m3-.45)+.12*y)*smoothstep(1.05,-.05,y+.7*(m3-.5))*smoothstep(1.,.86,x); s.alb*=mix(1.,.085,sat(fl*1.35)*uApres); s.rough=mix(s.rough,1.,fl); } }
  // Relief par dérivées écran (sans tangentes)
  vec3 dx=dFdx(vP),dy=dFdy(vP); float hx=dFdx(s.bump),hy=dFdy(s.bump); vec3 r1=cross(dy,Ng),r2=cross(Ng,dx); float det=dot(dx,r1); vec3 grad=sign(det)*(hx*r1+hy*r2); vec3 N=normalize(abs(det)*Ng-clamp(grad,-abs(det)*.7,abs(det)*.7)); if(!(abs(det)>1e-12)) N=Ng; N=normalize(N+tilt);
  float nv=sat(dot(N,V)); vec3 f0=vec3(.04); float nl=dot(N,uSunDir),vis=(dot(Ng,uSunDir)>0.&&nl>0.)?sunVisibility(vP,Ng,phi,false)*ronds(vP):0.;
  vec3 direct=vis*uSunE*(s.alb/PI*max(nl,0.)+specGGX(N,V,uSunDir,f0,s.rough)); direct+=lampes(vP,N,V,s.alb,f0,s.rough);
  // Indirect : lumière cuite, redressée par l'orientation du relief grâce aux sondes
  SH3 sh=probeAt(vP+Ng*.35); vec3 E0; if(vLm.x<0.) E0=shIrr(sh,Ng); else { E0=mix(texture(uLightmap,vec3(vLm,uKeyMix.x)).rgb,texture(uLightmap,vec3(vLm,uKeyMix.y)).rgb,uKeyMix.z); if(ville) E0*=vLieu.y>=0.?bat(6,vBat).y:clamp(jour(vP+vec3(Ng.x,0.,Ng.z)*2.5)/.62,.30,1.12); } vec3 sol=.09*vec3(sh.r.x,sh.g.x,sh.b.x)+1e-3,k=clamp((shIrr(sh,N)+sol)/(shIrr(sh,Ng)+sol),.55,1.6);   // sol : sous une lampe, la sonde ne voit rien venir d'en bas ; sans ce plancher, le plafond noircit autour d'elle
  vec3 indirect=E0*k*s.alb/PI;
  vec3 R=reflect(-V,N),Lr=shRad(sh,R); Lr=mix(Lr,E0/PI,s.rough*.6); if(vMat==31) Lr=skyBase(R)*(ville?.45*jour(vP):.75); if(vMat==32||vMat==33&&s.rough<.5){ R.y=abs(R.y); Lr=skyBase(normalize(R)); } direct+=Lr*envSpec(f0,s.rough,nv)*.8; emitG(direct,indirect,N,vZ);
}`;

export const ENV_FS = LEGER ? ENV_LEGER : ENV_COMPLET;
export const SKY_VS = /* glsl */`out vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`;
export const SKY_FS = /* glsl */`
${COMMON}${GOUT} in vec3 vD;
float hg(float c,float g){ float g2=g*g; return (1.-g2)/(4.*PI*pow(1.+g2-2.*g*c,1.5)); }
float fbm3o(vec3 p){ return .56*vnoise(p)+.29*vnoise(p*2.07+3.1)+.15*vnoise(p*4.31+7.7); }
float nuee(vec3 p,float h){ float c=vnoise2(p.xz*.55+4.),n=fbm3o(p*vec3(1.15,1.5,1.15)); float prof=smoothstep(0.,.10,h)*smoothstep(1.,.35,h); return smoothstep(.0,.13,n*.80+.46*c-.585-.16*h)*prof; }
#ifdef LEGER
vec3 ciel(vec3 d){ float m=dot(d,uSunDir); vec3 c=skyBase(d)+uSunE*(.05*hg(m,.76)+18.*smoothstep(.99985,.99995,m)); if(d.y<=.004) return c; vec2 q=d.xz/(d.y+.12); float n=fbm(vec3(q*.9+uTime*.004,2.)),n2=fbm(vec3(q*2.7+n+uTime*.006,5.)),k=smoothstep(.44,.66,n*.72+n2*.30); return mix(c,uSunE*(.16+.22*smoothstep(.62,.40,n2))+uHorizon*.3,k*.85*smoothstep(.004,.12,d.y)); }
#else
/** Ciel d'avant : cumulus épais, cirrus. */
vec3 ciel(vec3 d){
  float m=dot(d,uSunDir); vec3 c=skyBase(d); c+=uSunE*(.050*hg(m,.76)+.010*hg(m,.35))*mix(1.,1.7,exp(-max(d.y,0.)*6.)); c=mix(c,vec3(dot(c,vec3(.25,.6,.15))),.22*exp(-max(d.y,0.)*9.)); c+=uSunE*(18.*smoothstep(.99985,.99995,m)+.10*pow(sat(m),700.)); if(d.y<=.004) return c;
  vec2 q=d.xz/(d.y+.10); { float ci=fbm3o(vec3(q.x*.9+uTime*.0015,q.y*.34+q.x*.35,2.)+.8*vnoise(vec3(q*.5,8.))); c=mix(c,(uSunE*(.085+.25*hg(m,.6))+uHorizon*.35),smoothstep(.50,.86,ci)*.42*smoothstep(.03,.25,d.y)); }
  const int N=12; float T=1.,j=ign(gl_FragCoord.xy); vec3 L=vec3(0.),amb=uZenith*.42+uHorizon*.36,dl=normalize(vec3(uSunDir.x,max(uSunDir.y,.22),uSunDir.z)); float ph=.62*hg(m,.70)+.30*hg(m,-.10)+.045;
  for(int i=0;i<N;i++){ float h=(float(i)+j)/float(N),z=1.+.42*h; vec3 p=vec3(d.xz/(d.y+.055)*z,z*1.6); p.xz+=vec2(uTime*.006,uTime*.002)+5.; p.xz*=.60; float k=nuee(p,h); if(k<.004) continue;
    float s=nuee(p+dl*vec3(.12,.18,.12),min(h+.22,1.))+nuee(p+dl*vec3(.30,.45,.30),min(h+.5,1.)); float a=1.-exp(-k*(12./float(N))*1.05),bord=exp(-s*1.55); L+=T*a*(uSunE*(bord*ph*1.05*(.55+.45*(1.-exp(-k*4.)))+.020*exp(-s*.45))+amb*mix(.42,1.,h)); T*=1.-a; if(T<.03) break; }
  float loin=exp(-.070/max(d.y,.004)); return mix(c,c*T+L,loin*smoothstep(.004,.05,d.y)); }
#endif
/** Ciel d'après : couvercle de cendres qui défile, soleil pâle derrière. */
vec3 cendres(vec3 d){ vec3 c=skyBase(d); float m=dot(d,uSunDir),y=max(d.y,0.); c+=uSunE*(.42*hg(m,.82)+.06*hg(m,.35)); vec2 q=d.xz/(y+.17); float t=uTime*.010,n=fbm(vec3(q*.75+vec2(t,t*.4),1.)),n2=fbm(vec3(q*1.9+n*2.1+vec2(t*2.2,0.),3.)),n3=fbm(vec3(q*4.3+n2*1.4+vec2(t*3.,t),6.)); float k=smoothstep(.26,.78,n*.55+n2*.34+n3*.20);
  c*=mix(1.42,.44,k); c+=uSunE*3.2*smoothstep(.9991,.9998,m)*(1.-.85*k); return mix(c,uHorizon,exp(-y*7.)*.75); }
void main(){ vec3 d=normalize(vD); vec3 c=vec3(0.); if(uCote>.5) c=mix(uApres<1.?ciel(d):vec3(0.),uApres>0.?cendres(d):vec3(0.),uApres); emitG(c,vec3(0.),vec3(0,1,0),900.); }`;

// Passe de profondeur des cartes d'ombre : squelettes, exemplaires multiples, murs percés, plafond d'abri ignoré.
export const DEPTH_VS = /* glsl */`
#ifdef USE_SKINNING
#include <skinning_pars_vertex>
#endif
in float aMat; out float vD; out vec3 vW;
void main(){ vec4 p=vec4(position,1.); int m=int(aMat+.5);
#ifdef USE_SKINNING
  p=(skinWeight.x*getBoneMatrix(skinIndex.x)+skinWeight.y*getBoneMatrix(skinIndex.y)+skinWeight.z*getBoneMatrix(skinIndex.z)+skinWeight.w*getBoneMatrix(skinIndex.w))*p;
#endif
#ifdef USE_INSTANCING
  p=instanceMatrix*p;
#endif
  vec4 w=modelMatrix*p; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; vD=gl_Position.z*.5+.5; if(m==99||m==19) gl_Position=vec4(2.,2.,2.,1.); }`;
export const DEPTH_FS = /* glsl */`${COMMON} uniform float uPlafond; in float vD; in vec3 vW; layout(location=0) out vec4 o; void main(){ if(vW.y>uPlafond) discard; o=vec4(vD,0.,0.,1.); }`;
