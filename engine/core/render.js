// Astrid renderer. three.js draws a G-buffer; everything after that is ours:
//   G-buffer -> moon shadow map -> deferred PBR (GGX, 24 lights, contact shadows, reflections, volumetrics)
//   -> screen-space GI + AO (feeds the next frame, so light keeps bouncing) -> bloom
//   -> detail pyramid (calm areas merge into 2x and 4x glyphs, busy ones stay small)
//   -> cell pass (picks the glyph whose SHAPE matches the 4x8 samples in each cell) -> glyph composite + UI grid.
import * as THREE from '../vendor/three.module.js';
export { THREE };

export const MAT = { plain: 0, grass: 1, water: 2, wood: 3, stone: 4, leaf: 5, dirt: 6, metal: 7, glow: 8, cloth: 9, snow: 10, plaster: 11, tile: 12, skin: 13, lava: 14, holo: 15 };
export const NL = 24, NR = 12, NB = 26;
const SX = 2, SY = 4, NS = SX * SY; // scene samples per glyph cell: one per region the glyphs are matched on

// 0..94 = printable ASCII (shape-matched); the rest are for the UI grid only
const EXTRA = '█▓▒░│─┌┐└┘├┤·•▲▼◆○●→←↑↓═║╔╗╚╝';
export const GLYPHS = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('') + EXTRA;
/** Line icons on a 24x24 grid, drawn into the glyph atlas as 4x2 characters each. Add your own before the App is created (room for 16). */
export const ICONS = {
  globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18', antenna: 'M12 12v9M8 21h8M8.5 8a5 5 0 0 0 0 7M15.5 8a5 5 0 0 1 0 7M5.5 4.5a10 10 0 0 0 0 14M18.5 4.5a10 10 0 0 1 0 14', crowd: 'M12 11a3.2 3.2 0 1 0 0-6.4a3.2 3.2 0 0 0 0 6.4M6 20c0-8 12-8 12 0M5 11.5a2 2 0 1 1 0-4M19 11.5a2 2 0 1 0 0-4M1.6 19c0-3 1-4.500 3-5M22.400 19c0-3-1-4.500-3-5',
  satellite: 'M9 9l6 6M3 8l5-5 4 4-5 5zM12 17l5-5 4 4-5 5zM3.500 15.500a5 5 0 0 0 5 5M10.500 14.500l-3 2', agent: 'M2.500 10.500h19M6.500 10l1.500-6c3 1.200 5 1.200 8 0l1.500 6M7 14a2.600 2.600 0 1 0 0 5.200a2.600 2.600 0 1 0 0-5.200M17 14a2.600 2.600 0 1 0 0 5.200a2.600 2.600 0 1 0 0-5.200M9.600 16h4.800', pulse: 'M1.500 12h4.500l2-5 3 12 3.500-15 2 8h6', alert: 'M12 3L2 20.500h20zM12 9.500v5M12 17v1', eye: 'M2 12c5-8 15-8 20 0c-5 8-15 8-20 0M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6', phone: 'M4.500 3h4.500l2 5-3 2.500c1 2.500 3 4.500 5.500 5.500l2.500-3 5 2v4.500c-9 3-19.500-7.500-16.500-16.500z',
};
export const iconIndex = (name) => 128 + Math.max(0, Object.keys(ICONS).indexOf(name)) * 8;
export const glyphIndex = (ch) => { const i = GLYPHS.indexOf(ch); return i < 0 ? 31 : i; };

