import * as THREE from 'three';
import { patch, U } from '../scene/shared';

const REFL = /* glsl */`
uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflOn;
vec3 reflAt(vec3 p,vec2 dn,float rough){
  vec4 r=uReflM*vec4(p,1.); vec2 uv=r.xy/r.w+dn; float lod=1.+rough*3.5; vec3 c=vec3(0.); float w=0.;
  for(int i=-3;i<=3;i++){ float f=float(i)/3.; float k=1.-abs(f)*.75; c+=min(textureLod(uRefl,clamp(uv+vec2(0.,f*rough*.11),.001,.999),lod).rgb,vec3(5.))*k; w+=k; }
  return c/w;
}`;
const SNOWFN = /* glsl */`
/* рання весна: торішня трава, болото, подекуди молода зелень */
vec3 soil(vec2 p){ float a=fbm(p*.09),b=fbm(p*1.6+4.); vec3 g=mix(vec3(.105,.092,.046),vec3(.070,.100,.034),smoothstep(.36,.66,a)); g=mix(g,vec3(.056,.043,.031),smoothstep(.50,.70,b*.75+a*.3)); return g*(.62+.75*vn(p*11.)); }
/* скільки снігу лежить тут: 1 — зима, менше — рештки в затінку */
float snowK(vec2 p){ return uSn>.995?1.:smoothstep(1.02-uSn,1.12-uSn,fbm(p*.07+31.)*.9+vn(p*1.3)*.22); }
vec3 whiteCol(vec2 p){ float a=fbm(p*.16),b=fbm(p*1.3+9.); return mix(vec3(.36,.42,.56),vec3(.62,.67,.78),a*.7+b*.4); }
vec3 snowCol(vec2 p){ return uSn>.995?whiteCol(p):mix(soil(p),whiteCol(p)*.9,snowK(p)); }
/* верх будівлі чи деталі: під снігом видно власний колір */
vec3 capCol(vec3 b,vec2 p){ return uSn>.995?whiteCol(p):mix(b,whiteCol(p)*.9,snowK(p)); }
float glint(vec3 wp,vec3 V){ vec2 g=floor(wp.xz*45.); float r=h21(g); return step(.992,r)*pow(max(0.,sin(r*900.+dot(V,vec3(31.,17.,23.))*6.)),6.); }
vec3 bumpN(vec2 p,float s,float amp){ float e=.06; float a=fbm(p*s),b=fbm((p+vec2(e,0.))*s),c=fbm((p+vec2(0.,e))*s); return normalize(vec3((a-b)*amp/e,1.,(a-c)*amp/e)); }
`;
/** вітрина з глибиною: манекени, стелажі з товаром або столики з лампами. o — точка на склі, r — промінь усередину */
const SHOPFN = /* glsl */`
vec3 shopIn(vec3 o,vec3 r,float cw,float fh,float id,float ty,vec3 tint){
  vec3 bx=vec3(cw,fh,4.2); vec3 tt=(step(0.,r)*bx-o)/r; float t=min(tt.x,min(tt.y,tt.z)); vec3 h=o+r*t; float a1=fract(id*13.7),a2=fract(id*41.3);
  vec3 wc=ty<1.5?mix(vec3(.50,.44,.38),vec3(.30,.33,.36),step(.6,a1)):ty<2.5?mix(vec3(.36,.20,.11),vec3(.14,.22,.18),step(.55,a1)):vec3(.52,.56,.58);
  if(tt.z<=t+1e-4){ // задня стіна: полиці з товаром
    vec2 g=vec2(h.x/.30,h.y/.44); vec2 c=floor(g),f=fract(g); float q=h21(c+id*37.); vec3 pc=mix(vec3(.62,.55,.46),.45+.35*cos(6.283*(q+vec3(0.,.33,.67))),.55)*(.55+.6*fract(q*7.)); float it=step(.09,f.x)*step(f.x,.91)*step(.08,f.y)*step(f.y,.3+.55*h21(c+3.))*step(h.y,fh*.62)*step(.44,h.y)*step(.15,q); wc=mix(wc*(1.-.35*step(h.y,fh*.64)),pc,it*.9); wc*=1.-.55*step(f.y,.07)*step(h.y,fh*.64); }
  else if(tt.y<=t+1e-4){ if(r.y>0.){ vec2 q=abs(fract(h.xz/vec2(1.1,1.2))-.5); wc=vec3(.30)+vec3(5.)*smoothstep(.13,.07,length(q)); } else wc=ty<2.5?vec3(.22,.13,.08)*(.8+.4*step(.5,fract(h.x*2.7))):vec3(.30,.30,.31); }
  float dl=length(h-vec3(cw*.5,fh-.3,1.9)); vec3 e=tint*wc*(1.35/(1.+dl*dl*.40)+.07);
  float k=(ty<1.5?.75:1.1)/r.z; vec3 p=o+r*k; if(k<t){ // передній план
    if(ty<1.5){ float nn=max(1.,floor(cw/1.15)), s=floor(p.x/cw*nn); vec2 m=vec2(p.x-(s+.5)*cw/nn,p.y-.55); float fm=step(.5,h21(vec2(s,id*17.))); m.x=abs(m.x);
      float hd=length((m-vec2(0.,1.60))*vec2(1.,.80))-.085; float w=m.y>1.38?mix(.21,.05,smoothstep(1.38,1.50,m.y)):m.y>.95?mix(.145,.21,smoothstep(.95,1.3,m.y)):mix(fm>.5?.25:.17,.145,smoothstep(.45,.95,m.y)); float bd=max(m.x-w,max(m.y-1.52,.42-m.y)); float lg=max(abs(m.x-.075)-.052,max(m.y-.45,-m.y)); float arm=max(abs(m.x-.245+.10*(m.y-1.)*(m.y-1.))-.035,max(m.y-1.36,.78-m.y));
      vec3 cl=mix(vec3(.10,.10,.12),mix(vec3(.46,.12,.09),mix(vec3(.12,.20,.34),vec3(.52,.42,.28),step(.6,h21(vec2(s+7.,id)))),step(.35,h21(vec2(id,s+4.)))),step(.3,h21(vec2(s,id*91.)))); float lt=.55+.45*smoothstep(.2,1.7,m.y);
      if(hd<0.) e=tint*vec3(.55,.50,.45)*lt; else if(bd<0.||arm<0.) e=tint*cl*lt*(1.-.35*step(m.x,.012))*(.8+.2*smoothstep(.25,.0,m.x)); else if(lg<0.) e=tint*vec3(.045,.045,.055); else if(p.y<.55&&p.y>.0) e=tint*vec3(.24,.19,.15)*(.6+.5*step(.5,p.y)); }
    else if(ty<2.5){ vec2 m=vec2(mod(p.x+id*3.,1.45)-.72,p.y); if(abs(m.y-.80)<.025&&abs(m.x)<.36||abs(m.x)<.025&&m.y<.80||abs(m.y-.03)<.03&&abs(m.x)<.2||abs(abs(m.x)-.58)<.13&&abs(m.y-.48)<.025||abs(abs(m.x)-.69)<.02&&m.y<.95) e=vec3(.035,.02,.012); float b=length((m-vec2(0.,fh-1.25))*vec2(.8,1.)); e+=vec3(1.,.55,.2)*(.010/(b*b+.005)); if(abs(m.x)<.008&&m.y>fh-1.15) e=vec3(.01); if(abs(m.y-.89)<.05&&abs(abs(m.x)-.16)<.035) e=vec3(.5,.45,.38)*tint; }
    else { float q=h21(vec2(floor(p.x/.24),floor(p.y/.3)+id*50.)); if(p.y<.95){ e=tint*vec3(.20,.21,.22); if(fract(p.y/.3)<.8&&p.y>.1) e=tint*mix(vec3(.5),.45+.4*cos(6.283*(q+vec3(0.,.33,.67))),.5)*(.35+.4*q); } } }
  return e; }`;
