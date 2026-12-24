// Спільні уніформи та GLSL: небо/туман, карта світла ліхтарів, планарне відбиття.
import * as THREE from 'three';

export const LAMP_SPAN = 512;
export const U = {
  uTime: { value: 0 },
  uFogD: { value: 0.0036 },
  uLamp: { value: null as THREE.Texture | null },
  uLampC: { value: new THREE.Vector2() },
  uRefl: { value: null as THREE.Texture | null },
  uReflM: { value: new THREE.Matrix4() },
  uReflOn: { value: 1 }, /** малюємо в згладжений буфер: решітки віддають покриття, а не «є/нема» */ uA2c: { value: 0 },
  uDetail: { value: 1 }, /** 1 — темно, горять вікна й вивіски; 0 — день */ uNight: { value: 1 }, /** висота полотна моста під авто: ліхтарі на мосту світять на нього */ uDeck: { value: 0 },
  /** удар басу 0–1: неон, гірлянда, люди блимають і гойдаються в такт */ uBeat: { value: 0 },
  /** сніг на землі й дахах 0–1, сніг на дорозі 0–2, волога дороги */ uSn: { value: 1 }, uRs: { value: 1 }, uWt: { value: 1 }, /** зелена трава 0–1, осінь 0–1, літній одяг 0–1 */ uGr: { value: 0 }, uAu: { value: 0 }, uSm: { value: 0 }, /** новорічна хвиля світла: x, z, радіус, сила */ uNY: { value: new THREE.Vector4(0, 0, 0, 0) }, /** затемнення: x, z, радіус, частка темного кільця */ uPO: { value: new THREE.Vector4(0, 0, 0, 0) }, /** святкові вогні на хатах: 1, поки стоять ялинки */ uFst: { value: 1 }, /** відлік на головній ялинці 0–1, 0 — звичайні вогні */ uCnt: { value: 0 },
  /** бас із машини: x, z, радіус, сила — у вікнах поруч прокидаються */ uBas: { value: new THREE.Vector4(0, 0, 60, 0) }, /** глибока ніч 0–1 */ uLate: { value: 0 }, /** бічні вікна M3 опущено 0–1 */ uWin: { value: 0 },
  uSigns: { value: null as THREE.Texture | null }, /** межі міста: за ними все ховає завірюха */ uEdge: { value: new THREE.Vector4(-1e5, -1e5, 1e5, 1e5) },
  uTer: { value: null as THREE.Texture | null }, uTerO: { value: new THREE.Vector4(0, 0, .04, 2) }, /** 0 — пласко (відбиття), 1 — з рельєфом */ uTerK: { value: 0 }, /** висота землі під авто: усе рахується від неї */ uTerB: { value: 0 },
};