export const NOISE = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){return vn(p)*.55+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.15;}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}`;

// Uniform objects shared by every surface material, so one write reaches them all.
export const U = {
  uTime: { value: 0 }, uWind: { value: 1 }, uFocus: { value: new THREE.Vector3() }, uCut: { value: 0 }, uPt: { value: 2 }, uMoss: { value: 1 },
  uRev: { value: Array.from({ length: NR }, () => new THREE.Vector4()) }, uCam: { value: new THREE.Vector3() }, uWet: { value: 0 }, uSh: { value: 0 },
};

const VERT = `
attribute vec3 aCol; attribute float aMat;
#ifdef INST
attribute mat4 iMat; attribute vec3 iCol;
#endif
#ifdef SKIN
attribute vec3 aJ; attribute vec2 aU; uniform mat4 uB[${NB}]; varying vec2 vU;
#endif
uniform float uTime,uWind,uPt; uniform vec4 uRev[${NR}]; uniform vec3 uFocus;
varying vec3 vW,vN,vC,vO; varying float vR; flat varying int vM;
${NOISE}
float reveal(vec3 w){float r=-1e3;for(int i=0;i<${NR};i++)if(uRev[i].w>0.)r=max(r,uRev[i].w-length(w.xz-uRev[i].xy));return r+(vn(vec3(w.xz*.3,0.))-.5)*5.;}
void main(){
  #ifdef SKIN
  mat4 M=uB[int(aJ.x)]*(1.-aJ.z)+uB[int(aJ.y)]*aJ.z; vU=aU;
  #else
  mat4 M=modelMatrix;
  #endif
  vC=aCol;
  #ifdef INST
  M=M*iMat; vC*=iCol;
  #endif
  vec4 w=M*vec4(position,1.); vec3 o=M[3].xyz; vM=int(aMat+.5); vO=position; vN=normalize(mat3(M)*normal);
  #ifndef HERO
  if(vM==1||vM==5){
    float k=(vM==1?position.y*.55:min(position.y*.05,.35))*uWind, g=vn(vec3(o.xz*.12-uTime*.6,uTime*.1));
    w.x+=(sin(uTime*2.1+o.x*.7+o.z*.5+position.y*.6)*.35+g*1.1)*k; w.z+=cos(uTime*1.6+o.z*.8+position.x)*k*.3;
    if(vM==1){vec2 d=w.xz-uFocus.xz;float l=length(d);if(l<1.1)w.xz+=d/max(l,.05)*(1.1-l)*.6*clamp(position.y*2.,0.,1.);}
  }
  #endif
  vR=reveal(w.xyz);
  #ifdef PTS
  float a=clamp(vR/9.+.75,0.,1.),s=1.-a; vec3 d=h33(floor(w.xyz*31.))*2.-1.;
  w.xyz+=d*s*s*9.+vec3(0.,s*s*7.,0.)+vec3(sin(uTime*.7+d.x*9.),sin(uTime+d.y*9.),cos(uTime*.6+d.z*9.))*(s*.9);
  w.xyz+=vN*.03;
  #endif
  vW=w.xyz; vec4 v=viewMatrix*w; gl_Position=projectionMatrix*v;
  #ifdef PTS
  gl_PointSize=clamp(uPt*(.55+h13(position*77.)*.9)*14./max(-v.z,1.),1.,7.);
  if(vR<-9.||(s<.001&&h13(position*51.)>.45))gl_Position=vec4(2.,2.,2.,1.);
  #endif
}`;

const FRAG = `
precision highp float; precision highp int;
layout(location=0) out vec4 gA; layout(location=1) out vec4 gN;
uniform float uTime,uCut,uMoss,uGlow,uFade,uWet,uSh; uniform vec3 uFocus,uCam,uTintC; uniform vec4 uFlashC;
varying vec3 vW,vN,vC,vO; varying float vR; flat varying int vM;
#ifdef SKIN
varying vec2 vU; uniform vec4 uInk;
#endif
${NOISE}
void main(){
  #if !defined(PTS) && !defined(HERO)
  float r=clamp(vR/3.+.5,0.,1.); if(r<1.&&h13(floor(vW*6.))>=r)discard;
  #endif
  if(uSh>0.){if(vM==5&&vn(vO*5.3)<.24)discard;gA=vec4(0.);gN=vec4(0.);return;}
  #ifndef HERO
  if(uCut>0.){vec3 a=uFocus+vec3(0.,1.,0.)-uCam;float t=dot(vW-uCam,a)/dot(a,a);
    if(t>0.&&t<.9){float d=length(vW-(uCam+a*t));if(d<1.5&&h12(gl_FragCoord.xy)>smoothstep(.5,1.5,d)*.9)discard;}}
  #endif
  if(uFade<1.&&h13(floor(vO*14.))>=uFade)discard;
  vec3 c=vC*uTintC,n=normalize(vN); float em=0.,h=0.,k=0.,ro=.85;
  #ifndef PTS
  if(!gl_FrontFacing)n=-n;
  #endif
  #ifdef HERO
  vec3 p=vO*6.;
  #else
  vec3 p=vW;
  #endif
  if(vM==1){
  #ifdef INST
   c*=.35+1.7*clamp(vO.y*1.3,0.,1.2);
  #else
   float f=fbm(p*vec3(.9,.9,.9));c*=.4+f*1.25;c=mix(c,c*vec3(1.5,1.1,.5),smoothstep(.5,.8,vn(p*.23)));c*=1.+1.4*step(.86,vn(p*3.7));h=vn(p*5.);k=.16;
  #endif
  }
  else if(vM==2){float t=uTime;vec2 q=p.xz;vec2 g=vec2(0.);
    for(int i=0;i<4;i++){float a=float(i)*1.9+.4,fq=.9+float(i)*.9;vec2 d=vec2(cos(a),sin(a));g+=d*cos(dot(q,d)*fq+t*(.8+float(i)*.35))*(.055/(1.+float(i)*.35));}
    vec2 e=q-uFocus.xz;float l=length(e);g+=e/max(l,.1)*sin(l*5.-t*9.)*exp(-l*.55)*.16;
    n=normalize(vec3(g.x,1.,g.y));ro=.06;}
  else if(vM==3){float g=sin((p.x+p.z)*16.+vn(p*vec3(3.,.6,3.))*9.);c*=.72+.3*g*g*vn(p*3.)+.25*vn(p*vec3(9.,1.2,9.));h=g*.5;k=.05;ro=.62+.2*g;}
  else if(vM==4){float f=fbm(p*1.7),cr=abs(vn(p*2.3)-.5);c*=.55+f*.8;c*=smoothstep(.0,.07,cr)*.5+.5;c=mix(c,vec3(.10,.17,.07)*1.6,smoothstep(.55,.75,vn(p*.9+9.))*max(n.y,0.)*.7*uMoss);h=f*2.+smoothstep(0.,.07,cr);k=.1;ro=.78-.35*f;}
  else if(vM==5){if(vn(vO*5.3)<.24)discard;float f=vn(p*1.6);c*=.6+f*.8;n=normalize(n+(h33(floor(vO*7.))-.5)*.5);ro=.55;}
  else if(vM==6){float f=fbm(p*2.6);c*=.55+f*.95;h=vn(p*6.)+f;k=.1;float st=smoothstep(.8,.86,vn(p*2.6));c=mix(c,vec3(luma(c))*1.6,st*.7);h+=st;}
  else if(vM==7){c*=.65+.5*vn(p*vec3(1.,14.,1.));n=normalize(n+(h33(floor(p*9.))-.5)*.1);ro=.2+.3*vn(p*vec3(2.,9.,2.));}
  else if(vM==8){em=1.;}
  else if(vM==9){
  #ifdef SKIN
    // cloth: long soft folds, a woven stripe, worn patches; vU is in metres along the cloth
    float fo=vn(vec3(vU.x*13.,vU.y*2.2,3.)),wv=.5+.5*sin(vU.x*150.)*sin(vU.y*150.),st=smoothstep(.55,.95,sin(vU.x*52.));
    c*=.62+.62*fo; c*=.9+.16*wv; c*=1.-.16*st; c=mix(c,vec3(luma(c))*1.15,.35*smoothstep(.55,.8,vn(vO*5.))); h=fo*.5; k=.07; ro=.78;
    if(uInk.w>=0.&&vU.y>10.){ // rows of brushed names round the hem: dark until they are remembered
      float y=vU.y-10.;vec2 q=vec2(vU.x*9.5,y*11.),b=floor(q),f=fract(q);float r1=h12(b),r2=h12(b+7.3),r3=h12(b+19.1),m=0.;
      m=max(m,step(abs(f.x-.3-.4*r1),.075)*step(.12,f.y)*step(f.y,.55+.35*r2)); m=max(m,step(abs(f.y-.25-.3*r2),.07)*step(.14,f.x)*step(f.x,.5+.36*r1)); m=max(m,step(abs(f.y-.72+(f.x-.5)*(r3-.5)*1.2),.07)*step(.18,f.x)*step(f.x,.84)*step(.3,r3));
      m*=step(.52,y)*step(y,.8)*step(.16,h12(vec2(b.x,4.)));float on=step(h12(vec2(b.x,9.)),uInk.w);c=mix(c,uInk.rgb*(.3+.7*on),m*.9);em=m*on*.55;}
  #else
    c*=.82+.22*sin(p.y*5.+vn(p)*3.);
  #endif
  }
  else if(vM==10){float f=fbm(p*1.3);c*=.82+f*.3;h=f*1.6;k=.1;ro=.45;em=step(.975,h13(floor(p*9.)))*.12;}
  else if(vM==11){c*=.75+fbm(p*1.9)*.45;c*=1.-.35*smoothstep(.62,.8,vn(p*.8+3.));}
  else if(vM==12){vec3 e=abs(n.y)>.995?vec3(1.,0.,0.):normalize(cross(n,vec3(0.,1.,0.))),dn=cross(e,n);float u=fract(dot(p,e)*2.6),v=fract(dot(p,dn)*1.9);h=pow(sin(u*3.14159),.6);c*=.34+.86*h;c*=.72+.28*smoothstep(0.,.16,v);c*=.75+.35*vn(floor(vec3(dot(p,e)*2.6,dot(p,dn)*1.9,1.)));k=.11;ro=.4;}
  else if(vM==14){float f=fbm(p*.9+vec3(0.,uTime*.1,0.)),e=smoothstep(.045,.0,abs(f-.5))*smoothstep(.35,.6,vn(p*.17+4.));c=mix(vec3(.085,.07,.07)*(.5+f),vec3(1.,.3,.05),e);em=e*1.5;h=f*2.;k=.12;ro=.6;}
  else if(vM==15){em=.55+.25*sin(vW.y*40.-uTime*5.);}
  #if !defined(PTS)
  if(k>0.){vec3 dx=dFdx(vW),dy=dFdy(vW),r1=cross(dy,n),r2=cross(n,dx);float dt=dot(dx,r1);
    if(abs(dt)>1e-9){vec3 g=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2);n=normalize(abs(dt)*n-k*clamp(g,-abs(dt)*9.,abs(dt)*9.));}}
  #endif
  #ifdef PTS
  float un=smoothstep(2.,-5.,vR);em=max(em,un*.55);c=mix(c,c*.6+vec3(luma(c))*vec3(.7,1.1,1.5)+.03,un*.6);
  #endif
  em*=uGlow; c=mix(c,uFlashC.rgb,uFlashC.a); em=max(em,uFlashC.a*1.5);
  if(vM==13)ro=.5;
  #ifndef HERO
  {float wt=uWet*smoothstep(.35,.9,n.y)*smoothstep(.3,.62,vn(vec3(vW.xz*.55,2.)));ro=mix(ro,.07,wt);c*=1.-.45*wt;n=normalize(mix(n,vec3(0.,1.,0.),wt*.85));}
  #endif
  float id=float(vM)+clamp(ro,.03,.9);
  #ifdef HERO
  id+=16.;
  #endif
  gA=vec4(c,id); gN=vec4(n,em);
}`;

const white = new THREE.Color(1, 1, 1);
/** One shader for every surface. kind: 'inst' | 'pts' | 'hero' | 'skin' (a hero with bones) | 'mesh' */
export function surfaceMaterial(kind = 'mesh') {
  const defines = {};
  if (kind === 'inst' || kind === 'pts') defines.INST = 1;
  if (kind === 'pts') defines.PTS = 1;
  if (kind === 'hero' || kind === 'skin') defines.HERO = 1;
  if (kind === 'skin') defines.SKIN = 1;
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines, side: THREE.DoubleSide,
    uniforms: { ...U, uGlow: { value: 1 }, uFade: { value: 1 }, uTintC: { value: white.clone() }, uFlashC: { value: new THREE.Vector4(0, 0, 0, 0) }, ...(kind === 'skin' && { uInk: { value: new THREE.Vector4(0, 0, 0, -1) }, uB: { value: Array.from({ length: NB }, () => new THREE.Matrix4()) } }) },
  });
}

const FS_VERT = 'void main(){gl_Position=vec4(position.xy,0.,1.);}';
const pass = (frag, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FS_VERT, fragmentShader: 'precision highp float;precision highp int;precision highp sampler2D;\n' + frag, uniforms, depthTest: false, depthWrite: false });

const COMMON = `
uniform sampler2D tA,tN,tD; uniform mat4 uIVP,uVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uTime;
vec3 wpos(vec2 uv,float d){vec4 p=uIVP*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}`;

const LIGHT = `${NOISE}${COMMON}
layout(location=0) out vec4 o;
uniform sampler2D tS,tGI,tVol; uniform mat4 uSVP,uPVP;
uniform vec3 uSun,uSunC,uZen,uHor,uAmb,uFogC; uniform float uRidge,uFog,uStars,uClouds,uSunSize,uVol,uGIk; uniform vec4 uLP[${NL}],uLC[${NL}]; uniform int uNL;
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(d*d);}
vec3 brdf(vec3 N,vec3 V,vec3 L,float nl,float rough,vec3 F0){vec3 H=normalize(L-V);float a=max(rough*rough,.012),nv=max(dot(N,-V),.05),nh=max(dot(N,H),0.),k=a*.5,f=pow(1.-max(dot(H,L),0.),5.);
  return (F0+(1.-F0)*f)*min(ggx(nh,a),90.)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k))*nl;}