const std = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, envMapIntensity: 0.55, ...o });

export function makeMaterials() {
  // ---------- місто: стіни, дахи, деталі — один матеріал ----------
  const city = patch(std({ vertexColors: true, side: THREE.DoubleSide }), {
    mains: true,
    key: 'city', lampGain: 1.0,
    vpars: 'attribute vec4 aA; attribute vec4 aB; varying vec4 vA; varying vec4 vB;', vert: 'vA=aA; vB=aB; if(position.y<.01&&abs(normal.y)<.5&&(aA.z>10.5||aA.z<.5)){ transformed.y-=1.2; vA.y-=1.2; }', // фундамент: стіна входить у схил
    fpars: `varying vec4 vA; varying vec4 vB; uniform sampler2D uSigns; uniform vec2 uClock; uniform float uDetail; vec3 cEm; float cR,cM; ${SNOWFN}${SHOPFN}`,
    color: /* glsl */`
    { float K=floor(vA.z+.5), sd=vA.w; vec3 base=pow(vColor.rgb,vec3(2.2)); if(uSn<.995&&vColor.r>.85&&vColor.b-vColor.r>.045) base=mix(vec3(.135,.135,.14),base,uSn*uSn); cEm=vec3(0.); cR=.93; cM=0.;
      vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); if(dot(N0,V3)>0.) N0=-N0;
      if(K>10.5){
        bool shop=K>19.5; float st=shop?K-20.:K-11.; vec2 uv=vA.xy; float L=vB.x,n=vB.y,fh=max(vB.z,.1),lv=vB.w,zk=0.; if(st>6.5){ zk=floor(lv*.01+.001); lv-=zk*100.; }
        float px=max(length(vec2(dFdx(uv.x),dFdy(uv.x))),length(vec2(dFdx(uv.y),dFdy(uv.y))))+1e-4;
        float fine=1.-smoothstep(.04,.22,px);
        float st2=fbm(uv*vec2(.55,.22)+sd*70.); base*=.72+.5*st2; base*=mix(1.,.86+.28*vn(uv*7.),fine);
        base*=mix(.5,1.,smoothstep(-.3,2.2,uv.y));
        float fi=floor(uv.y/fh), fy=uv.y-fi*fh; bool in0=n>.5&&fi>-.5&&fi<lv&&uv.y<fh*lv;
        float bs=vColor.a, cv=fract(bs*17.3); vec3 trim=min(base*1.35+.05,vec3(.78));
        if(st>.5&&st<1.5){
          if(uv.y<fh){ // перший поверх іншого кольору, з рустом і кам'яним цоколем
            vec3 gc=cv<.22?vec3(.42,.20,.16):cv<.40?vec3(.50,.36,.30):cv<.56?vec3(.44,.38,.30):cv<.68?vec3(.24,.24,.25):cv<.76?vec3(.22,.30,.25):base*.72; base=mix(base,gc*(.72+.5*st2),lv>1.5?.85:.0);
            float ry=uv.y/.42,rx=uv.x/.95+.5*mod(floor(ry),2.); vec2 rr=vec2(abs(fract(rx)-.5)*.95,abs(fract(ry)-.5)*.42); float jn=max(smoothstep(.185-px,.20,rr.y),fract(bs*29.)>.5?smoothstep(.45-px,.465,rr.x):0.); base*=1.-.42*jn*fine; base*=mix(1.,.90+.2*h21(vec2(floor(rx),floor(ry))),fine);
            float pl=1.-smoothstep(.55,.56+px,uv.y); base=mix(base,vec3(.17,.16,.155)*(.7+.6*h21(floor(vec2(uv.x/.7,uv.y/.28))))*(1.-.4*fine*step(.94,fract(uv.x/.7))),pl); }
          else {
            float e=min(uv.x,L-uv.x), al=step(.5,fract(uv.y/.84)); if(L>5.&&cv<.6){ float qw=al>.5?.62:.42; float q=1.-smoothstep(qw,qw+px,e); base=mix(base,trim,q*.75); base*=1.-.35*fine*q*(1.-smoothstep(.0,.025+px,min(abs(fract(uv.y/.42)-.5)*.42,.2)*step(0.,.5)+abs(abs(fract(uv.y/.42)-.5)-.5)*.42)); }
            float ty=uv.y-fh*lv; if(ty>0.){ base=mix(base,trim,.7); vec2 q=vec2((fract(uv.x/.62)-.5)*.62,ty-.52); base*=1.-.55*fine*step(abs(q.x),.09)*step(abs(q.y),.2); vec2 ov=vec2((fract(uv.x/(L/max(n,1.)))-.5)*(L/max(n,1.)),ty-.22); if(cv>.62&&lv>1.5) base=mix(base,vec3(.02,.022,.03),step(length(ov*vec2(1.,1.5)),.17)*fine); }
            else { float py=fract(uv.y/fh)*fh; base*=1.-.18*fine*(1.-smoothstep(.02,.03+px,abs(py-.06))); } }
        }
        if(n>.5&&st>1.5&&st<2.5){ float cw=L/max(n,1.); float sx=abs(fract(uv.x/cw+.5)-.5)*cw, sy=abs(fract(uv.y/fh+.5)-.5)*fh; base*=1.-.4*fine*(1.-smoothstep(.02,.03+px,min(sx,sy))); base*=.88+.24*h21(vec2(floor(uv.x/cw),fi)+sd*9.); }
        bool zl=false; vec3 zp=base; if(st>6.5){ // житлові комплекси: малюнок фасаду за номером комплексу
          float cw=L/max(n,1.),ci=floor(uv.x/cw),fx=(fract(uv.x/cw)-.5)*cw,ed=cw*.5-abs(fx),g=fi+floor(sd*7.),up=lv-1.-fi; vec3 w0=base; base*=1.-.25*fine*(1.-smoothstep(.02,.03+px,min(fy,fh-fy)));
          zl=mod(ci+floor(sd*5.),3.)>1.5; vec3 A=vec3(.5); float t=.72+.5*st2;
          if(zk<1.5){ float hb=2.+floor(1.6+1.5*sin(ci*.9+sd*20.)); if(fi<hb) base=vec3(.17,.18,.19)*t; else if(fi<hb+1.&&h21(vec2(ci,sd*31.))>.25) base=vec3(.30,.52,.05)*t; A=mix(vec3(.62,.64,.63),vec3(.30,.52,.05),step(.72,h21(vec2(ci,fi)+sd))); if(h21(vec2(ci+3.,fi)+sd*7.)>.955) base=vec3(.72,.50,.03)*t; }
          else if(zk<2.5){ A=vec3(.05,.058,.085); if(mod(ci+floor(sd*5.),3.)<.5) base=mix(base,vec3(.74)*t,step(abs(fx),cw*.5-.35)*step(cw*.12,abs(fx))); if(zl&&fi>.5) base=mix(base,vec3(.36,.03,.035)*t,1.-smoothstep(.13,.13+px,min(ed,min(fy-.02,fh-fy)))); }
          else if(zk<3.5){ float m=mod(ci+floor(sd*13.),7.); A=vec3(.70,.24,.03); base=m<3.?w0:m<5.?vec3(.24,.30,.38)*t:m<6.?A*t:vec3(.36,.37,.38)*t; A=m<4.?vec3(.24,.30,.38):vec3(.62); }
          else if(zk<4.5){ A=vec3(.17,.018,.035); float m=mod(ci+floor(sd*11.),5.); if(m<.5||up<.5) base=A*t; }
          else if(zk<5.5){ A=vec3(.68); vec2 bq=vec2(uv.x/.26+.5*mod(floor(uv.y/.085),2.),uv.y/.085); base*=mix(1.,.72+.5*h21(floor(bq)),fine); if(mod(ci+floor(sd*9.),4.)<.5) base=mix(base,vec3(.70)*t,step(cw*.36,abs(fx))); }
          else if(zk<6.5){ A=vec3(.68); float m=mod(ci+floor(sd*9.),6.); if(m<2.) base=mix(base,vec3(.70)*t,step(fh-.42,fy)); if(m>4.5) base=vec3(.20,.18,.30)*t; }
          else if(zk<7.5){ A=vec3(.34,.15,.09); if(mod(ci+floor(sd*9.),6.)<1.) base=A*t; if(up<.5) base=vec3(.50,.36,.25)*t; }
          else if(zk>12.5){ float m=mod(ci+floor(sd*13.),9.); base=vec3(.70,.71,.72)*t; if(m<4.) base=fi<lv*.55?vec3(.15,.16,.18)*t:vec3(.26,.27,.29)*t; if(m>7.5) base=vec3(.72,.27,.03)*t; A=m>5.5?vec3(.72,.27,.03):vec3(.24,.25,.27); }
          else if(zk>11.5){ float m=mod(ci+floor(sd*9.),8.); A=vec3(.05,.035,.02); base=vec3(.74,.73,.71)*t; if(m<1.) base=vec3(.62,.34,.03)*t; else if(m>5.) base=vec3(.20,.21,.24)*t; if(up<.5) base=vec3(.05,.045,.045)*t; }
          else if(zk>10.5){ float m=mod(ci+floor(sd*9.),6.); base=fi<3.5?vec3(.34,.15,.07)*t:vec3(.66,.47,.33)*t; if(m<1.) base=vec3(.03,.075,.085)*t; A=vec3(.52,.24,.12); if(up<.5) base=vec3(.70,.55,.42)*t; }
          else if(zk>9.5){ float pil=1.-smoothstep(.17,.17+px,ed); base=vec3(.045,.042,.042)*t; if(up<1.5){ float ay=(uv.y-(lv-2.)*fh)/(2.*fh); pil=max(pil,step(cw*.5*(1.-ay*ay),abs(fx)+.12)); } base=mix(base,vec3(.55,.51,.49)*t,pil); A=vec3(.20,.24,.26); }
          else if(zk>8.5){ float gy=mod(fi+1.,4.), vb=1.-smoothstep(.10,.10+px,ed); base=mod(ci+floor(sd*5.),2.)<.5?vec3(.115,.125,.075)*t:vec3(.045,.05,.045)*t; float hb=gy<.5?1.-smoothstep(.16,.16+px,fy):0.; base=mix(base,vec3(.50,.51,.44)*t,max(vb*step(.5,mod(ci,2.)),hb)); A=vec3(.05,.055,.05); if(up<.5) base=mix(base,vec3(.5,.51,.45)*t,step(fh-.5,fy)); }
          else { float q=fract(bs*7.3); A=q<.2?vec3(.42,.12,.06):q<.4?vec3(.16,.22,.30):q<.6?vec3(.22,.30,.14):q<.8?vec3(.52,.34,.10):vec3(.18,.17,.17); float m=mod(ci+floor(sd*9.),fract(bs*3.7)<.5?5.:8.); if(m<1.) base=A*t; else if(fract(bs*11.)<.4&&fi<2.) base=vec3(.22,.21,.20)*t; }
          if(fi<.5){ base=zk>3.5&&zk<4.5?vec3(.30,.12,.075)*(.8+.4*h21(vec2(floor(uv.x/.26+.5*mod(floor(uv.y/.085),2.)),floor(uv.y/.085)))):vec3(.13,.13,.135)*t; }
          if(zl&&fi>.5){ zp=A*t; } }
        if(in0){
          float cw=L/n, ci=floor(uv.x/cw), fx=(fract(uv.x/cw)-.5)*cw;
          vec2 ws=vec2(min(1.05,cw*.42),fh*.55); float sill=fh*.27, pl=.40; vec3 warm=vec3(1.,.56,.22); bool arch=false, stair=false;
          float id=h21(vec2(ci*1.7+fi*17.3,sd*91.7+fi)), id2=fract(id*57.31);
          if(st>.5&&st<1.5){ ws=vec2(min(1.15,cw*.44),fh*.6); sill=fh*.2; arch=fi>.5&&fract(bs*7.7)>.62; pl=.42; }
          else if(st>1.5&&st<2.5){ ws=vec2(cw*.56,fh*.52); sill=fh*.3; pl=.48; float m=mod(ci+floor(sd*7.),4.);
            if(m>2.5&&fi>.5){ ws=vec2(cw*.86,fh*.5); sill=fh*.42; float pr=step(fy,fh*.4)*step(.12,fy); base=mix(base,base*(.7+.6*h21(vec2(ci,fi)))*vec3(1.,.97,.92),pr); base*=1.-.6*step(fy,.12); }
            if(mod(ci+floor(sd*11.),9.)<.5){ stair=true; float yy=uv.y+fh*.5; fi=floor(yy/fh); fy=yy-fi*fh; ws=vec2(cw*.34,fh*.42); sill=fh*.3; id=h21(vec2(ci,fi))*.4; warm=vec3(1.,.78,.42); } }
          else if(st>2.5&&st<3.5){ ws=vec2(cw*.93,fh*.82); sill=fh*.1; pl=.3; id=h21(vec2(floor(ci/3.)+sd*9.,fi*3.1)); warm=vec3(.95,.82,.62); }
          else if(st>3.5&&st<4.5){ ws=vec2(1.,fh*.52); sill=fh*.26; arch=true; pl=.85; warm=vec3(1.,.55,.18); }
          else if(st>6.5){ pl=.46; if(fi<.5){ ws=vec2(cw*.80,fh*.70); sill=fh*.08; pl=.7; id=h21(vec2(floor(ci/2.)+sd*9.,1.)); warm=vec3(1.,.80,.55); } else if(zl){ ws=vec2(cw*.86,fh*.52); sill=fh*.40; float pr=step(fy,fh*.38)*step(.10,fy)*step(abs(fx),cw*.45)*(zk>1.5&&zk<2.5?step(.13,fy)*step(abs(fx),cw*.5-.13):1.); base=mix(base,zp,pr); base*=1.-.6*step(fy,.10); base*=1.-.5*fine*step(cw*.43,abs(fx))*step(abs(fx),cw*.45); } else { ws=vec2(min(1.7,cw*.5),fh*.52); sill=fh*.30; } if(fi>.5&&zk>8.5&&(zk>10.5&&zk<11.5&&mod(ci+floor(sd*9.),6.)<1.||zk>11.5&&zk<12.5&&mod(ci+floor(sd*9.),8.)>5.||zk>9.5&&zk<10.5)){ ws=zk<10.5?vec2(cw-.5,fh*.74):vec2(cw*.97,fh*.93); sill=zk<10.5?fh*.2:fh*.035; } }
          else if(st>5.5){ ws=vec2(cw*.5,fh*.25); sill=fh*.6; pl=.1; }
          bool sh=shop&&fi<.5, dr=false; float sty=1.+floor(fract(sd*43.)*2.999); vec3 frm=vec3(.02,.021,.024); if(sh){ dr=mod(ci+floor(sd*5.),3.)<.5&&cw>1.5; ws=dr?vec2(1.15,2.55):vec2(min(cw*.80,3.2),min(fh-1.35,2.55)); sill=dr?.10:.55; pl=.86; id=h21(vec2(floor(ci/3.),sd*31.))*.95; warm=sty<1.5?vec3(1.,.90,.76):sty<2.5?vec3(1.,.66,.36):vec3(.88,.95,1.); arch=false; float fq=fract(sd*23.); frm=fq<.35?vec3(.02,.021,.024):fq<.55?vec3(.16,.075,.035):fq<.7?vec3(.02,.06,.045):fq<.85?vec3(.42,.42,.41):vec3(.10,.025,.02); if(uv.y<fh-.72&&uv.y>.02){ base=mix(base,frm*1.5,1.-smoothstep(ws.x*.5+.13,ws.x*.5+.13+px,abs(fx))); } }
          else if(st>.5&&st<1.5&&fi<.5&&n>1.5&&abs(ci-floor(n*.5))<.5&&L>6.){ dr=true; ws=vec2(1.45,2.75); sill=.06; arch=cv>.45; pl=0.; }
          vec2 c=vec2(fx,fy-sill-ws.y*.5), hs=ws*.5;
          float d=max(abs(c.x)-hs.x,abs(c.y)-hs.y);
          if(arch){ float r=hs.x; vec2 q=c-vec2(0.,hs.y-r*.6); if(q.y>0.) d=max(length(q*vec2(1.,1.65))-r,abs(c.x)-hs.x); }
          float win=1.-smoothstep(-.6*px,.6*px,d);
          if(st>.5&&st<1.5||st>3.5&&st<4.5||st>4.5&&st<5.5){ float fr=(1.-smoothstep(.13,.13+px,d))*(1.-win); base=mix(base,min(base*1.5+.06,vec3(.8)),fr*.75); base*=1.-.35*fine*(1.-smoothstep(.0,.09,abs(d-.17)))*step(0.,d); }
          float sl=step(-hs.y-.13,c.y)*step(c.y,-hs.y+.02)*step(abs(c.x),hs.x+.1); base=mix(base,vec3(.72,.78,.92),sl*fine*step(.5,1.-step(3.5,st)*step(st,4.5)));
          if(win>.003){
            vec2 m2=c/hs; float mu=st>2.5&&st<3.5?0.:max(1.-smoothstep(.03,.03+px,abs(c.x)),1.-smoothstep(.03,.03+px,abs(c.y-hs.y*.42))); if(sh) mu=1.-smoothstep(.03,.03+px,abs(abs(c.x)-hs.x*.33)); mu=max(mu,smoothstep(-.09-px,-.06,d)); mu*=fine;
            /* новорічна хвиля будить вікна */ if(uNY.w>0.) pl=mix(pl,.80,smoothstep(0.,-60.,length(vWP.xz-uNY.xy)-uNY.z)*min(1.,uNY.w*1.9)); float lit=step(id,pl); vec3 e=vec3(0.);
            if(lit>.5){
              vec3 tint=mix(warm,mix(vec3(1.,.72,.42),vec3(.62,.74,1.),step(.9,id2)),sh||st>2.5?0.:step(.6,id2)); float br=.45+.9*fract(id*91.7);
              if(sh&&uDetail>.5&&px<.12){ vec3 T=vec3(-N0.z,0.,N0.x); vec3 r=vec3(dot(V3,T),V3.y,-dot(V3,N0)); r+=step(abs(r),vec3(1e-4))*1e-4; e=mix(warm*.6,shopIn(vec3(fx+cw*.5,fy,0.),r,cw,fh,fract(id*7.),sty,warm),1.-smoothstep(.05,.12,px)); } else if(sh){ vec2 g=vec2(fx/.45,fy/.5); float gd=h21(floor(g)+id*9.), it=step(.22,fract(g.y))*step(.12,fract(g.x))*step(fy,fh*.55)*step(.35,gd); e=warm*mix(.16,.62,smoothstep(.2,fh*.85,fy)); e=mix(e,warm*(.50+.20*cos(6.283*(gd*3.+vec3(0.,.33,.67))))*.55,it*.75); } else if(fine>.02&&uDetail>.5){
                vec3 T=vec3(-N0.z,0.,N0.x); vec3 r=vec3(dot(V3,T),V3.y,-dot(V3,N0)); r+=step(abs(r),vec3(1e-4))*1e-4; float dep=sh?4.5:3.2;
                vec3 o=vec3(fx+cw*.5,fy,0.); vec3 bx=vec3(cw,fh,dep); vec3 tt=(step(0.,r)*bx-o)/r; float t=min(tt.x,min(tt.y,tt.z)); vec3 h=o+r*t;
                float back=step(tt.z,t+1e-4), ceil_=step(tt.y,t+1e-4)*step(0.,r.y), flo=step(tt.y,t+1e-4)*step(r.y,0.);
                vec3 wc=mix(vec3(.75,.62,.5),vec3(.55,.62,.6),fract(id*33.)); wc=mix(wc,vec3(.9),ceil_); wc=mix(wc,vec3(.28,.18,.12),flo);
                if(back>.5){ float pic=step(abs(h.x-cw*(.3+.4*id2)),.35)*step(abs(h.y-1.65),.25); wc=mix(wc,wc*vec3(.35,.4,.5),pic); wc*=1.-.65*step(h.y,.9)*step(.35,fract(h.x*.7+id*5.)); if(sh) wc*=.55+.6*step(.12,fract(h.y/.55))*h21(floor(vec2(h.x*5.,h.y/.55))); }
                vec3 lp=vec3(cw*.5,fh-.45,dep*.5); float dl=length(h-lp); float lm=1.7/(1.+dl*dl*.75)+.12;
                e=tint*wc*lm*2.2; 
                float cu=sh?0.:step(.35,id2)*smoothstep(.42,.5,abs(m2.x)+.08*sin(c.x*40.)*.3); e=mix(e,tint*vec3(.85,.7,.58)*(.5+.25*sin(c.x*42.))*.75,cu*.85);
                e=mix(tint*.62,e,fine);
              } else e=tint*.62;
              e*=sh?.62+.3*br:br*.85;
              if(stair) e*=.75; 
            }
            vec3 gl=vec3(.012,.016,.026);
            vec3 fc=vec3(.42,.40,.37)*(st>1.5&&st<3.5?.5:1.);
            if(sh){ fc=frm; mu=max(smoothstep(-.10-px,-.07,d),1.-smoothstep(.028,.028+px,abs(c.y-hs.y*.52))); if(!dr) mu=max(mu,1.-smoothstep(.025,.025+px,abs(abs(c.x)-hs.x*.36))); else mu=max(mu,step(abs(c.y+hs.y*.0),.035)); mu*=mix(.6,1.,fine); if(dr&&length(vec2(c.x-hs.x*.6,(c.y+.2)*.25))<.05) fc=vec3(.5); }
            else if(dr){ // дерев'яні двері: стулки, фільонки, світло над входом
              float tr=step(hs.y*.48,c.y); vec2 pn=vec2(abs(abs(c.x)-hs.x*.48),abs(fract((c.y+hs.y)/.82)-.5)*.82); float in_=step(pn.x,hs.x*.33)*step(pn.y,.30); vec3 wd=cv<.5?vec3(.13,.055,.025):cv<.75?vec3(.045,.075,.06):vec3(.07,.045,.035); fc=wd*(.75+.5*vn(vec2(c.x*26.,c.y*2.)))*(1.-.35*in_*fine)*(1.-.8*(1.-smoothstep(.008,.012+px,abs(c.x)))); mu=tr>.5?smoothstep(-.10-px,-.07,d):1.; e=vec3(1.,.62,.30)*.75*tr; }
            base=mix(base,mix(gl,fc,(sh||dr)?mu:mu*.8),win); cEm+=e*win*(1.-mu); cR=mix(cR,mix(.09,.7,mu),win); 
          }
        }
        // архітектурне підсвічування знизу
        if(n>.5&&(st>.5&&st<1.5&&fract(sd*37.)>.45||st>3.5&&st<4.5)){ float cw=L/max(n,1.); float bx=abs(fract(uv.x/cw+.5)-.5)*cw; float up=exp(-bx*bx*3.)*exp(-uv.y*.24)*smoothstep(.1,1.2,uv.y); cEm+=base*vec3(1.,.52,.2)*up*1.0; }
        base=mix(base,vec3(.7,.76,.9),smoothstep(.45,.1,uv.y+vn(uv*2.)*.3)*.8*uSn);
      } else if(K<.5){ // стіна визначного місця з архітектурною підсвіткою: vB = колір світла + згасання вгору
        float fo=.52+.30*dot(N0,normalize(vec3(.55,.25,.75)))+.22*abs(N0.x); base*=.88+.2*vn(vWP.xz*1.7+vWP.y*1.3); if(N0.y>.5) base=capCol(base*.7,vWP.xz);
        cEm=base*vB.rgb*sd*fo*mix(1.,exp(-vA.y*vB.w),step(abs(N0.y),.5))*(N0.y>.5?.25:1.)*1.05; }
      else if(K<1.5){ // вікно: vB = ширина, висота, поділ
        vec2 uv=vA.xy; float w=vB.x,h=vB.y,my=abs(vB.w); float px=max(fwidth(uv.x),fwidth(uv.y))+1e-4, fine=1.-smoothstep(.10,.45,px); float bd=min(min(uv.x,w-uv.x),min(uv.y,h-uv.y));
        if(vB.w<0.){ vec2 q=vec2(uv.x-w*.5,uv.y-(h-w*.5)); if(q.y>0.){ bd=w*.5-length(q); if(bd<0.) discard; } }
        float mu=1.-smoothstep(.07,.07+px,bd); vec2 g=abs(fract(uv/vec2(w,h)*vec2(vB.z,my)+.5)-.5)*vec2(w/vB.z,h/my); mu=max(mu,(1.-smoothstep(.028,.028+px,min(g.x,g.y)))*fine);
        float mode=floor(sd), r=fract(sd), lit=mode>.5?1.:step(fract(r*7.31),.46); vec3 tint=mode>1.5?vec3(.92,.96,1.):mix(vec3(1.,.60,.26),vec3(1.,.80,.52),step(.6,fract(r*13.7))); if(mode<.5&&fract(r*31.7)>.9) tint=vec3(.6,.75,1.);
        float br=(mode>.5?.85:.40+.6*fract(r*91.3)); vec2 q=uv/vec2(w,h); float cu=mode>.5?0.:smoothstep(.26,.36,abs(q.x-.5)+.03*sin(uv.x*38.)*fine)*step(.4,fract(r*5.1)); vec3 e=tint*br*(.42+.62*q.y)*(.72+.5*vn(uv*1.6+r*60.)); if(mode>.5) e*=.75+.45*step(.5,vn(vec2(uv.x*2.6,floor(uv.y*1.7))+r*40.)); e=mix(e,tint*br*vec3(.5,.42,.36),cu);
        cEm=e*lit*(1.-mu)+base*mu*.12; base=mix(vec3(.012,.016,.026),base*.8,mu); cR=mix(.08,.6,mu); }
      else if(K<2.5){ vec2 uv=vA.xy; if(sd<.5){ // мурал «Надії»: стрічки, що закручуються
          float f=fbm(uv*.045+3.)*2.; float a=uv.x*.075+uv.y*.11+f*3.2; vec3 c=mix(vec3(.10,.28,.58),vec3(.32,.55,.80),.5+.5*sin(a*1.7)); float b1=smoothstep(.80,.86,sin(a*2.1)),b2=smoothstep(.86,.91,sin(a*2.1+1.1)),b3=smoothstep(.88,.93,sin(a*2.1-1.2)),b4=smoothstep(.9,.94,sin(uv.x*.12-uv.y*.16+f*2.4)); c=mix(c,vec3(.95,.62,.10),b1); c=mix(c,vec3(.80,.16,.14),b2); c=mix(c,vec3(.92,.90,.84),b3); c=mix(c,vec3(.12,.42,.38),b4*.8); base=c*(.85+.2*vn(uv*2.)); cEm=base*vB.rgb*.34; }
        else { vec2 g=uv*vec2(.8,.75); float n1=vn(g),n2=vn(g*2.2+7.); float fig=smoothstep(.35,.65,abs(sin(uv.x*1.9+n1*5.))*.6+n2*.6); float rel=fig-smoothstep(.35,.65,abs(sin((uv.x+.16)*1.9+vn(g+vec2(.13,.1))*5.))*.6+vn(g*2.2+7.3)*.6); base*=.62+.5*fig; cEm=base*vB.rgb*(.42+rel*.9); } }
      else if(K<3.5){ base*=.8+.3*vn(vWP.xz*3.+vWP.y*2.); if(N0.y>.5) base=capCol(base*.7,vWP.xz); }
      else if(K<4.5){ vec2 uv=vA.xy; float id=sd; vec2 cell=vec2(mod(id,3.),floor(id/3.)); vec4 t=texture2D(uSigns,(cell+vec2(uv.x,uv.y))/vec2(3.,20.)); float fl=id>23.5?1.:1.-.7*step(.97,h21(vec2(floor(uTime*11.),id)))*step(17.5,mod(id*7.,20.)); if(id>23.5&&dot(vB.gba,vec3(1.))<.001&&(t.r<.04||!gl_FrontFacing)) discard; cEm=mix(base*.05*step(id,23.5)+vB.gba,mix(base,vec3(1.),.25)*1.9*fl,t.r); base=vec3(.03); cR=.4; }
      else if(K<5.5){ cM=1.; cR=.24; base=vec3(1.,.62,.2); base=mix(base,vec3(.75,.8,.9),smoothstep(.72,.95,N0.y)*.8*uSn); cM*=1.-smoothstep(.72,.95,N0.y)*uSn; cEm=vec3(1.,.5,.15)*.05; }
      else if(K<6.5){ cM=.4; cR=.45; base=mix(base,vec3(.7,.76,.9),smoothstep(.6,.9,N0.y)*.85*uSn); }
      else if(K<7.5){ vec2 uv=vA.xy; float px=fwidth(uv.x)+1e-4; float lk=exp2(min(6.,max(0.,ceil(log2(px/.03))))), b=abs(fract(uv.x/(.14*lk))-.5)*.14/(1.+.6*step(1.5,lk)); float rail=max(step(.86,uv.y),step(uv.y,.05)); float curl=smoothstep(.03,.0,abs(length(vec2(fract(uv.x/.56)-.5,(uv.y-.5)/.56))-.36)*.56-.004); if(px>.05) curl=0.; if(max(max(step(b,.014),rail),curl)<.5) discard; cM=.6; cR=.5; base=uv.y>.9&&uSn>.5?vec3(.6,.66,.8):vec3(.02); }
      else if(K<8.5){ float f=fbm(vWP.xz*.32+sd*40.)+.18*vA.y*.1; float sn=smoothstep(.30,.42,f); float px=fwidth(vA.y); float tl=.72+.28*smoothstep(0.,.3,fract(vA.y/.32))*(1.-smoothstep(.1,.3,px))+.0; base*=tl; base=mix(base*.8,whiteCol(vWP.xz),sn*(uSn>.995?1.:snowK(vWP.xz))); }
      else if(K<9.5){ base=capCol(vec3(.095,.095,.10)*(.7+.6*fbm(vWP.xz*.6)),vWP.xz); }
      else { vec2 p=(vA.xy-.5)*2.; float r=length(p); if(r>1.) discard; float a=atan(p.x,p.y); float tk=step(.8,r)*step(r,.93)*step(abs(fract(a/6.2832*12.+.5)-.5),.09); float hh=0.; 
        for(int i=0;i<2;i++){ float an=i==0?uClock.x:uClock.y; vec2 d=vec2(sin(an),cos(an)); float al=dot(p,d), pe=abs(p.x*d.y-p.y*d.x); hh=max(hh,step(-.1,al)*step(al,i==0?.5:.76)*step(pe,i==0?.06:.035)); }
        cEm=vec3(1.,.82,.5)*1.7*(1.-max(tk,hh)); base=vec3(.02); }
      diffuseColor.rgb=base; }`,
    rough: 'roughnessFactor=cR;', normal: '', emissive: 'totalEmissiveRadiance+=cEm*(vA.z>3.5&&vA.z<4.5?.45+.55*uNight:uNight); ',
    uniforms: { uClock: CLOCK },
  });
  const cityOBC = city.onBeforeCompile; city.onBeforeCompile = (s, r) => { cityOBC(s, r); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=cM;'); };

  // ---------- сніг ----------
  const snowN = 'if(uDetail>.5&&VD<90.){ vec3 bn=bumpN(vWP.xz,.9,.32*(1.-VD/90.)); vec3 wn=inverseTransformDirection(normal,viewMatrix); normal=normalize((viewMatrix*vec4(normalize(vec3(wn.xz+bn.xz,wn.y).xzy),0.)).xyz); }';
  const ground = patch(std(), { key: 'ground', fpars: SNOWFN + 'uniform float uDetail;', color: 'diffuseColor.rgb=snowCol(vWP.xz)*(.86+.2*fbm(vWP.xz*.03));', normal: snowN, emissive: 'totalEmissiveRadiance+=vec3(.9,.95,1.)*uSn*uSn*glint(vWP,V3)*(lampIrr(vWP,vec3(0.,1.,0.))*1.6+.05)*(1.-smoothstep(12.,45.,VD));' });
  const berm = patch(std({ side: THREE.DoubleSide }), { key: 'berm', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK; transformed.y*=mix(.18,1.,smoothstep(.15,.95,uSn));', fpars: SNOWFN + 'uniform float uDetail; varying float vK;',
    color: 'float dirt=smoothstep(.62,.0,vK)*(.35+.65*fbm(vWP.xz*2.5)); diffuseColor.rgb=mix(snowCol(vWP.xz),vec3(.16,.15,.15),dirt*.75);', normal: snowN });
  // ---------- тротуари / бруківка ----------
  const side = patch(std(), { key: 'side', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: SNOWFN + REFL + 'varying float vK; uniform float uDetail; float sSn;',
    color: `vec2 q=vWP.xz; float a=.6; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; vec2 sz=mix(vec2(.42,.21),vec2(.16,.16),vK); vec2 g=q/sz; g.x+=.5*mod(floor(g.y),2.); vec2 f=abs(fract(g)-.5); float px=fwidth(g.y); float gr=smoothstep(.40,.47,max(f.x,f.y))*(1.-smoothstep(.15,.7,px));
      vec3 st=mix(vec3(.13,.125,.12),vec3(.17,.12,.105),vK)*(.75+.5*h21(floor(g))*(1.-smoothstep(.2,.9,px))+.15)*(1.-gr*.55);
      float t=fbm(vWP.xz*.42); sSn=smoothstep(0.,.8,uSn)*smoothstep(.36+.1*vK,.62+.08*vK,t+.10*vn(vWP.xz*6.)); sSn=max(sSn,uSn*gr*.55*(1.-smoothstep(.1,.5,px))); diffuseColor.rgb=mix(st,snowCol(vWP.xz)*.92,sSn*.9);`,
    rough: 'roughnessFactor=mix(.45+.3*(1.-min(uWt,1.)),.95,sSn);',
    end: 'if(uReflOn>.5&&VD<120.){ float F=.03+.6*pow(1.-max(-V3.y,0.),5.); outgoingLight+=reflAt(vWP,vec2(vn(vWP.xz*9.)-.5)*.012,.8)*F*(1.-sSn)*.7*(1.-VD/120.); }' });
  // ---------- мокрий асфальт ----------
  const road = patch(std({ envMapIntensity: .25 }), { key: 'road', fpars: SNOWFN + REFL + 'float wet; float dust; vec3 rN; uniform float uDetail; float hg(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float gr(vec2 p){ p=mat2(.8,.6,-.6,.8)*p; vec2 i=mod(floor(p),4096.),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hg(i),hg(i+vec2(1,0)),f.x),mix(hg(i+vec2(0,1)),hg(i+vec2(1,1)),f.x),f.y); }' /* зерно без сітки: точний хеш і поворот */,
    color: `float big=fbm(vWP.xz*.055), md=fbm(vWP.xz*.5+3.); float nr=1.-smoothstep(6.,38.,VD);
      wet=min(1.,smoothstep(.40,.66,big*.65+md*.42)*min(uWt,1.)+max(0.,uWt-1.)*smoothstep(.25,.5,big*.5+md*.5)); float gn=mix(.5,gr(vWP.xz*38.),nr)+mix(0.,gr(vWP.zx*83.)-.5,nr*.6);
      vec3 as=vec3(.040,.042,.050)*(.62+.75*gn)*(.8+.4*md); float cr=1.-smoothstep(.0,.018,abs(vn(vWP.xz*.8+7.)-.5)); as*=1.-.5*cr*nr;
      as*=mix(1.,.5,wet); dust=smoothstep(.52,.80,fbm(vWP.xz*vec2(.35,.22)+40.)+.12*vn(vWP.xz*5.))*.42*min(uRs,1.); if(uRs>1.) dust=mix(dust,.93,clamp((uRs-1.)*(.55+1.1*fbm(vWP.xz*.35+9.)),0.,1.)); diffuseColor.rgb=mix(as,whiteCol(vWP.xz)*.8,dust);`,
    rough: 'roughnessFactor=mix(.85,.32,wet);',
    end: `{ vec2 dn=vec2(vn(vWP.xz*13.)-.5,vn(vWP.xz*13.+50.)-.5)*mix(.028,.006,wet)/(1.+VD*.05); float F=.035+.965*pow(1.-max(-V3.y,0.),4.2); F*=mix(.42,.95,wet)*(1.-dust*1.4);
      if(uReflOn>.5) outgoingLight=mix(outgoingLight,reflAt(vWP,dn,mix(.95,.3,wet)),clamp(F*.62,0.,.8)); else outgoingLight+=skyBase(normalize(reflect(V3,vec3(0.,1.,0.))+vec3(0.,.12,0.)))*F*.55; outgoingLight=min(outgoingLight,vec3(2.2)); }` });
  // ---------- лід озера ----------
  const ice = patch(std({ envMapIntensity: .4 }), { key: 'ice', fpars: SNOWFN + REFL + 'float iS;',
    color: `float a=fbm(vWP.xz*.045+2.); iS=uSn*uSn*smoothstep(.44,.62,a+.12*vn(vWP.xz*.9)); float c1=abs(fbm(vWP.xz*.12)-.5),c2=abs(fbm(vWP.xz*.31+9.)-.5); float cr=(1.-smoothstep(0.,.006,c1))+(1.-smoothstep(0.,.008,c2))*.6;
      vec3 ic=mix(vec3(.03,.07,.12),vec3(.07,.14,.20),fbm(vWP.xz*.4)); ic+=vec3(.25,.33,.4)*cr*(1.-smoothstep(30.,140.,VD))*uSn; ic=mix(vec3(.022,.036,.034),ic,uSn*uSn); diffuseColor.rgb=mix(ic,whiteCol(vWP.xz),iS*.92);`,
    rough: 'roughnessFactor=mix(.16,.95,iS);',
    end: '{ float F=(.06+.94*pow(1.-max(-V3.y,0.),4.))*(1.-iS); vec2 wv=uSn>.5?vec2(0.):vec2(vn(vWP.xz*.9+uTime*vec2(.5,.3))-.5,vn(vWP.xz*1.1+7.-uTime*vec2(.35,.45))-.5)+.5*vec2(vn(vWP.xz*3.1+uTime*.8)-.5,vn(vWP.xz*3.3-uTime*.7)-.5); if(uReflOn>.5) outgoingLight=mix(outgoingLight,reflAt(vWP,vec2(vn(vWP.xz*3.)-.5)*.008+wv*.05,.35),F*.85); else outgoingLight+=skyBase(normalize(reflect(V3,normalize(vec3(wv.x*.16,1.,wv.y*.16)))))*F*.8; }' });
  // ---------- річка: темна течія, крига біля берегів ----------
  const river = patch(std({ envMapIntensity: .3 }), { key: 'river', fpars: SNOWFN + 'float iS; vec2 rp;',
    color: `rp=vWP.xz*.55+vec2(uTime*.32,uTime*.21); iS=smoothstep(.50,.60,fbm(vWP.xz*.11+4.)+.10*vn(vWP.xz*1.1))*uSn*uSn; diffuseColor.rgb=mix(vec3(.018,.028,.036),whiteCol(vWP.xz)*.9,iS);`,
    rough: 'roughnessFactor=mix(.12,.95,iS);',
    end: '{ vec2 a1=rp*1.3,a2=mat2(.8,.6,-.6,.8)*rp*2.9+uTime*.25; vec2 n=(vec2(vn(a1)-vn(a1+vec2(.6,0.)),vn(a1+7.)-vn(a1+vec2(7.,7.6)))*.5+vec2(vn(a2)-vn(a2+vec2(.6,0.)),vn(a2+3.)-vn(a2+vec2(3.,3.6)))*.35)*.55*(1.-smoothstep(30.,160.,VD)); vec3 r=reflect(V3,normalize(vec3(n.x,1.,n.y))); float F=.05+.95*pow(1.-max(-V3.y,0.),4.); outgoingLight+=(skyBase(normalize(vec3(r.x,abs(r.y),r.z)))+lampAt(vWP+vec3(r.x,0.,r.z)*6.,vec3(0.)).rgb*.35)*F*(1.-iS); }' });
  // ---------- розмітка, колії, снігова каша ----------
  const ribbon = patch(std({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), {
    key: 'ribbon', vpars: 'attribute vec4 aA; attribute vec4 aB; varying vec4 vA; varying vec4 vB;', vert: 'vA=aA; vB=aB;', fpars: SNOWFN + 'varying vec4 vA; varying vec4 vB; float rS;',
    color: /* glsl */`
    { float x=vA.x,y=vA.y,hw=vA.z,cl=floor(vA.w+.5),ln=vB.x,one=vB.y; float px=fwidth(x)+1e-4,py=fwidth(y)+1e-4; float A=0.; vec3 c=vec3(.62,.64,.68); rS=0.;
      if(cl>6.5){ float s=smoothstep(.27-px,.27+px,abs(fract(x)-.5)); A=s*(.55+.4*smoothstep(.3,.6,fbm(vWP.xz*1.7))); A*=1.-.8*clamp(uRs-1.,0.,1.); }
      else if(cl>5.5){ float r=1.-smoothstep(.04,.05+px,abs(abs(x)-.76)); float sl=step(fract(y/.62),.4)*step(abs(x),1.25); vec3 sn=snowCol(vWP.xz); c=mix(mix(sn*.9,vec3(.10,.08,.07),sl*.45),vec3(.30,.31,.34),r); A=.95*smoothstep(1.5,1.2,abs(x)); }
      else {
        float wear=.35+.65*smoothstep(.28,.55,fbm(vWP.xz*1.1)); float fd=min(smoothstep(0.,2.5,vB.z),smoothstep(0.,2.5,vB.w)); float m=0.;
        #define LINE(a,w) (1.-smoothstep(w,w+px,abs(a)))
        float dash=smoothstep(0.,py,fract(y/8.)*8.)*(1.-smoothstep(3.,3.+py,fract(y/8.)*8.));
        float L=max(ln,one>.5?1.:2.); float lw=(2.*hw-.8)/L;
        if(cl<2.5){ if(one<.5){ if(L>3.5) m=max(m,max(LINE(x-.14,.06),LINE(x+.14,.06))); else m=max(m,LINE(x,.07)*dash); }
          float k=floor((x+hw-.4)/lw+.5); float lx=x+hw-.4-k*lw; if(k>.5&&k<L-.5&&(one>.5||abs(k-L*.5)>.25)) m=max(m,LINE(lx,.06)*dash);
          if(cl<1.5) m=max(m,LINE(abs(x)-hw+.55,.07)*.8); }
        A=m*wear*.85*fd;
        // колії: чисто під колесами, каша між ними та біля бордюру
        float lc=cl>2.5?(one>.5?hw*2.:hw):lw; float lp=(fract((x+hw)/lc)-.5)*lc; float wob=(fbm(vec2(y*.06,cl*3.))-.5)*.7; float tr=smoothstep(.25,.62,abs(abs(lp+wob)-.8)); 
        float nz=fbm(vec2(x*1.4,y*.35)+3.),nz2=vn(vWP.xz*5.); float amt=cl<1.5?.30:cl<2.5?.42:cl<3.5?.72:cl<4.5?.95:.5;
        float s=tr*smoothstep(.62-amt*.42,.95-amt*.35,nz+.14*nz2); s=max(s,smoothstep(hw-1.25,hw-.1,abs(x)+(nz-.5)*1.5+(nz2-.5)*.4)); s*=fd*min(uRs,1.); m*=1.-.85*clamp(uRs-1.,0.,1.); A*=1.-.85*clamp(uRs-1.,0.,1.);
        vec3 sn=mix(vec3(.30,.30,.33),whiteCol(vWP.xz)*.93,smoothstep(.2,.9,s)*.75+.1*nz2); c=mix(c,sn,smoothstep(A-.1,A+.35,s)); A=max(A,s*.93); rS=s; }
      diffuseColor=vec4(c,A); if(A<.012) discard; }`,
    rough: 'roughnessFactor=mix(.6,.95,rS);', end: 'outgoingLight=min(outgoingLight,vec3(2.2));' });
  return { city, ground, berm, side, road, ice, river, ribbon };
}
const CLOCK = { value: new THREE.Vector2() };
export function tickClock() { const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60; CLOCK.value.set((d.getHours() % 12 + m / 60) / 12 * Math.PI * 2, m / 60 * Math.PI * 2); }

const WORDS = ['КАВА', 'АПТЕКА', 'КНИГАРНЯ', 'ПЕКАРНЯ', 'КВІТИ', 'БУЛЬБАШ', 'СТАНИСЛАВІВ', 'ПРОДУКТИ', 'ЦУКЕРНЯ', 'ПЕРУКАРНЯ', 'ВАРЕНИЧНА', 'ОПТИКА', 'ВЗУТТЯ', 'ГАЛЕРЕЯ', 'РЕСТОРАН', 'СИР І ВИНО', 'ПІЦА', 'БРАМА', 'ШИНОМОНТАЖ', 'МОДА', 'КАРПАТИ', 'БУРГЕРИ', 'ГОДИННИКИ', 'ДРИФТ-БАР',
  // мережі та визначні місця (номери — у landmarks.ts)
  'АТБ', 'СІЛЬПО', 'РУКАВИЧКА', 'БЛИЗЕНЬКО', 'ТАВРІЯ В', 'СІМ23', 'THRASH!', 'EUROSPAR', 'METRO', 'ЕПІЦЕНТР', 'ВЕЛМАРТ', 'PANORAMA PLAZA', 'ГОТЕЛЬ НАДІЯ', 'РЕСТОРАН', 'НАДІЯ', 'NADIYA PALACE', 'ТЕАТР', 'ІМЕНІ ІВАНА ФРАНКА', 'РИНОК', 'ІВАНО-ФРАНКІВСЬК', 'МЕДИЧНИЙ УНІВЕРСИТЕТ', '1894', 'ЦЕНТРАЛЬНИЙ РИНОК', 'VELES MALL', 'TORBA', 'ЛЮМ’ЄР', 'МАРКЕТ'];
export function signTexture() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 2560; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#f00'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const F = ['700 84px "Helvetica Neue",Arial', 'italic 700 84px Georgia,serif', '800 78px "Arial Black",Arial', '600 84px "Trebuchet MS",Arial'];
  WORDS.forEach((w, i) => { const x = i % 3, y = i / 3 | 0; g.save(); g.translate(x * 512 + 256, 2560 - (y * 128 + 64)); g.font = i < 24 ? F[i % 4] : i === 38 || i === 39 ? 'italic 700 96px "Trebuchet MS",Arial' : '800 104px "Avenir Next","Helvetica Neue",Arial'; const m = g.measureText(w).width; g.scale(i < 24 ? Math.min(1, 470 / m) : Math.max(.3, Math.min(1.35, 496 / m)), 1); g.fillText(w, 0, 6); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; U.uSigns.value = t; return t;
}
