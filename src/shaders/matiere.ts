// Échantillonnage des matières : projection triplanaire, cassure de répétition, normales de relief, mélange par la hauteur.
export const MATIERE = /* glsl */`
uniform highp sampler2DArray uMatA, uMatB;      // albédo ; normale xy + hauteur
struct Mtl { vec3 alb; vec3 n; float h; };      // n : normale monde perturbée ; h : hauteur 0..1
const float MTL_ROUGH[16]=float[16](.92,.95,.93,.42,.62,.86,.78,.97,.93,.95,.82,.88,.9,.74,.48,.72);
#ifndef LEGER
void mtl2(int k,vec2 uv,out vec3 a,out vec3 b){                       // deux lectures décalées : plus de damier visible
  float v=vnoise2(uv*.37+float(k)*3.1); vec2 o=vec2(.37,.61); vec2 dx=dFdx(uv),dy=dFdy(uv); mat2 r=mat2(.8,.6,-.6,.8); vec2 u2=uv*.83+o; vec2 dx2=dx*.83,dy2=dy*.83;
  vec3 a1=textureGrad(uMatA,vec3(uv,float(k)),dx,dy).rgb,b1=textureGrad(uMatB,vec3(uv,float(k)),dx,dy).rgb,a2=textureGrad(uMatA,vec3(u2,float(k)),dx2,dy2).rgb,b2=textureGrad(uMatB,vec3(u2,float(k)),dx2,dy2).rgb;
  float w=smoothstep(.40,.60,v+(b2.z-b1.z)*.35); a=mix(a1,a2,w); b=mix(b1,b2,w); }
/** scale : mètres couverts par la texture. bump : force du relief. */
Mtl mtlTri(int k,vec3 P,vec3 N,float scale,float bump){
  vec3 w=pow(abs(N),vec3(5.)); w/=w.x+w.y+w.z; vec3 Q=P/scale,a=vec3(0.),n=vec3(0.),x,y; float h=0.;
  if(w.y>.02){ mtl2(k,Q.xz,x,y); vec2 t=(y.xy*2.-1.)*bump; a+=x*w.y; h+=y.z*w.y; n+=vec3(t.x,0.,t.y)*w.y; }
  if(w.x>.02){ mtl2(k,vec2(Q.z,-Q.y),x,y); vec2 t=(y.xy*2.-1.)*bump; a+=x*w.x; h+=y.z*w.x; n+=vec3(0.,-t.y,t.x)*w.x; }
  if(w.z>.02){ mtl2(k,vec2(Q.x,-Q.y),x,y); vec2 t=(y.xy*2.-1.)*bump; a+=x*w.z; h+=y.z*w.z; n+=vec3(t.x,-t.y,0.)*w.z; }
  return Mtl(a,normalize(N+n),h); }
#else
/** Une seule face, deux lectures. */
Mtl mtlTri(int k,vec3 P,vec3 N,float scale,float bump){ vec3 m=abs(N),Q=P/scale; int f=m.y>=m.x&&m.y>=m.z?1:m.x>m.z?0:2; vec3 u=vec3(f==1?Q.xz:f==0?vec2(Q.z,-Q.y):vec2(Q.x,-Q.y),float(k)),a=texture(uMatA,u).rgb,b=texture(uMatB,u).xyz; vec2 t=(b.xy*2.-1.)*bump; return Mtl(a,normalize(N+(f==1?vec3(t.x,0.,t.y):f==0?vec3(0.,-t.y,t.x):vec3(t.x,-t.y,0.))),b.z); }
#endif
/** Mélange par la hauteur : le sable comble les creux de la roche, l'herbe perce l'humus. */
Mtl mtlMix(Mtl a,Mtl b,float t,float sharp){ float ha=a.h+(1.-t)*1.,hb=b.h+t*1.,m=max(ha,hb)-sharp; float wa=max(ha-m,0.),wb=max(hb-m,0.); float k=wb/(wa+wb+1e-5); return Mtl(mix(a.alb,b.alb,k),normalize(mix(a.n,b.n,k)),mix(a.h,b.h,k)); }
`;