vec3 envb(vec3 F0,float rough,float nv){vec4 r=rough*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;vec2 f=vec2(-1.04,1.04)*a+r.zw;return F0*f.x+f.y;}
vec3 sky(vec3 d){float h=clamp(d.y,0.,1.);vec3 c=mix(uHor,uZen,pow(h,.5));
  vec3 q=floor(d*150.);float s=h13(q);c+=step(.9972,s)*uStars*(.5+.5*sin(uTime*2.+s*900.))*smoothstep(0.,.2,d.y);
  float m=min(dot(d,uSun),1.);float a=1.-uSunSize;c+=uSunC*(smoothstep(a,a+.0008,m)*(2.2+vn(d*22.)*1.6)+pow(max(m,0.),220.)*.5+pow(max(m,0.),14.)*.09);
  if(uClouds>0.&&d.y>.02){vec2 u=d.xz/(d.y+.18);float f=fbm(vec3(u*1.3+uTime*.02,uTime*.01));f=smoothstep(.5,.85,f)*uClouds*smoothstep(.02,.25,d.y);c=mix(c,uHor*1.25+uSunC*.06*pow(max(m,0.),3.),f);}
  if(uRidge>0.&&d.y<.35){vec2 q=normalize(d.xz);for(int i=0;i<3;i++){float k=float(i),y=(fbm(vec3(q*(3.2+k*2.6)+k*17.,k))-.32)*(.5-k*.12)*uRidge+.03-k*.012;float e=smoothstep(y+.004,y-.004,d.y);vec3 rc=mix(uHor*.8+uFogC*.3,uFogC*.5,k*.38+.1);rc*=.75+.5*vn(vec3(q*40.,d.y*60.))*(1.-k*.2);c=mix(c,rc,e);}}
  return c;}
vec3 skyLite(vec3 d){float m=max(dot(d,uSun),0.);return mix(uHor,uZen,sqrt(clamp(d.y,0.,1.)))+uSunC*pow(m,14.)*.09;}
float lz(float d){return .15*260./(260.-d*259.85);}
float shad(vec3 p,float j){vec4 s=uSVP*vec4(p,1.);vec3 q=s.xyz/s.w*.5+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.||q.z>1.)return 1.;
  float r=0.;for(int i=0;i<4;i++){float a=j*6.28+float(i)*1.571;r+=step(q.z-.0016,texture(tS,q.xy+vec2(cos(a),sin(a))*.0011).r);}return r*.25;}
float contact(vec3 p,vec3 l,float dist,float j){float len=min(dist*.9,2.6);
  for(int i=1;i<=6;i++){vec3 q=p+l*len*(float(i)-j)/6.;vec4 c=uVP*vec4(q,1.);vec3 s=c.xyz/c.w*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)break;
    float dz=c.w-lz(texture(tD,s.xy).r);if(dz>.06&&dz<.9)return 0.;}return 1.;}