/** рельєф для вершинних шейдерів: tH(світові xz) — висота землі відносно авто */
export const TERR = /* glsl */`
uniform highp sampler2D uTer; uniform vec4 uTerO; uniform float uTerK,uTerB;
float tH(vec2 p){ if(uTerK<.5) return 0.; vec2 g=clamp((p-uTerO.xy)*uTerO.z,vec2(0.),vec2(uTerO.w-1.001)); ivec2 i=ivec2(g); vec2 f=g-vec2(i); float a=texelFetch(uTer,i,0).r,d=texelFetch(uTer,i+ivec2(1,1),0).r;
  if(f.x>f.y){ float b=texelFetch(uTer,i+ivec2(1,0),0).r; return a+f.x*(b-a)+f.y*(d-b)-uTerB; } float c=texelFetch(uTer,i+ivec2(0,1),0).r; return a+f.y*(c-a)+f.x*(d-c)-uTerB; }
`;
export const TU = { uTer: U.uTer, uTerO: U.uTerO, uTerK: U.uTerK, uTerB: U.uTerB };
/** піднімає mvPosition уздовж світової вертикалі */
const LIFT = `vRel=transpose(mat3(viewMatrix))*mvPosition.xyz; vWP=cameraPosition+vRel; vTh=tH(vWP.xz); vRel.y+=vTh; mvPosition.xyz+=viewMatrix[1].xyz*vTh; gl_Position=projectionMatrix*mvPosition;`;
/** рельєф для матеріалів без patch() (лінії, прості кольори, ShaderMaterial з modelViewMatrix) */
export function terrain<T extends THREE.Material>(m: T): T {
  if ((m as any).isShaderMaterial) { const s = m as any; Object.assign(s.uniforms, TU); s.vertexShader = TERR + s.vertexShader.replace(/gl_Position\s*=\s*projectionMatrix\s*\*\s*modelViewMatrix\s*\*\s*vec4\(position,1\.\);/, 'vec4 tp_=modelViewMatrix*vec4(position,1.); tp_.xyz+=viewMatrix[1].xyz*tH((cameraPosition+transpose(mat3(viewMatrix))*tp_.xyz).xz); gl_Position=projectionMatrix*tp_;'); return m; }
  m.onBeforeCompile = s => { Object.assign(s.uniforms, TU); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TERR}\nvarying vec3 vWP,vRel; varying float vTh;`).replace('#include <project_vertex>', `#include <project_vertex>\n${LIFT}`); }; m.customProgramCacheKey = () => 'terr'; return m;
}
const FLAT_LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace('vec3 geometryPosition = - vViewPosition;', 'vec3 geometryPosition = - vViewPosition - viewMatrix[1].xyz*vTh;'); // джерела світла живуть у пласкому світі

