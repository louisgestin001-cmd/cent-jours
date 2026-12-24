// Cuit une matière dans un carreau qui se répète sans couture : elle est évaluée quatre fois, puis fondue sur les bords. Le relief et les
// lames mal posées deviennent des nuances ; le canal alpha dit quelle part suit la couleur de l'exemplaire (le mur) et laquelle non (la brique dessous).
import { COMMON, LISSE } from './common.ts';
import { MATIERE } from './matiere.ts';
import { MATIERES } from './surfaces.ts';
// Rangées de parquet refermées sur la hauteur du carreau, sinon les joints se dédoublent au raccord
const FERME = MATIERES.replace('p.x+=h12(vec2(floor(p.y),3.))*7.; vec2 id=floor(p)', 'p.x+=h12(vec2(mod(floor(p.y),32.),3.))*7.; vec2 id=vec2(floor(p.x),mod(floor(p.y),32.))');
if (FERME === MATIERES) throw new Error('cuisson : le parquet a changé, le raccord est à revoir');
const MTL = MATIERE.replace('#ifndef LEGER', '#ifdef JAMAIS');
export const CUIRE_FS = /* glsl */`${LISSE}${COMMON}${MTL}
in vec2 vUv0; layout(location=0) out vec4 o; uniform int uM,uSol; uniform vec3 uCar;   // uCar : largeur, hauteur (m), hauteur au-dessus du plancher
#define vZ 0.
#define vUv vec2(-99.)
int gM; vec3 gAlb; float gY;
${FERME}
vec3 un(vec2 u,vec3 A){ vec2 q=u*uCar.xy; vec3 N=uSol>0?vec3(0.,1.,0.):vec3(0.,0.,1.),P=uSol>0?vec3(q.x,0.,q.y):vec3(q.x,q.y+uCar.y*4.,0.),tilt; gM=uM; gAlb=A; gY=uCar.z; Surf s=surf(P,N,tilt); if(uM==17) s.alb*=1.-.6*fissure(q*1.3,.006);
  vec2 g=clamp(vec2(dFdx(s.bump),dFdy(s.bump))/vec2(dFdx(q.x),dFdy(q.y)),-.7,.7); vec3 n=normalize(N-(uSol>0?vec3(g.x,0.,g.y):vec3(g,0.))+tilt); return s.alb*clamp(1.+1.5*dot(n-N,vec3(.30,.75,.22)),.55,1.6); }
vec3 quatre(vec2 u,vec3 A){ vec2 k=smoothstep(0.,1.,u/.14); vec3 a=un(u,A),b=un(u+vec2(1.,0.),A),c=un(u+vec2(0.,1.),A),d=un(u+1.,A); return mix(mix(d,c,k.x),mix(b,a,k.x),k.y); }
void main(){ vec3 a=quatre(vUv0,vec3(.5)),b=quatre(vUv0,vec3(.7)); float l=dot(a,vec3(1.)); o=vec4(sqrt(clamp(a,0.,1.)),clamp((dot(b,vec3(1.))-l)/max(.4*l,1e-4),0.,1.)); }`;
export const CUIRE_VS = /* glsl */`out vec2 vUv0; void main(){ vUv0=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