vec3 ssr(vec3 p,vec3 r,float j){float t=.3;
  for(int i=0;i<18;i++){t*=1.28;vec3 q=p+r*(t+j*.2*t);vec4 c=uVP*vec4(q,1.);if(c.w<=0.)break;vec3 s=c.xyz/c.w*.5+.5;if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)break;
    float d=texture(tD,s.xy).r;if(d>=1.)continue;float dz=c.w-lz(d);
    if(dz>0.&&dz<.8+t*.3){vec3 w=wpos(s.xy,d);vec4 a=texture(tA,s.xy),n=texture(tN,s.xy);
      vec3 e=a.rgb*(uAmb*1.3+uSunC*.35*max(dot(n.xyz,uSun),0.)+n.w*1.6);
      for(int k=0;k<min(uNL,8);k++){vec3 L=uLP[k].xyz-w;float l2=dot(L,L);e+=a.rgb*uLC[k].rgb*max(dot(n.xyz,L/sqrt(l2)),0.)/(l2+.6);}return e;}}
  return sky(vec3(r.x,abs(r.y),r.z));}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;ivec2 ip=ivec2(gl_FragCoord.xy);float d=texelFetch(tD,ip,0).r;vec3 P=wpos(uv,d),V=normalize(P-uCam);float j=h12(gl_FragCoord.xy+fract(uTime)*61.);
  float T=length(P-uCam);vec3 c;
  if(d>=1.){c=sky(V);T=90.;P=uCam+V*T;}
  else{
    vec4 A=texelFetch(tA,ip,0),N4=texelFetch(tN,ip,0);int id=int(A.a);float ro=fract(A.a);bool hero=id>=16;id=id&15;vec3 N=N4.xyz;bool fol=id==5||id==1;
    vec4 pv=uPVP*vec4(P,1.);vec2 pu=pv.xy/pv.w*.5+.5;vec4 gi=texture(tGI,clamp(pu,.002,.998));float ao=gi.a,nv=max(dot(N,-V),.02),metal=id==7?.9:0.;vec3 F0=mix(vec3(id==2?.02:.04),A.rgb,metal),alb=A.rgb*(1.-metal);
    float sh=shad(P+N*.06,j),nl=max(dot(N,uSun),0.);if(fol)nl=nl*.65+.3+.55*pow(max(dot(V,uSun),0.),3.); // light through leaves
    // sky dome + sunlight bounced off the ground + everything on screen (SSGI, fed back each frame)
    vec3 dif=uSunC*nl*sh+mix(uAmb*.45+uSunC*.06,uAmb*1.15+uHor*.25,N.y*.5+.5)*ao+gi.rgb*uGIk,spec=vec3(0.);
    float sk=fol?.12:1.;if(nl>0.&&sh>0.)spec+=sk*uSunC*sh*brdf(N,V,uSun,max(dot(N,uSun),0.),max(ro,.2),F0);
    for(int i=0;i<uNL;i++){vec3 L=uLP[i].xyz-P;float l2=dot(L,L),l=sqrt(l2),r=uLP[i].w;if(l>r)continue;L/=l;
      float q=l/r;q*=q;float at=pow(max(1.-q*q,0.),2.)/(l2+.6);float kl=max(dot(N,L),0.),k=fol?kl*.7+.25:kl;if(k*at<.0005)continue;
      float s=(i<4&&uLC[i].w>0.)?contact(P+N*.05,L,l,j):1.;vec3 e=uLC[i].rgb*at*s;dif+=e*k;if(kl>0.)spec+=sk*e*brdf(N,V,L,kl,max(ro,.14),F0);}
    vec3 R=reflect(V,N);if(id==2){float f=.06+.94*pow(1.-nv,4.);vec3 rf=min(ssr(P+N*.05,normalize(R),j),vec3(.55));c=mix(A.rgb*(dif*.5+uAmb*.5),rf,clamp(f+.12,0.,1.))+spec/(1.+luma(spec)*.9)*.6;}
    else{vec3 rf=ro<.3&&!hero?ssr(P+N*.05,normalize(R+(h33(P*91.)-.5)*ro*.35),j):mix(skyLite(normalize(vec3(R.x,abs(R.y)+ro*.3,R.z))),mix(uAmb,uHor,.5)*1.2,smoothstep(.2,.7,ro))*(R.y<0.?.35:1.)+gi.rgb*.6;
      c=alb*dif+spec/(1.+luma(spec)*.55)+rf*envb(F0,ro,nv)*ao+A.rgb*N4.w*2.4;}
    if(hero){ // a soft key from over the camera's shoulder shows the form; the rim only where light really comes from behind
      float f=pow(1.-nv,3.),b=max(dot(V,uSun),0.);vec3 K=normalize(-V+vec3(0.,.75,0.)+cross(V,vec3(0.,1.,0.))*-.7),l=vec3(luma(uSunC)*.3+luma(uAmb)*1.5);float q=max(dot(N,K),0.);c+=alb*mix(l,uSunC*.3+uAmb*1.5,.35)*(q*q*.8+.08)*(.4+.6*ao)+(uSunC*(.05+.4*b)*sh+uAmb*.5)*f*.6;}
  }
  vec3 md=texture(tVol,uv).rgb;
  float fg=1.-exp(-pow(T*uFog,1.4)*exp(-max(P.y-2.,0.)*.03));if(d>=1.)fg*=.35*exp(-max(V.y,0.)*5.);
  c=mix(c,uFogC,fg)+md;o=vec4(clamp(c,0.,24.),1.);
}`;

// Air, at half size: shadowed moon shafts (marched) + lamps (closed-form in-scatter)
const VOL = `${NOISE}${COMMON}
layout(location=0) out vec4 o;uniform sampler2D tS;uniform mat4 uSVP;uniform vec3 uSun,uSunC;uniform float uVol;uniform vec4 uLP[${NL}],uLC[${NL}];uniform int uNL;
void main(){vec2 uv=gl_FragCoord.xy/uRes;float d=texture(tD,uv).r;vec3 P=wpos(uv,min(d,.99999)),V=normalize(P-uCam);float T=d>=1.?90.:length(P-uCam),j=h12(gl_FragCoord.xy+fract(uTime)*61.);
  float Tm=min(T,46.),sc=0.;
  for(int i=0;i<8;i++){float t=Tm*(float(i)+j)/8.;vec3 q=uCam+V*t;float dn=exp(-max(q.y,0.)*.22)*(.35+vn(q*.35+vec3(uTime*.25,0.,uTime*.1))*1.3);
    vec4 s=uSVP*vec4(q,1.);vec3 u=s.xyz/s.w*.5+.5;float v=(u.x<0.||u.y<0.||u.x>1.||u.y>1.)?1.:step(u.z-.002,texture(tS,u.xy).r);sc+=dn*v;}
  float ph=.05+1.1*pow(max(dot(V,uSun),0.),6.);vec3 md=uSunC*sc*Tm/8.*ph*.022*uVol;
  for(int i=0;i<uNL;i++){vec3 L=uLP[i].xyz-uCam;float b=dot(L,V),h2=max(dot(L,L)-b*b,.05),h=sqrt(h2);if(h>uLP[i].w)continue;
    md+=uLC[i].rgb*(atan((T-b)/h)+atan(b/h))/h*.011*uVol*pow(1.-h/uLP[i].w,2.);}
  o=vec4(md,1.);}`;

const GI = `${NOISE}${COMMON}
layout(location=0) out vec4 o; uniform sampler2D tHDR,tP; uniform mat4 uPVP; uniform float uPr,uAsp,uRad;
void main(){vec2 uv=gl_FragCoord.xy/uRes;float d=texture(tD,uv).r;if(d>=1.){o=vec4(0.,0.,0.,1.);return;}
  vec3 P=wpos(uv,d),N=texture(tN,uv).xyz;float pr=min(uRad*uPr/length(P-uCam),.35),j=h12(gl_FragCoord.xy+fract(uTime*.37)*97.)*6.283;vec3 g=vec3(0.);float ao=0.;
  for(int i=0;i<12;i++){float a=float(i)*2.39996+j,r=sqrt((float(i)+.5)/12.)*pr;vec2 u=uv+vec2(cos(a)/uAsp,sin(a))*r;if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)continue;
    float e=texture(tD,u).r;if(e>=1.)continue;vec3 D=wpos(u,e)-P;float l2=dot(D,D);vec3 w=D/sqrt(l2+1e-5);float cr=max(dot(N,w)-.06,0.);if(cr<=0.)continue;
    vec4 n=texture(tN,u);ao+=cr/(1.+l2*.9);g+=min(texture(tHDR,u).rgb,vec3(7.))*cr*max(max(dot(n.xyz,-w),0.),min(n.w,1.)*.6)/(1.+l2*.35);}
  vec4 c=vec4(g/12.*3.2,clamp(1.-ao/12.*3.,0.,1.));
  vec4 pv=uPVP*vec4(P,1.);vec2 pu=pv.xy/pv.w*.5+.5;if(pu.x>0.&&pu.x<1.&&pu.y>0.&&pu.y<1.)c=mix(texture(tP,pu),c,.14);
  o=any(isnan(c))?vec4(0.,0.,0.,1.):c;}`;

const BLUR = `layout(location=0) out vec4 o;uniform sampler2D tT;uniform vec2 uRes,uDir;uniform float uCutoff;
void main(){vec2 uv=gl_FragCoord.xy/uRes;vec3 c=vec3(0.);float w=0.;for(int i=-5;i<=5;i++){float k=exp(-float(i*i)*.09);vec3 s=min(texture(tT,uv+uDir*float(i)).rgb,vec3(12.));
  if(uCutoff>0.){float l=dot(s,vec3(.3,.6,.1));s*=smoothstep(uCutoff,uCutoff*3.,l);}c+=s*k;w+=k;}o=vec4(c/w,1.);}`;

// Two-step pyramid: x,y = darkest/brightest tone, z,w = nearest/farthest depth. Heroes force x=-9 so they never merge.
const STAT = `${NOISE}${COMMON}
layout(location=0) out vec4 o;uniform sampler2D tHDR,tP;uniform float uNear,uFar,uExp;uniform int uLv;
float lin(float d){return uNear*uFar/(uFar-d*(uFar-uNear));}
void main(){ivec2 c=ivec2(gl_FragCoord.xy);vec4 m=vec4(1e9,-1e9,1e9,-1e9);
  if(uLv==0){ivec2 b=c*ivec2(${SX * 2},${SY * 2}),mxp=textureSize(tHDR,0)-1;for(int i=0;i<32;i++){ivec2 p=min(b+ivec2(i%4,i/4)*${SX / 2}${SX > 2 ? '+((i+i/4)&1)' : ''},mxp);float l=luma(texelFetch(tHDR,p,0).rgb)*uExp;l=l/(l+.35);float d=lin(texelFetch(tD,p,0).r);if(texelFetch(tA,p,0).a>15.95&&d<uFar*.9)m.x=-9.;m=vec4(min(m.x,l),max(m.y,l),min(m.z,d),max(m.w,d));}}
  else{ivec2 mxp=textureSize(tP,0)-1;for(int i=0;i<4;i++){vec4 q=texelFetch(tP,min(c*2+ivec2(i&1,i>>1),mxp),0);m=vec4(min(m.x,q.x),max(m.y,q.y),min(m.z,q.z),max(m.w,q.w));}}
  o=m;}`;

const CELL = `${NOISE}${COMMON}
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
uniform sampler2D tHDR,tG,tS2,tS4;uniform float uScale;uniform float uNear,uFar,uExp,uSat;uniform vec4 uSets[16];uniform float uRamp[12];uniform vec3 uTint;
float lin(float d){return uNear*uFar/(uFar-d*(uFar-uNear));}
vec3 tone(vec3 x){x*=uExp;x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);float l=luma(x);x=mix(vec3(l),x,uSat);return clamp(mix(x,x*x*(3.-2.*x),.38),0.,1.)*uTint;}
bool calm(vec4 s,float k,float r){return uScale>0.&&s.x>-1.&&s.y-s.x<k*uScale*(.35+s.y*1.3)&&s.w<s.z*r+.3;}
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy);
  // calm, single-surface areas become one big glyph; detail keeps the small ones
  int lv=0;vec4 s2=texelFetch(tS2,c/2,0),s4=texelFetch(tS4,c/4,0);
  if(calm(s4,.06,1.22))lv=2;else if(calm(s2,.16,1.2))lv=1;
  int st=1<<lv;c=(c/st)*st;ivec2 b=c*ivec2(${SX},${SY}),mp=ivec2(uRes)-1;float ld[${NS}];vec3 cs[${NS}];int hr[${NS}];float dm=1e9;int nh=0;
  for(int i=0;i<${NS};i++){ivec2 p=min(b+ivec2(i%${SX},i/${SX})*st,mp);ld[i]=lin(texelFetch(tD,p,0).r);cs[i]=tone(texelFetch(tHDR,p,0).rgb);hr[i]=texelFetch(tA,p,0).a>15.95&&ld[i]<uFar*.9?1:0;nh+=hr[i];dm=min(dm,ld[i]);}
  // split the cell into near and far surface, so silhouettes land on glyph shape instead of blurring
  bool H=nh>${NS >> 3};float th=dm*1.06+.16;float v[8];float mk[8];for(int i=0;i<8;i++){v[i]=0.;mk[i]=0.;}
  vec3 F=vec3(0.),B=vec3(0.);float wf=0.,nb=0.;
  for(int i=0;i<${NS};i++){int r=(i/${SX}*4/${SY})*2+(i%${SX})*2/${SX};bool f=H?hr[i]==1:ld[i]<th;float l=luma(cs[i]);
    if(f){F+=cs[i]*(l+.03);wf+=l+.03;v[r]+=l*${(8 / NS).toFixed(3)};mk[r]+=${(8 / NS).toFixed(3)};}else{B+=cs[i];nb+=1.;}}
  F/=max(wf,1e-4);float mx=0.,mn=1.;for(int i=0;i<8;i++){if(mk[i]>0.)v[i]/=mk[i];mx=max(mx,v[i]);if(mk[i]>0.)mn=min(mn,v[i]);}
  float dens=clamp(pow(mx,.42)*1.06,0.,1.);bool edge=nb>${(NS * 3 / 32).toFixed(2)};
  vec4 a,e;{float t[8];for(int i=0;i<8;i++){float n=mx>0.?v[i]/mx:0.;t[i]=(edge?mk[i]*mix(.62,1.,n):pow(n,H?1.8:2.2))*(H?max(dens,.6):dens);}a=vec4(t[0],t[1],t[2],t[3]);e=vec4(t[4],t[5],t[6],t[7]);}
  int g=0;ivec2 mc=min(b+ivec2(${SX >> 1},${SY >> 1})*st,mp);int id=int(texelFetch(tA,mc,0).a)&15;float D=texelFetch(tD,mc,0).r;
  float con=(mx-mn)/max(mx,.001);
  if(mx>.02){
    if(!edge&&!H&&D<1.&&uSets[id].x>0.&&con<.45){vec3 w=wpos(vec2(mc)/uRes,D);float q=id==2?h13(vec3(c,floor(uTime*3.))):h13(floor(w*3.1));
      g=int(uSets[id][int(clamp(dens*3.9+(q-.5)*2.2,0.,3.99))]+.5);
      if(id!=2&&vn(w*1.25)*.62+q*.38>dens*1.15+.08)g=0;}
    else if(!edge&&!H&&con<.35){float q=D>=1.?h12(vec2(c)):h13(vec3(c,1.));g=int(uRamp[int(clamp((D>=1.?dens*.5-.06:dens)*11.+(q-.5)*1.1,0.,11.))]+.5);}
    else{float best=1e9;for(int i=0;i<95;i++){if(!H&&((i>15&&i<26)||(i>32&&i<59)||(i>64&&i<91)))continue;vec4 p=a-texelFetch(tG,ivec2(i,0),0),q=e-texelFetch(tG,ivec2(i,1),0);float s=dot(p,p)+dot(q,q);if(s<best){best=s;g=i;}}}
  }
  vec3 bg=nb>0.?mix(F,B/nb,nb/${NS}.):F;
  float fs=0.;for(int i=0;i<${NS};i++)fs=max(fs,ld[i]);bool sk=fs>uFar*.9;float gain=(H?1.45:1.3)+.9*(1.-dens);o0=vec4(F*(D>=1.?1.05:gain)+F*F*.4,float(g+lv*128));o1=vec4(bg*(H&&nb<${NS / 2}.?.45:sk?.55:edge?.3:.42),1.);
}`;

const FINAL = `${NOISE}
layout(location=0) out vec4 o;uniform sampler2D tC0,tC1,tB,tB2,tAtl,tU,tV;uniform vec2 uCell,uUCell,uOut;uniform float uLod,uULod,uTime,uVig,uBloom,uScan;uniform vec4 uFlash;
float gl(int i,vec2 f,float lod){return textureLod(tAtl,(vec2(float(i%16),float(i/16))+vec2(f.x,1.-f.y))/vec2(16.,16.),lod).r;}
void main(){vec2 px=gl_FragCoord.xy,uv=px/uOut;vec2 q=px/uCell;ivec2 c=ivec2(q);vec4 a=texelFetch(tC0,c,0),b=texelFetch(tC1,c,0);
  int gi0=int(a.a+.5),lv=gi0>>7;float m=gl(gi0&127,fract(q/float(1<<lv)),max(uLod-float(lv),0.));vec3 col=mix(b.rgb,a.rgb,m);
  vec3 bl=texture(tB,uv).rgb*.7+texture(tB2,uv).rgb*.6;col+=bl*uBloom*(.35+m*.65);
  vec2 k=uv-.5;col*=1.-dot(k,k)*uVig;col*=1.-uScan*.16*step(.5,fract(px.y/uCell.y*2.));col=mix(col,uFlash.rgb,uFlash.a);
  vec2 w=vec2(px.x,uOut.y-px.y)/uUCell;ivec2 u=ivec2(w);ivec2 us=textureSize(tU,0);
  if(u.x<us.x&&u.y<us.y){vec4 t=texelFetch(tU,u,0),s=texelFetch(tV,u,0);col=mix(col,s.rgb,s.a);int gi=int(t.a*255.+.5);if(gi>0){vec2 f=fract(w);col=mix(col,t.rgb*1.08,gl(gi,vec2(f.x,1.-f.y),uULod));}}
  col+=(h12(px+fract(uTime)*91.)-.5)*.012;o=vec4(pow(max(col,0.),vec3(.86)),1.);}`;

function buildAtlas() {
  const w = 32, h = 64, cv = document.createElement('canvas'); cv.width = 16 * w; cv.height = 16 * h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
  const fam = "Menlo,'SF Mono',Consolas,'DejaVu Sans Mono',monospace"; ctx.font = `bold 50px ${fam}`;
  ctx.font = `bold ${50 * w / ctx.measureText('M').width}px ${fam}`;
  for (let i = 0; i < GLYPHS.length; i++) {
    const x = (i % 16) * w, y = (i >> 4) * h; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    if (GLYPHS[i] === '█') ctx.fillRect(x, y, w, h); else ctx.fillText(GLYPHS[i], x, y + h * 0.77);
    ctx.restore();
  }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.9; ctx.lineCap = ctx.lineJoin = 'round';
  Object.keys(ICONS).slice(0, 16).forEach((n) => { for (let j = 0; j < 8; j++) { const i = iconIndex(n) + j, x = (i % 16) * w, y = (i >> 4) * h; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.translate(x - (j % 4) * w, y - (j >> 2) * h); ctx.scale(w / 6, w / 6); ctx.stroke(new Path2D(ICONS[n])); ctx.restore(); } });
  // how much ink each printable glyph puts in each of 2x4 regions (region 0 = bottom-left, to match gl_FragCoord)
  const vec = new Float32Array(128 * 2 * 4), img = ctx.getImageData(0, 0, cv.width, cv.height).data; let mx = 0;
  const cov = [];
  for (let g = 0; g < 95; g++) for (let r = 0; r < 8; r++) {
    const ox = (g % 16) * w + (r % 2) * 16, oy = (g >> 4) * h + (3 - (r >> 1)) * 16; let s = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) s += img[((oy + y) * cv.width + ox + x) * 4];
    cov.push(s /= 65280); mx = Math.max(mx, s);
  }
  for (let g = 0; g < 95; g++) for (let r = 0; r < 8; r++) vec[((r >> 2) * 128 + g) * 4 + (r & 3)] = cov[g * 8 + r] / mx;
  const atlas = new THREE.CanvasTexture(cv); atlas.flipY = false; atlas.minFilter = THREE.LinearMipmapLinearFilter; atlas.generateMipmaps = true; atlas.colorSpace = THREE.NoColorSpace;
  const shape = new THREE.DataTexture(vec, 128, 2, THREE.RGBAFormat, THREE.FloatType); shape.needsUpdate = true;
  return { atlas, shape, cov: cov.map((c) => c / mx) };
}

const set = (s) => new THREE.Vector4(...[...s].map(glyphIndex));
const SETS = Array.from({ length: 16 }, () => new THREE.Vector4());
Object.assign(SETS, { 1: set(',\'"/'), 2: set('-~~='), 3: set(':|=H'), 4: set('.:o%'), 5: set(',:%&'), 6: set('.,:;'), 10: set('. .*'), 11: set('.::+'), 12: set('-=(U') });

const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o });

export class Renderer {
  /** cell: character width in output pixels at 2160 lines. lines: output height, at least. */
  constructor(canvas, { cell = 6, uiCell = 9, lines = 2160 } = {}) {
    this.canvas = canvas; this.cell = cell; this.lines = lines; this.uiCss = uiCell;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.gl.autoClear = true; this.gl.setClearColor(0, 0);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.15, 260); this.camera.layers.enable(1);
    this.sunCam = new THREE.OrthographicCamera(-34, 34, 34, -34, 1, 160);
    this.lights = []; this.time = 0; this.shadowSpan = 34; this.focus = new THREE.Vector3();
    this.env = { zenith: [.02, .03, .08], horizon: [.06, .09, .18], sun: [.45, .5, .75], sunDir: [-.5, .55, -.6], sunSize: .004, ambient: [.05, .07, .13], fogColor: [.03, .045, .08], fog: .018, stars: 1, clouds: .6, wind: 1, exposure: 1.5, saturation: 1.25, volume: 1, gi: 1 };
    this.tint = new THREE.Vector3(1, 1, 1); this.flash = new THREE.Vector4(1, 1, 1, 0); this.scan = 0; this.typeScale = 1; this.vignette = 1.1; this.bloom = 1;
    const a = buildAtlas(); this.cov = a.cov;
    this.shadowRT = new THREE.WebGLRenderTarget(1536, 1536, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1536, 1536, THREE.UnsignedIntType) }); this.frame = 0;
    const q = (this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))); q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(q); this.qc = new THREE.Camera();
    const v = (value) => ({ value }), M4 = () => new THREE.Matrix4();
    const C = (this.C = { tA: v(null), tN: v(null), tD: v(null), uIVP: v(M4()), uVP: v(M4()), uPVP: v(M4()), uCam: U.uCam, uTime: U.uTime, tHDR: v(null) });
    this.mLight = pass(LIGHT, { ...C, uRes: v(new THREE.Vector2()), tS: v(null), tGI: v(null), tVol: v(null), uSVP: v(M4()), uSun: v(new THREE.Vector3()), uSunC: v(new THREE.Vector3()), uZen: v(new THREE.Vector3()), uHor: v(new THREE.Vector3()), uAmb: v(new THREE.Vector3()), uFogC: v(new THREE.Vector3()), uRidge: v(1), uFog: v(0), uStars: v(1), uClouds: v(0), uSunSize: v(.004), uVol: v(1), uGIk: v(1), uLP: v(Array.from({ length: NL }, () => new THREE.Vector4())), uLC: v(Array.from({ length: NL }, () => new THREE.Vector4())), uNL: v(0) });
    { const l = this.mLight.uniforms; this.mVol = pass(VOL, { ...C, uRes: v(new THREE.Vector2()), tS: l.tS, uSVP: l.uSVP, uSun: l.uSun, uSunC: l.uSunC, uVol: l.uVol, uLP: l.uLP, uLC: l.uLC, uNL: l.uNL }); }
    this.mGI = pass(GI, { ...C, uRes: v(new THREE.Vector2()), tP: v(null), uPr: v(1), uAsp: v(1), uRad: v(3.2) });
    this.mBlur = pass(BLUR, { tT: v(null), uRes: v(new THREE.Vector2()), uDir: v(new THREE.Vector2()), uCutoff: v(0) });
    this.mStat = pass(STAT, { ...C, tP: v(null), uNear: v(.15), uFar: v(260), uExp: v(1), uLv: v(0), uRes: v(new THREE.Vector2()) });
    this.mCell = pass(CELL, { ...C, tS2: v(null), tS4: v(null), uScale: v(1), uRes: v(new THREE.Vector2()), tG: v(a.shape), uNear: v(.15), uFar: v(260), uExp: v(1.5), uSat: v(1.2), uSets: v(SETS), uRamp: v([...' .`:-~=+*o#%'].map(glyphIndex)), uTint: v(this.tint) });
    this.mFinal = pass(FINAL, { tC0: v(null), tC1: v(null), tB: v(null), tB2: v(null), tAtl: v(a.atlas), tU: v(null), tV: v(null), uCell: v(new THREE.Vector2()), uUCell: v(new THREE.Vector2()), uOut: v(new THREE.Vector2()), uLod: v(0), uULod: v(0), uTime: U.uTime, uVig: v(1), uBloom: v(1), uScan: v(0), uFlash: v(this.flash) });
    this.resize(); addEventListener('resize', () => this.resize());
  }
  _mrt(w, h) {
    const m = new THREE.WebGLMultipleRenderTargets(w, h, 2, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    m.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); return m;
  }
  resize() {
    const W = Math.max(320, innerWidth), H = Math.max(240, innerHeight), dpr = Math.min(Math.max(devicePixelRatio || 1, this.lines / H), 8192 / W), oW = Math.round(W * dpr), oH = Math.round(H * dpr); // drawn at 2160 lines or more whatever the window; the browser scales it down, which smooths the letters
    this.gl.setPixelRatio(1); this.gl.setSize(oW, oH, false); this.canvas.style.width = W + 'px'; this.canvas.style.height = H + 'px';
    const cw = Math.max(3, Math.round(this.cell * oH / 2160)), uw = Math.round(this.uiCss * dpr), C = (this.cols = Math.ceil(oW / cw)), R = (this.rows = Math.ceil(oH / (cw * 2))), w = C * SX, h = R * SY;
    for (const t of [this.g, this.hdr, this.vol, this.gi0, this.gi1, this.b0, this.b1, this.b2, this.b3, this.s2, this.s4, this.cells]) t?.dispose();
    this.g = this._mrt(w, h); this.hdr = rt(w, h); this.vol = rt(w >> 1, h >> 1); this.gi0 = rt(w >> 1, h >> 1); this.gi1 = rt(w >> 1, h >> 1);
    this.b0 = rt(C, R); this.b1 = rt(C, R); this.b2 = rt(C >> 2, R >> 1); this.b3 = rt(C >> 2, R >> 1); const nf = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.FloatType }; this.s2 = rt((C + 1) >> 1, (R + 1) >> 1, nf); this.s4 = rt((C + 3) >> 2, (R + 3) >> 2, nf);
    this.cells = new THREE.WebGLMultipleRenderTargets(C, R, 2, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    this.camera.aspect = oW / oH; this.camera.updateProjectionMatrix();
    const f = this.mFinal.uniforms; f.uCell.value.set(cw, cw * 2); f.uUCell.value.set(uw, uw * 2); f.uOut.value.set(oW, oH); f.uLod.value = Math.max(0, Math.log2(32 / cw) - .6); f.uULod.value = Math.max(0, Math.log2(32 / uw) - .6);
    this.uiCols = Math.floor(oW / uw); this.uiRows = Math.floor(oH / (uw * 2));
    this.uiA = new Uint8Array(this.uiCols * this.uiRows * 4); this.uiB = new Uint8Array(this.uiCols * this.uiRows * 4);
    f.tU.value?.dispose(); f.tV.value?.dispose(); const dt = (d) => new THREE.DataTexture(d, this.uiCols, this.uiRows, THREE.RGBAFormat); f.tU.value = dt(this.uiA); f.tV.value = dt(this.uiB);
    U.uPt.value = Math.max(1, h / 480); this.onresize?.();
  }
  _pass(mat, target) { this.quad.material = mat; this.gl.setRenderTarget(target); this.gl.render(this.qs, this.qc); }
  render(dt) {
    const { gl, scene, camera: cam, env, C } = this; this.time += dt; U.uTime.value = this.time; U.uWind.value = env.wind; U.uFocus.value.copy(this.focus);
    cam.updateMatrixWorld(); C.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); C.uIVP.value.copy(C.uVP.value).invert(); U.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    // sun/moon shadow, snapped to texels so it does not crawl
    const sd = this._sd ||= new THREE.Vector3(); sd.fromArray(env.sunDir).normalize();
    if (!(this.frame++ & 1)) { const S = this.sunCam, sp = this.shadowSpan, tx = sp * 2 / 1536;
    S.left = S.bottom = -sp; S.right = S.top = sp; S.updateProjectionMatrix();
    S.position.copy(this.focus).addScaledVector(sd, 80); S.up.set(0, 1, .01); S.lookAt(this.focus); S.updateMatrixWorld();
    const o = new THREE.Vector3().setFromMatrixPosition(S.matrixWorldInverse); S.matrixWorldInverse.elements[12] += Math.round(o.x / tx) * tx - o.x; S.matrixWorldInverse.elements[13] += Math.round(o.y / tx) * tx - o.y;
    S.matrixWorldInverse.elements && S.matrixWorld.copy(S.matrixWorldInverse).invert();
    const cut = U.uCut.value; U.uCut.value = 0; U.uSh.value = 1; S.matrixWorldAutoUpdate = false; gl.setRenderTarget(this.shadowRT); gl.clear(); gl.render(scene, S); U.uCut.value = cut; U.uSh.value = 0; this.mLight.uniforms.uSVP.value.multiplyMatrices(S.projectionMatrix, S.matrixWorldInverse); }
    gl.setRenderTarget(this.g); gl.clear(); gl.render(scene, cam);
    C.tA.value = this.g.texture[0]; C.tN.value = this.g.texture[1]; C.tD.value = this.g.depthTexture; C.tHDR.value = this.hdr.texture;
    const L = this.mLight.uniforms; L.uRes.value.set(this.hdr.width, this.hdr.height); L.tS.value = this.shadowRT.depthTexture; L.tGI.value = this.gi0.texture; L.tVol.value = this.vol.texture;
    L.uSun.value.copy(sd); L.uSunC.value.fromArray(env.sun); L.uZen.value.fromArray(env.zenith); L.uHor.value.fromArray(env.horizon); L.uAmb.value.fromArray(env.ambient); L.uFogC.value.fromArray(env.fogColor);
    L.uFog.value = env.fog; L.uRidge.value = env.ridge ?? 1; L.uStars.value = env.stars; L.uClouds.value = env.clouds; L.uSunSize.value = env.sunSize; L.uVol.value = env.volume; L.uGIk.value = env.gi;
    const cx = U.uCam.value, fx = this.focus;
    const pick = this.lights.filter((l) => l.power > 0.001).map((l) => [l, l.power / (4 + Math.min((l.x - fx.x) ** 2 + (l.z - fx.z) ** 2 + (l.y - fx.y) ** 2, (l.x - cx.x) ** 2 + (l.z - cx.z) ** 2))]).sort((a, b) => b[1] - a[1]).slice(0, NL);
    L.uNL.value = pick.length;
    pick.forEach(([l], i) => { const k = l.power * (1 - (l.flicker || 0) * (.5 + .5 * Math.sin(this.time * 11 + l.x * 7 + Math.sin(this.time * 23 + l.z * 3) * 2))); L.uLP.value[i].set(l.x, l.y, l.z, l.r || 14); L.uLC.value[i].set(l.color[0] * k, l.color[1] * k, l.color[2] * k, l.shadow === false ? 0 : 1); });
    this.mVol.uniforms.uRes.value.set(this.vol.width, this.vol.height); this._pass(this.mVol, this.vol); this._pass(this.mLight, this.hdr);
    if (this.frame & 1 ^ 1) { const G = this.mGI.uniforms; G.uRes.value.set(this.gi1.width, this.gi1.height); G.tP.value = this.gi0.texture; G.uPr.value = .5 / Math.tan(cam.fov * Math.PI / 360); G.uAsp.value = cam.aspect;
    this._pass(this.mGI, this.gi1); [this.gi0, this.gi1] = [this.gi1, this.gi0]; C.uPVP.value.copy(C.uVP.value); } // bounced light and shadows take turns, one each per frame
    const b = (src, dst, x, y, cut = 0) => { const u = this.mBlur.uniforms; u.tT.value = src.texture; u.uRes.value.set(dst.width, dst.height); u.uDir.value.set(x / dst.width, y / dst.height); u.uCutoff.value = cut; this._pass(this.mBlur, dst); };
    b(this.hdr, this.b0, 1, 0, .55); b(this.b0, this.b1, 0, .5); b(this.b1, this.b2, 1, 0); b(this.b2, this.b3, 0, 1);
    const Z = this.mStat.uniforms; Z.uNear.value = cam.near; Z.uFar.value = cam.far; Z.uExp.value = env.exposure; Z.uLv.value = 0; Z.tP.value = null; this._pass(this.mStat, this.s2); Z.uLv.value = 1; Z.tP.value = this.s2.texture; this._pass(this.mStat, this.s4);
    const K = this.mCell.uniforms; K.tS2.value = this.s2.texture; K.tS4.value = this.s4.texture; K.uScale.value = this.typeScale; K.uRes.value.set(this.hdr.width, this.hdr.height); K.uNear.value = cam.near; K.uFar.value = cam.far; K.uExp.value = env.exposure; K.uSat.value = env.saturation; this._pass(this.mCell, this.cells);
    const f = this.mFinal.uniforms; f.tC0.value = this.cells.texture[0]; f.tC1.value = this.cells.texture[1]; f.tB.value = this.b1.texture; f.tB2.value = this.b3.texture; f.tU.value.needsUpdate = f.tV.value.needsUpdate = true; f.uVig.value = this.vignette; f.uBloom.value = this.bloom; f.uScan.value = this.scan;
    this._pass(this.mFinal, null);
  }
}