export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+17.)*.27+vn(p*4.1+5.)*.15+vn(p*8.3)*.08; }
`;

// кольори неба задає TimeOfDay: горизонт холодний/теплий, смуга над ним, середина, зеніт
const v3 = () => new THREE.Vector3();
export const SKY_U = { uSk: { value: [v3(), v3(), v3(), v3(), v3(), v3()] }, uSkW: { value: new THREE.Vector2(-1, .5) }, uClA: { value: v3() }, uClB: { value: v3() }, uSunD: { value: v3() }, uSunC: { value: v3() }, uMoon: { value: new THREE.Vector2(1, 1) } };
export const SKY = /* glsl */`
uniform vec3 uSk[6]; uniform vec2 uSkW;
vec3 skyBase(vec3 d){
  float y=max(d.y,0.);
  vec2 a=normalize(d.xz+1e-5);
  float s=dot(a,uSkW)*.5+.5; s=s*s*(3.-2.*s);
  vec3 hor=mix(uSk[0],uSk[1],s*s);
  vec3 low=mix(uSk[2],uSk[3],s);
  vec3 mid=uSk[4], zen=uSk[5];
  vec3 c=mix(hor,low,smoothstep(0.,.13,y));
  c=mix(c,mid,smoothstep(.08,.38,y));
  return mix(c,zen,smoothstep(.3,.95,y));
}
vec3 fogCol(vec3 d){ return mix(skyBase(normalize(vec3(d.x,.03,d.z))),skyBase(d),smoothstep(.0,.3,d.y))*.92+vec3(.012,.007,.004); }
`;

const FRAG_PARS = /* glsl */`
varying vec3 vWP,vRel; varying float vTh;
uniform float uFst,uTime,uFogD,uDeck,uNight,uLg,uDr,uFl,uSn,uRs,uWt,uGr,uAu,uSm,uLate; uniform vec4 uEdge,uNY,uPO,uBas; uniform sampler2D uLamp; uniform vec2 uLampC;
${NOISE}${SKY}
vec4 lampAt(vec3 p,vec3 n){
  vec2 uv=(p.xz+n.xz*1.1-uLampC)/${LAMP_SPAN.toFixed(1)}+.5;
  if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return vec4(0.);
  vec4 l=texture2D(uLamp,uv); vec2 e=smoothstep(0.,.06,uv)*smoothstep(1.,.94,uv);
  float m=max(l.r,max(l.g,l.b)); if(m>1.7) l.rgb*=(1.7+(m-1.7)*.3)/m; // кілька ламп поруч не випалюють сніг
  l.rgb*=uNight; return l*e.x*e.y;
}
vec3 lampIrr(vec3 p,vec3 n){
  float h=max(smoothstep(11.,3.5,p.y),step(.4,uDeck)*smoothstep(6.,2.,abs(p.y-uDeck))), up=.42+.58*max(n.y,0.)-.3*max(-n.y,0.);
  return lampAt(p,n).rgb*h*h*up;
}
`;
const COMMON = new Map<number, string>();
export interface PatchOpts { /** uFl у вставках */ fill?: number; key: string; vpars?: string; vert?: string; fpars?: string; color?: string; normal?: string; rough?: string; emissive?: string; end?: string; uniforms?: Record<string, THREE.IUniform>; lampGain?: number; direct?: number; /** живиться від міської мережі: гасне під час затемнення */ mains?: boolean }

/** Додає матеріалу туман-небо, світло ліхтарів і довільні вставки. */
export function patch<T extends THREE.Material>(m: T, o: PatchOpts): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, SKY_U, o.uniforms || {}, { uLg: { value: o.lampGain ?? 1 }, uDr: { value: o.direct ?? 1 }, uFl: { value: o.fill ?? 0 } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP,vRel; varying float vTh; uniform float uTime,uSn,uAu,uSm;\n${TERR}${o.vpars || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${LIFT}`).replace('#include <fog_vertex>', '');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_PARS}\n${o.fpars || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 V3=normalize(vRel); float VD=length(vRel);\n${o.color || ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough || ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.normal || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emissive || ''}${o.mains ? '\nif(uPO.w>0.){ float pd=length(vWP.xz-uPO.xy); totalEmissiveRadiance*=1.-.985*step(pd,uPO.z)*step(uPO.z*(1.-uPO.w),pd)*(uPO.w>.995?1.:.7+.3*step(.4,fract(uTime*7.))); }' : ''}`)
      .replace('#include <lights_fragment_begin>', FLAT_LIGHTS)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec3 WN=inverseTransformDirection(normal,viewMatrix);\nreflectedLight.indirectDiffuse+=lampIrr(vWP,WN)*diffuseColor.rgb*uLg;reflectedLight.directDiffuse*=uDr;reflectedLight.directSpecular*=uDr;`)
      .replace('#include <opaque_fragment>', `${o.end || ''}\nif(uNY.w>0.){ float nd=length(vWP.xz-uNY.xy)-uNY.z, nr=exp(-nd*nd*.0009), ni=smoothstep(0.,-40.,nd); outgoingLight+=(totalEmissiveRadiance*(1.1*ni*(.75+.25*sin(uTime*2.6+(vWP.x+vWP.z)*.05))+2.2*nr)+diffuseColor.rgb*vec3(1.5,1.02,.55)*nr*1.4)*uNY.w; }\noutgoingLight=min(outgoingLight,vec3(9.));\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `{ float ff=1.-exp(-uFogD*uFogD*VD*VD); vec2 eo=max(max(uEdge.xy-vWP.xz,vWP.xz-uEdge.zw),0.); ff=max(ff,1.-exp(-max(eo.x,eo.y)*.035)); gl_FragColor.rgb=mix(gl_FragColor.rgb,fogCol(V3),ff); }`);
  };
  const code = [o.vpars, o.vert, o.fpars, o.color, o.normal, o.rough, o.emissive, o.end, o.mains ? 'm' : ''].join('|'); let h = 5381; for (let i = 0; i < code.length; i++) h = (h * 33 ^ code.charCodeAt(i)) >>> 0; const key = (COMMON.has(h) ? COMMON.get(h)! : (COMMON.set(h, o.key), o.key)) + h.toString(36); // однаковий код — один шейдер
  m.customProgramCacheKey = () => key;
  return m;
}
