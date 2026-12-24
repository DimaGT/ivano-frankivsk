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
/* опале листя: колір і покриття; густіше там, де нанесло вітром */
vec4 fallen(vec2 p,float dn){ float px=max(fwidth(p.x),fwidth(p.y)),am=smoothstep(.30,.72,fbm(p*.23+17.))*dn; vec3 av=vec3(.255,.125,.030); if(px>.09) return vec4(av,am*.62); vec4 o=vec4(av,0.);
  for(int k=0;k<2;k++){ vec2 q=(k==0?p:mat2(.8,.6,-.6,.8)*p+3.7)*7.5,i=floor(q),f=fract(q)-.5; float r=h21(i+float(k)*37.),a=r*40.; f-=(vec2(fract(r*17.),fract(r*53.))-.5)*.62; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; float d=length(f*vec2(1.,1.75))-.20-.14*fract(r*23.)+.05*cos(atan(f.y,f.x)*5.); if(d<0.&&fract(r*7.3)<am*1.15){ float h=fract(r*91.); o=vec4((h<.38?vec3(.36,.20,.025):h<.66?vec3(.31,.105,.02):h<.86?vec3(.17,.075,.03):vec3(.25,.24,.05))*(.7+.6*fract(r*311.))*(1.-.35*step(abs(f.y),.02)),1.); } }
  return mix(o,vec4(av,am*.62),smoothstep(.035,.09,px)); }
/* літо: жива трава з латками сухої, конюшиною й кульбабами */
vec3 lawn(vec2 p){ float px=max(fwidth(p.x),fwidth(p.y)),a=fbm(p*.07+3.),b=fbm(p*.9+8.); vec3 g=mix(vec3(.052,.094,.012),vec3(.098,.132,.022),smoothstep(.28,.70,a)); g=mix(g,vec3(.125,.115,.045),smoothstep(.60,.80,b*.62+a*.42)*.75); g=mix(g,vec3(.030,.080,.020),smoothstep(.66,.74,vn(p*.55+60.))*.6);
  float n=1.-smoothstep(.007,.026,px),n1=1.-smoothstep(.05,.16,px); g*=mix(1.,.45+1.05*mix(.5,.5*vn(mat2(.8,.6,-.6,.8)*p*mat2(39.,0.,0.,11.)+vn(p*2.9))+.5*vn(mat2(.31,-.95,.95,.31)*p*mat2(12.,0.,0.,43.)+7.),n)*(.6+.8*vn(mat2(.6,.8,-.8,.6)*p*5.3)),n1)*(.80+.4*vn(p*2.3)); vec2 q=p*3.1,i=floor(q),f=fract(q)-.5; float r=h21(i); if(px<.05&&r>.93&&a>.45){ f-=(vec2(fract(r*17.),fract(r*53.))-.5)*.6; g=mix(g,r>.965?vec3(.62,.44,.02):vec3(.62,.62,.58),smoothstep(.12,.09,length(f))*(1.-uAu)); } return g; }
/* рання весна: торішня трава, болото, подекуди молода зелень */
vec3 soil0(vec2 p);
vec3 soil(vec2 p){ vec3 g=uGr<.995?soil0(p):vec3(0.); if(uGr>.005){ vec3 l=lawn(p); l=mix(l,l*vec3(1.35,.98,.8)+vec3(.012,.006,0.),uAu); g=mix(g,l,uGr); } if(uAu>.005){ vec4 f=fallen(p,uAu*.58); g=mix(g,f.rgb,f.a); } return g; }
vec3 soil0(vec2 p){ float a=fbm(p*.09),b=fbm(p*1.6+4.); vec3 g=mix(vec3(.105,.092,.046),vec3(.070,.100,.034),smoothstep(.36,.66,a)); g=mix(g,vec3(.056,.043,.031),smoothstep(.50,.70,b*.75+a*.3)); return g*(.62+.75*vn(p*11.)); }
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
  const city = patch(std({ vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: true }), {
    mains: true,
    key: 'city', lampGain: 1.0,
    vpars: 'attribute vec4 aA; attribute vec4 aB; varying vec4 vA; varying vec4 vB;', vert: 'vA=aA; vB=aB; if(position.y<.01&&abs(normal.y)<.5&&(aA.z>10.5||aA.z<.5)){ transformed.y-=1.2; vA.y-=1.2; }', // фундамент: стіна входить у схил
    fpars: `varying vec4 vA; varying vec4 vB; uniform sampler2D uSigns; uniform vec2 uClock; uniform float uDetail,uA2c; vec3 cEm; float cR,cM; ${SNOWFN}${SHOPFN}`,
    color: /* glsl */`
    { float K=floor(vA.z+.5), sd=vA.w; vec3 base=pow(vColor.rgb,vec3(2.2)); if(uSn<.995&&vColor.r>.85&&vColor.b-vColor.r>.045) base=mix(vec3(.135,.135,.14),base,uSn*uSn); cEm=vec3(0.); cR=.93; cM=0.;
      diffuseColor.a=1.; vec3 N0=inverseTransformDirection(normalize(vNormal),viewMatrix); if(dot(N0,V3)>0.) N0=-N0;
      if(K>38.5){ if(vB.w<.5){ /* городина: росте лише в теплу пору */ if(uGr<.5) discard; base=mix(base,vec3(.16,.13,.05),uAu*.6)*(.7+.6*vn(vWP.xz*9.+vWP.y*7.)); } else { /* торці складених дров */ vec2 q=vA.xy/.19; q.x+=.5*mod(floor(q.y),2.); vec2 i=floor(q),f=fract(q)-.5; float r=h21(i+31.),d=length(f+(r-.5)*.08)/(.40+.09*r),px=fwidth(q.x)+1e-4; base=mix(vec3(.035,.022,.014),mix(vec3(.42,.27,.13),vec3(.30,.17,.085),r)*(.82+.18*sin(d*22.)*(1.-smoothstep(.05,.2,px))),1.-smoothstep(1.-px*2.,1.+px*2.,d)); base=mix(base,vec3(.09,.05,.03),smoothstep(.84,.93,d)*(1.-smoothstep(1.,1.05,d))*(1.-smoothstep(.1,.3,px))); } }
      else if(K>37.5&&vB.w>.5){ /* рабиця: ромби з дроту, здалеку — легка вуаль */ vec2 uv=vA.xy; float px=max(fwidth(uv.x),fwidth(uv.y))+1e-4; vec2 q=abs(fract(mat2(.7071,-.7071,.7071,.7071)*uv/.07)-.5)*.07; float d=.035-max(q.x,q.y),al=mix(clamp((.0035-d)/px+.5,0.,1.),.17,smoothstep(.012,.035,px)); al=max(al,clamp((.012-min(abs(uv.y-1.47),abs(uv.y-.06)))/px+.5,0.,1.)); al=max(al,clamp((.03-min(uv.x,vB.x-uv.x))/px+.5,0.,1.)); if(uA2c<.5||al<.05) discard; diffuseColor.a=al; cM=.4; cR=.5; }
      else if(K>37.5){ /* штахетник: дошки з гострим верхом і дві лати */
        vec2 uv=vA.xy; float px=fwidth(uv.x)+1e-4,py=fwidth(uv.y)+1e-4,i=floor(uv.x/.15),r=h21(vec2(i,floor(sd*97.))),x=abs(fract(uv.x/.15)-.5)*.15,tp=1.16+.05*r-x*1.6; float cv=mix(clamp((.052-x)/px+.5,0.,1.),.69,smoothstep(.06,.14,px))*clamp((tp-uv.y)/py+.5,0.,1.)*clamp((uv.y-.05)/py+.5,0.,1.); float la=clamp((.035-min(abs(uv.y-.32),abs(uv.y-.88)))/py+.5,0.,1.); float al=max(max(cv,la),clamp((.045-min(uv.x,vB.x-uv.x))/px+.5,0.,1.)*step(uv.y,1.12));
        if(uA2c<.5&&al<.5) discard; if(al<.05) discard; diffuseColor.a=uA2c>.5?al:1.; base*=(.72+.5*r)*(.86+.3*vn(uv*vec2(60.,3.)+sd*50.)); base*=1.-.35*la*(1.-cv)-.25*step(vB.z,0.)*la; base=mix(base,vec3(.7,.76,.9),smoothstep(tp-.05,tp,uv.y)*.8*uSn); base*=.7+.3*smoothstep(0.,.35,uv.y); }
      else if(K>36.5){ /* скло зупинки: у згладженому кадрі напівпрозоре, інакше лишається паморозь знизу */
        vec2 uv=vA.xy; float px=max(fwidth(uv.x),fwidth(uv.y))+1e-4,ed=min(min(uv.x,vB.x-uv.x),min(uv.y-.28,2.3-uv.y)),fr=1.-smoothstep(.018,.018+px,ed),rm=smoothstep(.42,.0,uv.y-.28+.22*vn(uv*5.)+.05*vn(uv*19.))*uSn; float gl=smoothstep(.10,.0,abs(fract((uv.x+uv.y*.6)*.42)-.35))*.16; float al=max(max(.17+gl,rm*.85),fr); if(uA2c<.5&&al<.5) discard; diffuseColor.a=uA2c>.5?al:1.; base=mix(mix(vec3(.30,.38,.42),vec3(.72,.78,.90),max(rm,gl*2.)),vec3(.10,.11,.12),fr); cR=.25; }
      else if(K>35.5){ /* сітілайт: гори, кава або ялинка; замість слів — рядки */
        vec2 uv=vA.xy; float px=max(fwidth(uv.x),fwidth(uv.y))+1e-4,k=floor(fract(sd*7.13)*4.); vec2 p=(uv-vec2(.5,.56))*vec2(.92,1.55); vec3 c=vB.rgb,e;
        #define SF(d) (1.-smoothstep(-px,px,d))
        if(k<1.){ e=mix(vec3(.95,.62,.30),vec3(.30,.42,.70),smoothstep(.35,1.,uv.y)); e=mix(e,vec3(1.,.92,.70),SF(length(p-vec2(.12,.22))-.10)); for(int i=0;i<3;i++){ float fi=float(i),y=.10-fi*.14+.10*abs(fract(p.x*(1.6+fi*.5)+fi*.37)*2.-1.)+.03*sin(p.x*17.+fi*5.); e=mix(e,mix(vec3(.40,.50,.66),vec3(.06,.16,.14),fi*.5),SF(p.y-y)); } }
        else if(k<2.){ e=mix(c*.55,c*1.05+.05,uv.y); float cup=max(abs(p.x)-.17-.05*p.y,abs(p.y+.02)-.13); e=mix(e,vec3(.93,.90,.84),SF(min(cup,abs(length((p-vec2(.21,.0))*vec2(1.,1.1))-.075)-.018))); e=mix(e,vec3(.16,.07,.03),SF(max(abs(p.x)-.155,abs(p.y-.10)-.012))); e=mix(e,vec3(.93,.90,.84),SF(max(abs(p.x)-.28,abs(p.y+.18)-.012))); for(int i=-1;i<2;i++){ float x=p.x-float(i)*.09-.025*sin(p.y*26.+float(i)); e+=.28*exp(-x*x*5000.)*smoothstep(.12,.18,p.y)*smoothstep(.40,.25,p.y); } }
        else if(k<3.){ e=mix(vec3(.02,.05,.14),vec3(.06,.16,.34),uv.y); vec2 g=p*13.,gi=floor(g); float h=h21(gi+3.); e+=vec3(.8,.9,1.)*step(.82,h)*SF(length(fract(g)-.5)/13.-.006); for(int i=0;i<3;i++){ float fi=float(i),y=p.y+.24-fi*.13; e=mix(e,vec3(.05,.30,.16)*(1.+fi*.35),SF(max(abs(p.x)-(.22-fi*.045)*(1.-y/.20),-y))); } vec2 s=p-vec2(0.,.235); float a=atan(s.x,s.y); e=mix(e,vec3(1.,.78,.25),SF(length(s)-.028-.018*cos(a*5.))); }
        else { e=c*.25; for(int i=0;i<5;i++){ float fi=float(i); e=mix(e,mix(c,vec3(.95,.85,.60),fi*.22),SF(length(p-vec2(-.18,-.20))-.52+fi*.095)*step(.5,fract(fi*.5+.5))); } e=mix(e,vec3(.95),SF(length(p-vec2(.10,.12))-.085)); }
        float ty=(uv.y-.05)/.13; float tx=step(0.,ty)*step(ty,1.)*step(.45,fract(ty*3.))*step(abs(uv.x-.5),ty>.66?.40:.28)*step(.22,fract(uv.x*17.+floor(ty*3.)*.37)); e=mix(e,vec3(.94,.93,.90),tx*(1.-smoothstep(.01,.04,px)));
        float ed=min(min(uv.x,1.-uv.x)*.92,min(uv.y,1.-uv.y)*1.55),fr=1.-smoothstep(.03,.03+px,ed); base=mix(e*.5,vec3(.06,.065,.07),fr); cEm=e*(1.-fr)*(.35+.75*uNight)*(.86+.2*smoothstep(.6,.0,abs(uv.x-.5))); cR=.3; }
      else if(K>34.5){ // табло заправки: марка пального й ціна сегментами
        vec2 uv=vA.xy; float row=floor(uv.y/.71),y=mod(uv.y,.71)-.355,px=max(fwidth(uv.x),fwidth(uv.y))+1e-4; base=vec3(.014,.015,.018)*step(abs(y),.31)+base*.6*step(.31,abs(y)); vec3 col=row<.5?vec3(.15,.65,1.):row<1.5?vec3(1.,.62,.08):vec3(.95,.97,1.); float bar=(1.-smoothstep(0.,px,abs(uv.x-.17)-.085))*(1.-smoothstep(0.,px,abs(y)-.19)); vec3 e=(row<.5?vec3(.05,.35,.8):row<1.5?vec3(.12,.12,.12):row<2.5?vec3(.05,.5,.15):vec3(.6,.05,.05))*bar*.7;
        float pr=row<.5?37.:row<1.5?58.:row<2.5?57.:61.; pr+=floor(vB.w*.6); float ct=floor(h21(vec2(vB.w,row))*9.9); float xx=uv.x-.36,di=floor(xx/.27); if(di>-.5&&di<3.5){ float n=di<.5?floor(pr/10.):di<1.5?mod(pr,10.):di<2.5?ct:9.; float m=n<0.5?119.:n<1.5?18.:n<2.5?93.:n<3.5?91.:n<4.5?58.:n<5.5?107.:n<6.5?111.:n<7.5?82.:n<8.5?127.:123.; vec2 q=vec2(xx-di*.27-.125-y*.10,y); if(di>1.5) q=vec2(q.x*1.18,q.y*1.18-.02);
          float w=.019,g=0.; vec2 h=vec2(.070,.115); float s0=step(.5,mod(floor(m/64.),2.)),s1=step(.5,mod(floor(m/32.),2.)),s2=step(.5,mod(floor(m/16.),2.)),s3=step(.5,mod(floor(m/8.),2.)),s4=step(.5,mod(floor(m/4.),2.)),s5=step(.5,mod(floor(m/2.),2.)),s6=step(.5,mod(m,2.));
          #define HS(Y,s) g=max(g,s*(1.-smoothstep(0.,px,max(abs(q.x)-h.x,abs(q.y-(Y))-w))))
          #define VS(X,Y,s) g=max(g,s*(1.-smoothstep(0.,px,max(abs(q.x-(X))-w,abs(q.y-(Y))-h.y*.5-.03))))
          HS(.18,s0); HS(0.,s3); HS(-.18,s6); VS(-.075,.095,s1); VS(.075,.095,s2); VS(-.075,-.095,s4); VS(.075,-.095,s5); if(di>.5&&di<1.5) g=max(g,1.-smoothstep(0.,px,length(vec2(xx-.522,y+.185))-.018)); e=mix(e,col,g); }
        base=mix(base,e*.55,step(.02,max(e.r,max(e.g,e.b)))); cEm=e*1.15; }
      else if(K>29.5){ // огорожі: плити з ромбами, цегла, профнастил, живопліт, гладкий бетон
        vec2 uv=vA.xy; float h=vB.y,px=max(length(vec2(dFdx(uv.x),dFdy(uv.x))),length(vec2(dFdx(uv.y),dFdy(uv.y))))+1e-4,fine=1.-smoothstep(.03,.16,px),st2=fbm(uv*vec2(.6,.3)+sd*70.); float pw=K<30.5?4.:K<31.5?3.2:K<32.5?1.15:3.,pi=floor(uv.x/pw),x=(fract(uv.x/pw)-.5)*pw,ed=pw*.5-abs(x),r=h21(vec2(pi,sd*71.)); if(K<32.5||K>33.5) base*=.70+.60*st2;
        if(K<30.5||K>33.5){ base*=.92+.16*r; base*=1.-.35*smoothstep(.55,.0,h-uv.y)*vn(vec2(uv.x*2.1,uv.y*.4+sd*9.));
          if(K<30.5){ float in_=smoothstep(0.,px+.01,1.72-abs(x))*smoothstep(0.,px+.01,.74-abs(uv.y-1.08)); vec2 q=vec2(x/.573,(uv.y-1.08)/.493); vec2 e=fract(vec2(q.x+q.y,q.x-q.y))-.5; float a=e.x+e.y,b=e.x-e.y; float f=abs(b)>abs(a)?(b>0.?1.24:.66):(a>0.?.88:1.02); /* верх ромба світлий, низ у тіні */ f*=1.-.45*fine*smoothstep(.44,.5,max(abs(e.x),abs(e.y))); base*=mix(1.,mix(.95,f,1.-smoothstep(.06,.30,px)),in_); base=mix(base,vec3(.66,.72,.86),in_*uSn*.55*step(abs(a),abs(b))*step(0.,b)*smoothstep(.12,.45,b)*fine); }
          else base*=1.-.22*fine*(1.-smoothstep(.012,.02+px,abs(abs(uv.y-1.02)-.42)));
          base*=1.-.7*(1.-smoothstep(.02,.035+px,ed)); float cr=(1.-smoothstep(.0,.007,abs(vn(uv*vec2(2.1,1.2)+.22*vn(uv*9.)+sd*40.)-.5)))*smoothstep(.55,.75,vn(uv*.9+r*30.)); base*=1.-.45*cr*fine*step(.75,r);
          /* афіші: ряд однакових аркушів, як їх і клеять; літер нема, самі плями й рядки */ if(r<.13&&h>1.7){ float g=fract(r*191.),aw=.50,x0=x+1.5,k=floor(x0/(aw+.05)); vec2 q=vec2(mod(x0,aw+.05)-aw*.5-.02,uv.y-1.12-.05*h21(vec2(k,r*50.))); float tl=(h21(vec2(k,r*9.))-.5)*.10; q=mat2(1.,-tl,tl,1.)*q; float dd=max(abs(q.x)-aw*.5+.01,abs(q.y)-.36),tr=smoothstep(.93,.99,vn(q*7.+k*7.+r*70.)*.75+.42*smoothstep(.12,.46,length(q*vec2(1.4,1.)))),on=(1.-smoothstep(-px,px,dd))*step(-.5,k)*step(k,4.5)*step(.14,h21(vec2(k,r*33.)))*(1.-tr); vec2 u=vec2(q.x/aw+.5,q.y/.72+.5); vec3 a=.26+.15*cos(6.283*(g+vec3(0.,.33,.67))),b=.50+.18*cos(6.283*(g+.50+vec3(0.,.33,.67))); vec3 c=mix(a,b,fract(g*7.)>.5?smoothstep(.27,.25,length((u-vec2(.5,.60))*vec2(1.,1.4))):step(.5,fract((u.x+u.y)*(2.+floor(g*3.))))); float tx=step(u.y,.30)*step(abs(u.x-.5),.40-.12*step(.5,fract(u.y*5.)))*step(.45,fract(u.y*11.))*step(.25,fract(u.x*13.+floor(u.y*11.)*.4)); c=mix(c,vec3(.80,.78,.72),tx*fine); c=mix(c,vec3(.62,.60,.55),.18+.25*vn(u*4.+k)); base=mix(base,c*.85,on*mix(.6,1.,fine)); }
          /* графіті: кілька розмашистих ліній без слів */ if(r>.86){ float g=fract(r*77.),ph=g*40.,xx=x*2.1; float y1=1.0+.34*sin(xx*2.3+ph)+.16*sin(xx*5.1+ph*2.),y2=1.0+.30*sin(xx*3.1+ph*1.7+1.)+.18*cos(xx*4.3+ph); float d=min(abs(uv.y-y1),abs(uv.y-y2)+.03); float w=1.-smoothstep(pw*.30,pw*.36,abs(x)); vec3 c=.32+.30*cos(6.283*(g+vec3(0.,.33,.67))); base=mix(base,vec3(.02),(1.-smoothstep(.105,.115+px,d))*w*.85); base=mix(base,c,(1.-smoothstep(.070,.080+px,d))*w*.9); } }
        else if(K<31.5){ vec2 q=vec2(uv.x/.26+.5*mod(floor(uv.y/.085),2.),uv.y/.085); base*=mix(1.,(.66+.55*h21(floor(q)+sd))*(1.-.35*max(step(.86,fract(q.y)),step(.94,fract(q.x)))),fine); float pl=1.-smoothstep(.20,.20+px,ed); base*=mix(1.,1.18,pl)*(1.-.45*(1.-smoothstep(.0,.05+px,abs(ed-.20)))*fine); base=mix(base,vec3(.30,.29,.27)*(.7+.6*st2),1.-smoothstep(.30,.30+px,uv.y)); }
        else if(K<32.5){ base*=.90+.22*r; float rb=sin(uv.x*45.); base*=mix(1.,.80+.34*smoothstep(-.7,.7,rb),1.-smoothstep(.02,.06,px)); base*=1.-.30*fine*(1.-smoothstep(.01,.015+px,ed)); vec2 s=vec2((fract(uv.x/.279)-.5)*.279,min(abs(uv.y-.45),abs(uv.y-1.5))); base=mix(base,vec3(.32),fine*step(length(s),.014)); float ru=smoothstep(.66,.95,vn(vec2(uv.x*2.9,uv.y*1.3)+sd*50.)*.6+.3*vn(uv*9.)+.42*smoothstep(.42,.0,uv.y)); base=mix(base,vec3(.17,.07,.03),ru*.75*step(.55,fract(sd*13.))); base*=1.-.30*smoothstep(1.5,.2,uv.y)*vn(vec2(uv.x*1.7,3.)); cR=.55; if(uv.y<.08) base=vec3(.05); }
        else { vec2 u=abs(N0.y)>.5?vWP.xz:uv; u+=.09*vec2(vn(u*7.),vn(u*7.+9.)); u=mat2(.86,.5,-.5,.86)*u; float lk=exp2(clamp(ceil(log2(px/.03)),0.,4.)); vec2 q=u/(.075*lk),i=floor(q),f=fract(q)-.5; float g=h21(i); f-=(vec2(fract(g*17.),fract(g*53.))-.5)*.5; float d=length(f),b=vn(u*2.4); base=mix(base,mix(vec3(.040,.085,.014),mix(vec3(.040,.085,.014),vec3(.22,.13,.03),step(.55,g)),uAu),uGr); base*=(.45+1.15*smoothstep(.6,.1,d)*(.5+.9*g))*(.6+.8*b)*(.55+.55*uv.y/h); float s=smoothstep(.50,.80,vn(u*3.1+5.)*.55+.30*vn(u*13.)+.30*smoothstep(.55,.1,d)+.30*N0.y+.12*uv.y/h-.12)*uSn; base=mix(base,vec3(.62,.68,.82),s*.8); }
        base=mix(base,vec3(.7,.76,.9),smoothstep(.40,.06,uv.y+vn(uv*2.)*.28)*.85*uSn);
      }
      else if(K>10.5){
        bool shop=K>19.5; float st=shop?K-20.:K-11.; vec2 uv=vA.xy; float L=vB.x,n=vB.y,fh=max(vB.z,.1),lv=vB.w,zk=0.; if(st>6.5){ zk=floor(lv*.01+.001); lv-=zk*100.; }
        float px=max(length(vec2(dFdx(uv.x),dFdy(uv.x))),length(vec2(dFdx(uv.y),dFdy(uv.y))))+1e-4;
        float fine=1.-smoothstep(.04,.22,px);
        float st2=fbm(uv*vec2(.55,.22)+sd*70.); base*=.72+.5*st2; { vec2 pq=mat2(.8,.6,-.6,.8)*uv; base*=mix(1.,.86+.16*vn(pq*6.1)+.12*vn(vec2(pq.y,-pq.x)*15.7+pq.x*3.),fine); } /* тиньк: два шари під кутом, щоб не було клітинки */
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
        if(st>4.5&&st<5.5){ /* приватний будинок: цегла, сайдинг або тиньк, цоколь, кути, жовта газова труба */ float v=fract(bs*11.7),e=min(uv.x,L-uv.x);
          if(v<.32){ vec2 q=vec2(uv.x/.26+.5*mod(floor(uv.y/.085),2.),uv.y/.085); vec3 bc=cv<.42?vec3(.36,.135,.080):cv<.70?vec3(.50,.45,.38):base; base=bc*(.72+.5*st2)*mix(1.,(.72+.5*h21(floor(q)+floor(bs*99.)))*(1.-.30*max(step(.86,fract(q.y)),step(.94,fract(q.x)))),fine); if(cv<.42&&v<.16){ float qn=(1.-smoothstep(.26,.26+px,e))*step(.4,fract(uv.y/.68)); base=mix(base,vec3(.56,.53,.48),qn*.85); } }
          else if(v<.50){ float f=fract(uv.y/.20); base*=1.-fine*(.34*(1.-smoothstep(.0,.09+px*4.,f))-.10*smoothstep(.5,1.,f)); base=mix(base,trim,1.-smoothstep(.11,.11+px,e)); }
          else { if(v<.68) base=mix(base,trim,(1.-smoothstep(.30,.30+px,e))*.8); else if(v<.80&&uv.y<fh*.42) base*=.72; }
          float pl=1.-smoothstep(.46,.47+px,uv.y); base=mix(base,(fract(bs*5.1)<.5?vec3(.20,.19,.18):vec3(.26,.17,.12))*(.7+.6*mix(.5,h21(floor(vec2(uv.x/.42+.5*mod(floor(uv.y/.2),2.),uv.y/.2))),fine))*(1.-.4*fine*max(step(.92,fract(uv.y/.2)),step(.95,fract(uv.x/.42+.5*mod(floor(uv.y/.2),2.))))),pl);
          if(fract(bs*53.)>.42&&L>4.&&n>.5){ float y0=min(fh-.18,2.75),d=abs(uv.y-y0); d=min(d,max(abs(uv.x-.42),max(uv.y-y0,.95-uv.y))); base*=1.-.30*fine*(1.-smoothstep(.02,.05,d)); base=mix(base,vec3(.60,.40,.03),1.-smoothstep(.018,.020+px,d)); float mb=max(abs(uv.x-.42)-.15,abs(uv.y-1.32)-.20); base=mix(base,vec3(.55,.55,.53)*(1.-.4*fine*step(abs(mb+.03),.008)),(1.-smoothstep(-px,px,mb))*step(.5,fract(sd*41.))); } }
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
        if(st>5.5&&st<6.5&&lv>99.){ // гаражі та склади: ворота, хвіртки, різний тиньк у кожного власника
          float wh=step(199.,lv); lv=1.; in0=false; float H=uv.y, side=step(L,8.5), ng=max(1.,floor(L/mix(3.5,9.,wh)+.5)), gw=L/ng, gi=floor(uv.x/gw), gx=(fract(uv.x/gw)-.5)*gw, r=h21(vec2(gi*3.7+1.,sd*83.)), r2=fract(r*71.3), r3=fract(r*913.7);
          float ow=wh>.5?.5:h21(vec2(floor(gi/(1.+floor(r2*0.+sd*3.))),sd*19.)); /* власник одного чи кількох боксів */
          vec3 wl=wh>.5?mix(base,vec3(.30,.33,.36)*(.7+.5*st2),step(.45,cv)):ow<.30?vec3(.34,.33,.31):ow<.52?vec3(.36,.17,.11):ow<.70?vec3(.46,.42,.33):ow<.84?vec3(.26,.27,.29):vec3(.40,.44,.42); wl*=.62+.62*st2;
          if(wh<.5&&ow>.30&&ow<.52||side>.5&&cv<.6){ vec2 q=vec2(uv.x/.26+.5*mod(floor(H/.085),2.),H/.085); wl*=mix(1.,(.70+.5*h21(floor(q)))*(1.-.35*max(step(.86,fract(q.y)),step(.94,fract(q.x)))),fine); } /* силікатна цегла без тиньку */
          else if(wh>.5) wl*=mix(1.,.80+.32*smoothstep(-.6,.6,sin(uv.x*31.4)),1.-smoothstep(.03,.09,px)); /* профнастил */
          base=mix(base,wl,.85); base*=1.-.35*fine*(1.-smoothstep(.02,.04+px,gw*.5-abs(gx)))*(1.-wh); base*=1.-.45*(1.-smoothstep(.0,.30,fh-H))*vn(vec2(uv.x*2.3,H*.5+sd*9.)); /* патьоки з-під даху */
          float has=side>.5?0.:step(wh>.5?.42:.06,r); vec2 g2=vec2(wh>.5?min(3.6,gw*.6):min(2.55,gw*.78),wh>.5?2.62:2.15); vec2 c=vec2(gx,H-.04-g2.y*.5); float d=max(abs(c.x)-g2.x*.5,abs(c.y)-g2.y*.5), gt=(1.-smoothstep(-.6*px,.6*px,d))*has;
          base*=1.-.45*fine*has*(1.-smoothstep(.0,.14,d))*step(0.,d);
          vec3 gc=r2<.20?vec3(.065,.135,.085):r2<.36?vec3(.20,.065,.035):r2<.52?vec3(.075,.13,.21):r2<.68?vec3(.24,.25,.26):r2<.78?vec3(.13,.095,.07):r2<.88?vec3(.34,.31,.24):vec3(.20,.24,.20); gc*=.75+.5*vn(vec2(uv.x*1.1,H*.7)+r*40.);
          float ru=smoothstep(.50,.78,vn(vec2(uv.x*3.1,H*1.3)+r3*50.)+.30*smoothstep(.7,.0,H)); gc=mix(gc,vec3(.19,.075,.032),ru*(r3<.55?.75:.15));
          float up=wh>.5?step(.4,r3):step(.80,r3); float ln=up>.5?max(0.,1.-smoothstep(.012,.02+px,abs(fract(H/.42)-.5)*.42)):1.-smoothstep(.010,.018+px,abs(c.x)); gc*=1.-.7*fine*ln; /* секційні або двостулкові */
          if(up<.5){ float s=sign(c.x); vec2 l=vec2(abs(c.x)-g2.x*.25,c.y); float fr=max(abs(l.x)-g2.x*.21,abs(l.y)-g2.y*.44); gc*=1.+.30*fine*(1.-smoothstep(.0,.03+px,abs(fr))); gc*=1.-.22*fine*(1.-smoothstep(.0,.02+px,abs(abs(l.x)-abs(l.y)*g2.x*.21/(g2.y*.44))))*step(fr,0.)*step(.5,fract(r3*7.));
            vec2 w=vec2(c.x-(fract(r*37.)>.5?1.:-1.)*g2.x*.25,H-.98); float wd=max(abs(w.x)-.34,abs(w.y)-.80); gc*=1.-.65*fine*(1.-smoothstep(.0,.014+px,abs(wd)))*step(wh,.5); gc=mix(gc,vec3(.36),fine*step(length(vec2(abs(c.x)-.10,H-1.05)),.045)); /* хвіртка й навісний замок */
            float hg=step(abs(abs(c.x)-g2.x*.5+.05),.045)*step(abs(abs(c.y)-g2.y*.30),.09); gc*=1.-.5*hg*fine;
            if(wh<.5&&r>.90){ float op=1.-smoothstep(-px,px,wd); cEm+=vec3(1.,.62,.27)*(.30+.55*smoothstep(1.9,.2,H))*op*uNight*gt*step(.3,fine+.31); gc=mix(gc,vec3(.30,.22,.15),op); } } /* хтось допізна лагодить машину */
          base=mix(base,gc,gt); cR=mix(cR,.62,gt); if(r>.78) cEm+=vec3(1.,.70,.36)*(1.-smoothstep(.0,.05+px,abs(H-.05)))*gt*uNight*.8;
          vec2 pl=vec2(gx-(wh>.5?g2.x*.5+.5:0.),H-g2.y-.26); if(has>.5&&fract(r*517.)>.35){ float pd=max(abs(pl.x)-.17,abs(pl.y)-.10); base=mix(base,vec3(.62,.62,.58),(1.-smoothstep(0.,px,pd))*fine); vec2 dq=vec2(pl.x/.13+1.,pl.y/.14+.5); float di=floor(dq.x); if(px<.02&&di>-.5&&di<1.5&&dq.y>0.&&dq.y<1.){ float nm=1.+gi+floor(h21(vec2(sd*5.,3.))*60.); nm=mod(nm,99.)+1.; float d=di<.5?floor(nm/10.):mod(nm,10.); vec2 f=vec2((fract(dq.x)-.14)/.72*3.,dq.y*5.); float bm=d<0.5?31599.:d<1.5?11415.:d<2.5?29671.:d<3.5?29647.:d<4.5?23497.:d<5.5?31183.:d<6.5?31215.:d<7.5?29257.:d<8.5?31727.:31695.; float seg=0.; if(f.x>0.&&f.x<3.) seg=step(.5,mod(floor(bm/exp2(2.-floor(f.x)+3.*floor(f.y))),2.)); base=mix(base,vec3(.05,.07,.18),seg*step(abs(pl.x),.15)); } }
          if(wh>.5&&(has<.5||gw>7.)){ vec2 q=vec2(has<.5?(fract((gx+gw*.5)/1.9)-.5)*1.9:9.,H-2.25); float wd=max(abs(q.x)-.78,abs(q.y)-.30), wn=(1.-smoothstep(-px,px,wd))*(1.-side*step(L,3.)); vec2 cl=floor(vec2((uv.x)/.39,H/.3)); float mu=max(1.-smoothstep(.02,.02+px,abs(fract(q.x/.39)-.5)*.39),smoothstep(-.06-px,-.04,wd))*fine; float lt=step(h21(vec2(gi,floor((gx+gw*.5)/1.9))+sd*7.),.22); base=mix(base,mix(vec3(.03,.04,.055)*(.6+.8*h21(cl+sd)),vec3(.22),mu),wn); cEm+=vec3(.80,.95,1.)*.5*lt*wn*(1.-mu)*uNight; cR=mix(cR,.25,wn); }
          if(r2>.62&&has>.5){ vec2 q=vec2(gx-(wh>.5?0.:.55),H-g2.y-(wh>.5?.12:.50)); float lp=exp(-dot(q*vec2(1.,.8),q*vec2(1.,.8))*2.2)*step(.55,r3); cEm+=base*vec3(1.,.72,.40)*lp*1.6*uNight; float bl=max(abs(q.x)-.11,abs(q.y-(wh>.5?.2:.12))-.055); bl=(1.-smoothstep(-px,px,bl))*step(.55,r3); base=mix(base,vec3(.55),bl); cEm+=vec3(1.,.80,.52)*3.*bl*uNight; } /* лампа над воротами */
        }
        if(in0){
          float cw=L/n, ci=floor(uv.x/cw), fx=(fract(uv.x/cw)-.5)*cw;
          vec2 ws=vec2(min(1.05,cw*.42),fh*.55); float sill=fh*.27, pl=.40; vec3 warm=vec3(1.,.56,.22),lf=vec3(-1.); bool arch=false, stair=false;
          float id=h21(vec2(ci*1.7+fi*17.3,sd*91.7+fi)), id2=fract(id*57.31);
          if(st>.5&&st<1.5){ ws=vec2(min(1.15,cw*.44),fh*.6); sill=fh*.2; arch=fi>.5&&fract(bs*7.7)>.62; pl=.42; }
          else if(st>1.5&&st<2.5){ ws=vec2(cw*.56,fh*.52); sill=fh*.3; pl=.48; float m=mod(ci+floor(sd*7.),4.);
            if(m>2.5&&fi>.5&&mod(ci+floor(sd*11.),9.)>.5){ ws=vec2(cw*.86,fh*.5); sill=fh*.42; float pr=step(fy,fh*.4)*step(.12,fy),lg=h21(vec2(ci*9.1+3.,fi*7.3)+sd*13.); /* кожен засклив і обшив лоджію по-своєму */ vec3 pc=base*(.7+.6*h21(vec2(ci,fi)))*vec3(1.,.97,.92); if(lg<.46){ pc=(lg<.20?vec3(.50,.48,.43):lg<.27?vec3(.17,.24,.31):lg<.33?vec3(.17,.25,.18):lg<.40?vec3(.30,.17,.11):vec3(.40,.41,.42))*(.75+.4*st2); pc*=1.-.22*fine*(1.-smoothstep(.0,.012+px,abs(fract(uv.x/.21)-.5)*.21)); } lf=lg<.52?vec3(.62,.63,.64):lg<.72?vec3(.20,.10,.05):lg<.80?vec3(.09,.14,.19):vec3(.30,.28,.25); base=mix(base,pc,pr); base*=1.-.6*step(fy,.12); }
            if(mod(ci+floor(sd*11.),9.)<.5){ stair=true; float yy=uv.y+fh*.5; fi=floor(yy/fh); fy=yy-fi*fh; ws=vec2(cw*.34,fh*.42); sill=fh*.3; id=h21(vec2(ci,fi))*.4; warm=vec3(1.,.78,.42); if(!shop) sill=fi<.5?-9.:fi<1.5?fh*.53:sill; } }
          else if(st>2.5&&st<3.5){ ws=vec2(cw*.93,fh*.82); sill=fh*.1; pl=.3; id=h21(vec2(floor(ci/3.)+sd*9.,fi*3.1)); warm=vec3(.95,.82,.62); }
          else if(st>3.5&&st<4.5){ ws=vec2(1.,fh*.52); sill=fh*.26; arch=true; pl=.85; warm=vec3(1.,.55,.18); }
          else if(st>6.5){ pl=.46; if(fi<.5){ ws=vec2(cw*.80,fh*.70); sill=fh*.08; pl=.7; id=h21(vec2(floor(ci/2.)+sd*9.,1.)); warm=vec3(1.,.80,.55); } else if(zl){ ws=vec2(cw*.86,fh*.52); sill=fh*.40; float pr=step(fy,fh*.38)*step(.10,fy)*step(abs(fx),cw*.45)*(zk>1.5&&zk<2.5?step(.13,fy)*step(abs(fx),cw*.5-.13):1.); base=mix(base,zp,pr); base*=1.-.6*step(fy,.10); base*=1.-.5*fine*step(cw*.43,abs(fx))*step(abs(fx),cw*.45); } else { ws=vec2(min(1.7,cw*.5),fh*.52); sill=fh*.30; } if(fi>.5&&zk>8.5&&(zk>10.5&&zk<11.5&&mod(ci+floor(sd*9.),6.)<1.||zk>11.5&&zk<12.5&&mod(ci+floor(sd*9.),8.)>5.||zk>9.5&&zk<10.5)){ ws=zk<10.5?vec2(cw-.5,fh*.74):vec2(cw*.97,fh*.93); sill=zk<10.5?fh*.2:fh*.035; } }
          else if(st>5.5){ ws=vec2(cw*.5,fh*.25); sill=fh*.6; pl=.1; }
          bool sh=shop&&fi<.5, dr=false; float sty=1.+floor(fract(sd*43.)*2.999); vec3 frm=vec3(.02,.021,.024); if(sh){ dr=mod(ci+floor(sd*5.),3.)<.5&&cw>1.5; ws=dr?vec2(1.15,2.55):vec2(min(cw*.80,3.2),min(fh-1.35,2.55)); sill=dr?.10:.55; pl=.86; id=h21(vec2(floor(ci/3.),sd*31.))*.95; warm=sty<1.5?vec3(1.,.90,.76):sty<2.5?vec3(1.,.66,.36):vec3(.88,.95,1.); arch=false; float fq=fract(sd*23.); frm=fq<.35?vec3(.02,.021,.024):fq<.55?vec3(.16,.075,.035):fq<.7?vec3(.02,.06,.045):fq<.85?vec3(.42,.42,.41):vec3(.10,.025,.02); if(uv.y<fh-.72&&uv.y>.02){ base=mix(base,frm*1.5,1.-smoothstep(ws.x*.5+.13,ws.x*.5+.13+px,abs(fx))); } }
          else if(st>.5&&st<1.5&&fi<.5&&n>1.5&&abs(ci-floor(n*.5))<.5&&L>6.){ dr=true; ws=vec2(1.45,2.75); sill=.06; arch=cv>.45; pl=0.; }
          else if(st>4.5&&st<5.5&&fi<.5&&n>1.5&&L>5.&&abs(ci-floor(n*.5))<.5&&fract(sd*17.3)>.5){ dr=true; ws=vec2(1.02,2.12); sill=.10; pl=0.; float ly=uv.y-2.46,lb=max(abs(fx)-.07,abs(ly)-.09); base=mix(base,vec3(.10),1.-smoothstep(-px,px,lb)); cEm+=vec3(1.,.72,.38)*(1.-smoothstep(-px,px,lb+.02))*2.6*uNight+base*vec3(1.,.66,.32)*1.5*uNight*exp(-(fx*fx*1.1+ly*ly*.8))*smoothstep(cw*.5,cw*.18,abs(fx))*smoothstep(fh-2.46,0.,ly); }
          vec2 c=vec2(fx,fy-sill-ws.y*.5), hs=ws*.5;
          float d=max(abs(c.x)-hs.x,abs(c.y)-hs.y);
          if(arch){ float r=hs.x; vec2 q=c-vec2(0.,hs.y-r*.6); if(q.y>0.) d=max(length(q*vec2(1.,1.65))-r,abs(c.x)-hs.x); }
          float win=1.-smoothstep(-.6*px,.6*px,d);
          if(st>.5&&st<1.5||st>3.5&&st<4.5||st>4.5&&st<5.5){ float fr=(1.-smoothstep(.13,.13+px,d))*(1.-win); base=mix(base,min(base*1.5+.06,vec3(.8)),fr*.75); base*=1.-.35*fine*(1.-smoothstep(.0,.09,abs(d-.17)))*step(0.,d); }
          float sl=step(-hs.y-.13,c.y)*step(c.y,-hs.y+.02)*step(abs(c.x),hs.x+.1); base=mix(base,mix(trim*.8,vec3(.72,.78,.92),uSn),sl*fine*step(.5,1.-step(3.5,st)*step(st,4.5)));
          if(win>.003){
            vec2 m2=c/hs; float mu=st>2.5&&st<3.5?0.:max(1.-smoothstep(.03,.03+px,abs(c.x)),1.-smoothstep(.03,.03+px,abs(c.y-hs.y*.42))); if(sh) mu=1.-smoothstep(.03,.03+px,abs(abs(c.x)-hs.x*.33)); mu=max(mu,smoothstep(-.09-px,-.06,d)); mu*=fine;
            /* після опівночі більшість спить; з магазинів світять бари й частина аптек */ if(uLate>.01) pl*=1.-uLate*(sh?(sty>1.5&&sty<2.5||sty>2.5&&fract(sd*71.)<.35?0.:.88):stair||st>2.5&&st<4.5?.25:.62); /* гучний бас під вікнами */ if(uBas.w>.01&&!sh&&!stair&&(st<2.5||st>4.5)) pl=mix(pl,.86,uBas.w*smoothstep(uBas.z,uBas.z*.45,length(vWP.xz-uBas.xy)));
            /* новорічна хвиля будить вікна */ if(uNY.w>0.) pl=mix(pl,.80,smoothstep(0.,-60.,length(vWP.xz-uNY.xy)-uNY.z)*min(1.,uNY.w*1.9)); /* місто не завмирає: у частині квартир світло зрідка вмикають і вимикають */ if(!sh&&!stair&&(st<2.5||st>4.5)&&fract(id*13.73)>.80) id=fract(id+floor(uTime/(34.+50.*id2)+id2*17.)*.377); float lit=step(id,pl); vec3 e=vec3(0.);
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
              /* десь дивляться телевізор: синювате світло стрибає з кожною сценою */ if(!sh&&!stair&&(st<2.5||st>4.5)&&fract(id2*7.77)>.90){ float tv=uTime*(.7+.5*id2)+id2*50.,sc=h21(vec2(floor(tv),id2*91.)),fl=.45+.75*mix(sc,h21(vec2(floor(tv*5.),id2*37.)),.25); e=mix(dot(e,vec3(.4))*vec3(.30,.48,1.),e*.35,.18)*fl*1.25; }
            }
            vec3 gl=vec3(.012,.016,.026);
            vec3 fc=vec3(.42,.40,.37)*(st>1.5&&st<3.5?.5:1.); if(lf.x>=0.) fc=lf; else if(st>1.5&&st<2.5&&!stair) fc=fract(id2*13.7)<.6?vec3(.52,.53,.54):vec3(.17,.10,.06); /* пластик або старе дерево */
            if(sh){ fc=frm; mu=max(smoothstep(-.10-px,-.07,d),1.-smoothstep(.028,.028+px,abs(c.y-hs.y*.52))); if(!dr) mu=max(mu,1.-smoothstep(.025,.025+px,abs(abs(c.x)-hs.x*.36))); else mu=max(mu,step(abs(c.y+hs.y*.0),.035)); mu*=mix(.6,1.,fine); if(dr&&length(vec2(c.x-hs.x*.6,(c.y+.2)*.25))<.05) fc=vec3(.5); }
            else if(dr){ // дерев'яні двері: стулки, фільонки, світло над входом
              float tr=step(hs.y*.48,c.y); vec2 pn=vec2(abs(abs(c.x)-hs.x*.48),abs(fract((c.y+hs.y)/.82)-.5)*.82); float in_=step(pn.x,hs.x*.33)*step(pn.y,.30); vec3 wd=cv<.5?vec3(.13,.055,.025):cv<.75?vec3(.045,.075,.06):vec3(.07,.045,.035); fc=wd*(.75+.5*vn(vec2(c.x*26.,c.y*2.)))*(1.-.35*in_*fine)*(1.-.8*(1.-smoothstep(.008,.012+px,abs(c.x)))); mu=tr>.5?smoothstep(-.10-px,-.07,d):1.; e=vec3(1.,.62,.30)*.75*tr; }
            base=mix(base,mix(gl,fc,(sh||dr)?mu:mu*.8),win); cEm+=e*win*(1.-mu); cR=mix(cR,mix(.09,.7,mu),win); 
          }
          /* панельки й новобудови: кондиціонери під вікнами та супутникові тарілки, намальовані з тінню */
          if(fine>.02&&fi>.5&&(st>1.5&&st<2.5||st>4.5&&st<5.5&&lv>2.5||st>6.5&&!zl)&&!stair&&cw>2.2){ float hq=h21(vec2(ci*3.1+7.,fi*5.7)+sd*23.);
            if(hq>.86){ vec2 a=vec2(fx-(ws.x*.5-.30)*(fract(hq*91.)>.5?1.:-1.),fy-sill+.46); float bd=max(abs(a.x)-.40,abs(a.y)-.27), sh=max(abs(a.x+.07)-.42,abs(a.y+.10)-.30); base*=1.-.45*fine*(1.-smoothstep(0.,.10,sh)); float un=(1.-smoothstep(-px,px,bd))*fine; float fr=length(a+vec2(.10,0.)); vec3 ac=vec3(.60,.60,.58)*(.82+.18*step(.012+px,abs(fr-.21))); ac=mix(ac,vec3(.07),step(fr,.20)*(.55+.45*step(.45,fract(fr*24.)))*(1.-.6*step(fr,.05))); ac=mix(ac,vec3(.74,.79,.90),step(.235,a.y)*uSn); base=mix(base,ac,un); cEm*=1.-un; }
            else if(hq<.05){ vec2 a=vec2(fx+(ws.x*.5+.24)*(fract(hq*301.)>.5?1.:-1.),fy-sill-.30); a*=mat2(.96,.28,-.28,.96); float r=length(a*vec2(1.12,1.)), ds=(1.-smoothstep(.30-px,.30+px,r))*fine; base*=1.-.40*fine*(1.-smoothstep(.26,.44,length(a+vec2(.09,.13)))); base=mix(base,vec3(.58,.59,.60)*(.72+.5*smoothstep(.3,-.3,a.x-a.y)),ds); base=mix(base,vec3(.06),ds*(step(length(a-vec2(.03,.02)),.045)+step(abs(a.x-a.y*.6),.012)*step(a.y,.0))); cEm*=1.-ds; } }
        }
        /* різдвяні вогники під дахом і довкола дверей частини хат */
        if(st>4.5&&st<5.5&&uFst>.5&&uNight>.05&&fract(bs*83.)<.30&&px<.5){ float H=lv*fh,hu=fract(bs*29.),y=uv.y-(H-.16+.05*sin(uv.x*4.6)),lk=exp2(clamp(ceil(log2(px/.05)),0.,3.)),sp=.26*lk,i=floor(uv.x/sp),x=(fract(uv.x/sp)-.5)*sp; float d=length(vec2(x,y)),tw=hu<.4?1.:.35+.65*step(.45,fract(h21(vec2(i,3.))+uTime*.35)); vec3 gc=hu<.45?vec3(1.,.62,.24):hu<.62?vec3(.55,.75,1.):(mod(i,4.)<.5?vec3(1.,.12,.08):mod(i,4.)<1.5?vec3(1.,.62,.12):mod(i,4.)<2.5?vec3(.12,.9,.25):vec3(.2,.4,1.)); base*=1.-.6*fine*(1.-smoothstep(.006,.008+px,abs(y))); cEm+=gc*tw*uNight*(5.5*(1.-smoothstep(.028*lk,.028*lk+px,d))+.30*exp(-d*d*(26./lk))); cEm+=gc*base*uNight*.9*exp(-abs(y)*2.6); }
        /* під'їзд: двері під сходовою кліткою, козирок, лампа, домофон, оголошення */
        if(!shop&&n>.5&&st>1.5&&st<2.5&&uv.y<3.1&&uv.y>0.&&lv>2.5){ float cw=L/n,ci=floor(uv.x/cw),x=(fract(uv.x/cw)-.5)*cw,y=uv.y; if(mod(ci+floor(sd*11.),9.)<.5&&cw>1.8){ float q=h21(vec2(ci*2.7+1.,sd*57.)),q2=fract(q*37.3); base*=1.-.45*(1.-smoothstep(.0,.55,2.60-y))*step(y,2.60)*step(abs(x),min(1.2,cw*.48)); /* тінь козирка */
          float d=max(abs(x)-.66,abs(y-1.16)-1.10),dd=(1.-smoothstep(-px,px,d)); vec3 dc=(q<.35?vec3(.105,.060,.040):q<.6?vec3(.10,.115,.13):q<.8?vec3(.055,.095,.070):vec3(.20,.20,.20))*(.8+.35*st2); float lx=x+.66-1.32*.64; dc*=1.-.7*fine*(1.-smoothstep(.004,.010+px,abs(lx))); /* стулка й вузька стулка */ dc*=1.-.35*fine*(1.-smoothstep(.0,.012+px,abs(max(abs(x+.24)-.31,abs(y-1.2)-.82)))); dc=mix(dc,vec3(.42),fine*step(abs(lx+.07),.018)*step(abs(y-1.10),.15)); base=mix(base,dc,dd); base*=1.-.6*fine*(1.-smoothstep(.0,.03+px,abs(d))); cEm*=1.-dd;
          vec2 a=vec2(x+.02,y-1.55); float pn=0.; for(int i=0;i<3;i++){ float fi2=float(i),h3=fract(q*(91.+fi2*47.)); vec2 o=a-vec2(-.42+fi2*.24,(h3-.5)*.34); float pp=(1.-smoothstep(-px,px,max(abs(o.x)-.085,abs(o.y)-.12)))*step(.3,h3)*step(fi2,1.5+q2); base=mix(base,vec3(.66,.66,.62)*(1.-.45*step(.5,fract(o.y*24.))*step(abs(o.x),.065)*fine),pp*fine); }
          base=mix(base,vec3(.34,.35,.36),fine*step(max(abs(x-.86)-.07,abs(y-1.42)-.13),0.)); cEm+=vec3(.15,.5,1.)*fine*step(max(abs(x-.86)-.035,abs(y-1.49)-.018),0.)*.6; /* домофон */
          float lm=max(abs(x)-.13,abs(y-2.42)-.045),on=step(.12,q2); cEm+=vec3(1.,.80,.50)*(1.-smoothstep(-px,px,lm))*2.2*on*uNight; base=mix(base,vec3(.6),(1.-smoothstep(-px,px,lm))); cEm+=base*vec3(1.,.72,.40)*on*uNight*1.3*exp(-(x*x*.9+(y-2.2)*(y-2.2)*.55))*step(y,2.60);
          float kz=max(abs(x)-min(1.2,cw*.48),abs(y-2.70)-.10); base=mix(base,mix(vec3(.30,.29,.28)*(.8+.4*st2),vec3(.70,.76,.88),step(2.745,y)*uSn),1.-smoothstep(-px,px,kz)); } }
        /* білизна на мотузці перед лоджією панельки: у кожної господині своя */
        if(in0&&fi>.5&&st>1.5&&st<2.5&&fine>.02){ float cw=L/n,ci=floor(uv.x/cw),fx=(fract(uv.x/cw)-.5)*cw,m=mod(ci+floor(sd*7.),4.),r=h21(vec2(ci*5.3+2.,fi*3.9)+sd*31.); if(m>2.5&&r>.80&&mod(ci+floor(sd*11.),9.)>.5){ float x=fx/(cw*.86)+.5,ln=fh*.40+.05*(x-.5)*(x-.5)*4.,t=x*6.,k=floor(t),q=h21(vec2(k+ci*7.,r*90.)),w=(fract(t)-.5)*cw*.86/6.,hh=.26+.36*fract(q*13.),y=ln-fy; float sway=.02*sin(uTime*.9+k*1.7+r*40.)*y; float hw=(fract(q*5.)>.5?.105:.075)*(1.+.14*step(y,.13)*step(.5,fract(q*5.))); float cl=(1.-smoothstep(-px,px,max(abs(w+sway)-hw,max(-y,y-hh))))*step(.18,q)*step(0.,x)*step(x,1.); if(fract(q*29.)>.62) cl*=1.-step(hh*.38,y)*(1.-smoothstep(.010,.014+px,abs(w+sway))); /* штани */ vec3 c=q<.45?vec3(.62,.64,.66):q<.6?vec3(.13,.125,.12):.25+.13*cos(6.283*(.56+.36*fract(q*7.7)+vec3(0.,.33,.67))); c*=.78+.30*sin(w*70.+q*9.)*fine+.10; base*=1.-.30*fine*(1.-smoothstep(0.,.06,max(abs(w+sway+.03)-hw,max(-y,y-hh-.03))))*step(.18,q)*step(0.,x)*step(x,1.); base=mix(base,c,cl*fine); cEm*=1.-cl*fine; base=mix(base,vec3(.10),(1.-smoothstep(.004,.006+px,abs(y)))*step(0.,x)*step(x,1.)*fine*.8); } }
        // архітектурне підсвічування знизу
        if(n>.5&&(st>.5&&st<1.5&&fract(sd*37.)>.45||st>3.5&&st<4.5)){ float cw=L/max(n,1.); float bx=abs(fract(uv.x/cw+.5)-.5)*cw; float up=exp(-bx*bx*3.)*exp(-uv.y*.24)*smoothstep(.1,1.2,uv.y); cEm+=base*vec3(1.,.52,.2)*up*1.0; }
        base=mix(base,vec3(.7,.76,.9),smoothstep(.45,.1,uv.y+vn(uv*2.)*.3)*.8*uSn);
      } else if(K<.5){ // стіна визначного місця з архітектурною підсвіткою: vB = колір світла + згасання вгору
        float fo=.52+.30*dot(N0,normalize(vec3(.55,.25,.75)))+.22*abs(N0.x); base*=.88+.2*vn(vWP.xz*1.7+vWP.y*1.3); if(N0.y>.5) base=vB.w<-.5?mix(base*.62,whiteCol(vWP.xz),uSn*.55*smoothstep(.56,.74,fbm(vWP.xz*.9))) /* ходять і їздять: сніг лише латками */:capCol(base*.7,vWP.xz);
        cEm=base*vB.rgb*sd*fo*mix(1.,exp(-vA.y*vB.w),step(abs(N0.y),.5))*(N0.y>.5?.25:1.)*1.05; }
      else if(K<1.5){ // вікно: vB = ширина, висота, поділ
        vec2 uv=vA.xy; float w=vB.x,h=vB.y,my=abs(vB.w); float px=max(fwidth(uv.x),fwidth(uv.y))+1e-4, fine=1.-smoothstep(.10,.45,px); float bd=min(min(uv.x,w-uv.x),min(uv.y,h-uv.y));
        if(vB.w<0.){ vec2 q=vec2(uv.x-w*.5,uv.y-(h-w*.5)); if(q.y>0.){ bd=w*.5-length(q); if(bd<0.) discard; } }
        float mu=1.-smoothstep(.07,.07+px,bd); vec2 g=abs(fract(uv/vec2(w,h)*vec2(vB.z,my)+.5)-.5)*vec2(w/vB.z,h/my); mu=max(mu,(1.-smoothstep(.028,.028+px,min(g.x,g.y)))*fine);
        float mode=floor(sd), r=fract(sd), lit=mode>.5?1.:step(fract(r*7.31),.46); vec3 tint=mode>1.5?vec3(.92,.96,1.):mix(vec3(1.,.60,.26),vec3(1.,.80,.52),step(.6,fract(r*13.7))); if(mode<.5&&fract(r*31.7)>.9) tint=vec3(.6,.75,1.);
        float br=(mode>.5?.85:.40+.6*fract(r*91.3)); vec2 q=uv/vec2(w,h); float cu=mode>.5?0.:smoothstep(.26,.36,abs(q.x-.5)+.03*sin(uv.x*38.)*fine)*step(.4,fract(r*5.1)); vec3 e=tint*br*(.42+.62*q.y)*(.72+.5*vn(uv*1.6+r*60.)); if(mode>.5) e*=.75+.45*step(.5,vn(vec2(uv.x*2.6,floor(uv.y*1.7))+r*40.)); e=mix(e,tint*br*vec3(.5,.42,.36),cu);
        vec3 day=vec3(0.); if(mode>1.5&&h>2.&&uDetail>.5&&px<.12){ /* зала за склом: полиці, світильники, прилавок */ vec3 T=vec3(-N0.z,0.,N0.x); T*=sign(dot(dFdx(vWP),T)*dFdx(uv.x)+dot(dFdy(vWP),T)*dFdy(uv.x)+1e-9); vec3 r=vec3(dot(V3,T),V3.y,-dot(V3,N0)); r+=step(abs(r),vec3(1e-4))*1e-4; e=mix(e,shopIn(vec3(uv.x+w,uv.y+.3,0.),r,w*3.,h+.7,fract(sd*7.),3.,vec3(1.,.93,.82)),1.-smoothstep(.05,.12,px)); day=e*.10; }
        cEm=e*lit*(1.-mu)+base*mu*.12; base=mix(vec3(.012,.016,.026)+day,base*.8,mu); cR=mix(.08,.6,mu); }
      else if(K<2.5){ vec2 uv=vA.xy; if(sd<.5){ // мурал «Надії»: стрічки, що закручуються
          float X=1.-uv.x/84., Y=uv.y/24.; vec3 c=vec3(.80,.80,.78); /* зліва направо, як з площі: стрічки збігаються до скляної смуги й розлітаються */
          float R=clamp((X-.24)/.76,0.,1.), Lf=clamp((.27-X)/.27,0.,1.); for(int i=0;i<6;i++){ float k=float(i), a=fract(k*.618+.13); vec3 q=i==0||i==3?vec3(.10,.27,.60):i==1||i==4?vec3(.85,.26,.10):i==2?vec3(.94,.62,.12):vec3(.36,.52,.74);
            float yr=.03+.05*k+(.20+.13*k)*pow(R,1.5+.55*a)+.05*sin(R*5.+k*1.7), wr=.050*(.25+R*(1.15-.55*R))*(.7+.6*a), yl=.10+.14*k+(.30-.16*k)*Lf+.06*sin(Lf*4.+k*2.1), wl=.045*(1.-.6*Lf)*(.6+.8*a);
            c=mix(c,q,step(.262,X)*(1.-smoothstep(wr-.004,wr+.004,abs(Y-yr)))); c=mix(c,q,step(X,.262)*(1.-smoothstep(wl-.004,wl+.004,abs(Y-yl)))); }
          base=c*(.93+.09*vn(uv*2.)); cEm=base*vB.rgb*.40; }
        else { vec2 g=uv*vec2(.8,.75); float n1=vn(g),n2=vn(g*2.2+7.); float fig=smoothstep(.35,.65,abs(sin(uv.x*1.9+n1*5.))*.6+n2*.6); float rel=fig-smoothstep(.35,.65,abs(sin((uv.x+.16)*1.9+vn(g+vec2(.13,.1))*5.))*.6+vn(g*2.2+7.3)*.6); base*=.62+.5*fig; cEm=base*vB.rgb*(.42+rel*.9); } }
      else if(K<3.5){ base*=.8+.3*vn(vWP.xz*3.+vWP.y*2.); if(N0.y>.5) base=capCol(base*.7,vWP.xz); }
      else if(K<4.5){ vec2 uv=vA.xy; float id=sd; vec2 cell=vec2(mod(id,3.),floor(id/3.)); vec4 t=texture2D(uSigns,(cell+vec2(uv.x,uv.y))/vec2(3.,32.)); float fl=id>23.5?1.:1.-.7*step(.97,h21(vec2(floor(uTime*11.),id)))*step(17.5,mod(id*7.,20.)); if(id>23.5&&dot(vB.gba,vec3(1.))<.001&&(t.r<.04||!gl_FrontFacing)) discard; cEm=mix(base*.05*step(id,23.5)+vB.gba,mix(base,vec3(1.),.25*smoothstep(.06,.4,max(base.r,max(base.g,base.b))))*1.9*fl,t.r); base=vec3(.03); cR=.4; }
      else if(K<5.5){ cM=1.; cR=.24; base=vec3(1.,.62,.2); base=mix(base,vec3(.75,.8,.9),smoothstep(.72,.95,N0.y)*.8*uSn); cM*=1.-smoothstep(.72,.95,N0.y)*uSn; cEm=vec3(1.,.5,.15)*.05; }
      else if(K<6.5){ cM=.4; cR=.45; base=mix(base,vec3(.7,.76,.9),smoothstep(.6,.9,N0.y)*.85*uSn); }
      else if(K<7.5){ vec2 uv=vA.xy; float px=fwidth(uv.x)+1e-4,b,cv; if(uA2c>.5){ /* частка пікселя під ґратами: здалеку решітка тоншає, а не сиплеться */ float py=fwidth(uv.y)+1e-4; b=abs(fract(uv.x/.14)-.5)*.14; cv=mix(clamp((.014-b)/px+.5,0.,1.),.26,smoothstep(.035,.09,px)); cv=max(cv,max(clamp((uv.y-.86)/py+.5,0.,1.),clamp((.05-uv.y)/py+.5,0.,1.))); float cl=abs(length(vec2(fract(uv.x/.56)-.5,(uv.y-.5)/.56))-.36)*.56; cv=max(cv,mix(clamp((.012-cl)/max(px,py)+.5,0.,1.),0.,smoothstep(.03,.07,px))); if(cv<.06) discard; diffuseColor.a=cv; } else { float lk=exp2(min(6.,max(0.,ceil(log2(px/.03))))); b=abs(fract(uv.x/(.14*lk))-.5)*.14/(1.+.6*step(1.5,lk)); float rail=max(step(.86,uv.y),step(uv.y,.05)); float curl=smoothstep(.03,.0,abs(length(vec2(fract(uv.x/.56)-.5,(uv.y-.5)/.56))-.36)*.56-.004); if(px>.05) curl=0.; if(max(max(step(b,.014),rail),curl)<.5) discard; } cM=.6; cR=.5; base=uv.y>.9&&uSn>.5?vec3(.6,.66,.8):vec3(.02); }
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
  const ground = patch(std({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 3 }) /* край газону заходить під тротуар на тій самій висоті: газон завжди нижче, інакше вони рябіють */, { key: 'ground', fpars: SNOWFN + 'uniform float uDetail;', color: 'diffuseColor.rgb=snowCol(vWP.xz)*(.86+.2*fbm(vWP.xz*.03));', normal: snowN, emissive: 'totalEmissiveRadiance+=vec3(.9,.95,1.)*uSn*uSn*glint(vWP,V3)*(lampIrr(vWP,vec3(0.,1.,0.))*1.6+.05)*(1.-smoothstep(12.,45.,VD));' });
  const berm = patch(std({ side: THREE.DoubleSide }), { key: 'berm', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK; transformed.y*=mix(.18,1.,smoothstep(.15,.95,uSn));', fpars: SNOWFN + 'uniform float uDetail; varying float vK;',
    color: 'float dirt=smoothstep(.62,.0,vK)*(.35+.65*fbm(vWP.xz*2.5)); diffuseColor.rgb=mix(snowCol(vWP.xz),vec3(.16,.15,.15),dirt*.75);', normal: snowN });
  // ---------- тротуари / бруківка ----------
  const side = patch(std(), { key: 'side', vpars: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fpars: SNOWFN + REFL + 'varying float vK; uniform float uDetail; float sSn;',
    color: `vec2 q=vWP.xz; float a=.6; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; vec2 sz=mix(vec2(.24,.12),vec2(.13,.13),vK); vec2 g=q/sz; float px=max(length(vec2(dFdx(g.x),dFdy(g.x))),length(vec2(dFdx(g.y),dFdy(g.y)))),nr=1.-smoothstep(.12,.6,px); g.x+=mix(.5*mod(floor(g.y),2.),.35*h21(vec2(floor(g.y),3.)),vK); vec2 id=floor(g),f=.5-abs(fract(g)-.5); float ed=min(f.x*sz.x,f.y*sz.y),pw=px*sz.y,gr=(1.-smoothstep(.004,.009+pw,ed))*nr; float h1=mix(.5,h21(id),nr);
      /* сіра фігурна плитка з рудими смугами впоперек, у центрі — базальтова кістка */ float bnd=(1.-vK)*step(.5,h21(vec2(floor(vWP.x*.02),floor(vWP.z*.02))))*step(.86,fract((floor(q.x*1.)+.5)*.125)); vec3 st=mix(mix(vec3(.135,.130,.124),vec3(.165,.088,.070),bnd),vec3(.135,.112,.104),vK)*(.72+.42*h1)*(1.-gr*.6)*(.86+.28*vn(vWP.xz*1.3));
      float t=fbm(vWP.xz*.42); sSn=smoothstep(0.,.8,uSn)*smoothstep(.36+.1*vK,.62+.08*vK,t+.10*vn(vWP.xz*6.)); sSn=max(sSn,uSn*gr*(.30+.45*smoothstep(.25,.5,t))); sSn=max(sSn,uSn*.16*vn(vWP.xz*9.)); if(uAu>.005){ vec4 fl=fallen(vWP.xz,uAu*.62); st=mix(st,fl.rgb,fl.a); } diffuseColor.rgb=mix(st,snowCol(vWP.xz)*.92,sSn*.9);`,
    rough: 'roughnessFactor=mix(.45+.3*(1.-min(uWt,1.)),.95,sSn);',
    end: 'if(uReflOn>.5&&VD<120.){ float F=.03+.6*pow(1.-max(-V3.y,0.),5.); outgoingLight+=reflAt(vWP,vec2(vn(vWP.xz*9.)-.5)*.012,.8)*F*(1.-sSn)*.7*(1.-VD/120.); }' });
  // ---------- мокрий асфальт ----------
  const road = patch(std({ envMapIntensity: .25 }), { key: 'road', fpars: SNOWFN + REFL + 'float wet; float dust; vec3 rN; uniform float uDetail; float hg(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float gr(vec2 p){ p=mat2(.8,.6,-.6,.8)*p; vec2 i=mod(floor(p),4096.),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hg(i),hg(i+vec2(1,0)),f.x),mix(hg(i+vec2(0,1)),hg(i+vec2(1,1)),f.x),f.y); }' /* зерно без сітки: точний хеш і поворот */,
    color: `float big=fbm(vWP.xz*.055), md=fbm(vWP.xz*.5+3.); float nr=1.-smoothstep(6.,38.,VD);
      wet=min(1.,smoothstep(.40,.66,big*.65+md*.42)*min(uWt,1.)+max(0.,uWt-1.)*smoothstep(.25,.5,big*.5+md*.5)); float gn=mix(.5,gr(vWP.xz*38.),nr)+mix(0.,gr(vWP.zx*83.)-.5,nr*.6);
      vec3 as=vec3(.040,.042,.050)*(.62+.75*gn)*(.8+.4*md); float cr=1.-smoothstep(.0,.018,abs(vn(vWP.xz*.8+7.)-.5)); as*=1.-.5*cr*nr;
      as*=mix(1.,.5,wet); dust=smoothstep(.52,.80,fbm(vWP.xz*vec2(.35,.22)+40.)+.12*vn(vWP.xz*5.))*.42*min(uRs,1.); if(uRs>1.) dust=mix(dust,.93,clamp((uRs-1.)*(.55+1.1*fbm(vWP.xz*.35+9.)),0.,1.)); diffuseColor.rgb=mix(as,whiteCol(vWP.xz)*.8,dust); if(uAu>.005&&VD<70.){ vec4 fl=fallen(vWP.xz,uAu*.30); diffuseColor.rgb=mix(diffuseColor.rgb,fl.rgb*mix(1.,.6,wet),fl.a*(1.-smoothstep(40.,70.,VD))); }`,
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
      if(cl>7.5){ /* бруківка на всю ширину: камені рядами впоперек, сніг у швах, накатані колії */ float rw=floor(y/.165); vec2 q=vec2(x/.235+.5*mod(rw,2.)+.12*h21(vec2(rw,3.)),y/.165); vec2 id=floor(q),f=abs(fract(q)-.5); float r=h21(id),r2=h21(id+37.); float fn=1.-smoothstep(.05,.16,max(px,py)); float jn=max(smoothstep(.40,.47,f.x),smoothstep(.36,.45,f.y)); float dm=1.-.45*dot(f,f)*4.;
        vec3 st=mix(vec3(.155,.150,.150),vec3(.235,.215,.20),r); if(r2>.86) st=vec3(.27,.20,.17); st*=mix(1.,dm*(.82+.36*r2),fn); st*=.82+.34*fbm(vWP.xz*.35);
        float tr=smoothstep(.55,1.15,abs(abs(fract((x+hw)/3.6)-.5)*3.6-.8)), sn=smoothstep(.45,.95,fbm(vWP.xz*.8+5.)+.35*tr*uRs)*min(uRs,1.)*.85; sn=max(sn,smoothstep(hw-1.,hw-.15,abs(x)+(fbm(vWP.xz*1.4)-.5)*1.1)*min(uRs,1.)*.9); sn=max(sn,jn*fn*.62*min(uRs,1.));
        c=mix(mix(st,st*.42,jn*fn),whiteCol(vWP.xz)*.9,sn); A=1.; rS=max(sn,.35*jn*fn); }
      else if(cl>6.5){ float s=ln>.5?1.:smoothstep(.27-px,.27+px,abs(fract(x)-.5)); /* ln: 0 — зебра, 1 — суцільна фарба */ A=s*(.55+.4*smoothstep(.3,.6,fbm(vWP.xz*1.7))); A*=1.-.8*clamp(uRs-1.,0.,1.); }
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
  'АТБ', 'СІЛЬПО', 'РУКАВИЧКА', 'БЛИЗЕНЬКО', 'ТАВРІЯ В', 'СІМ23', 'THRASH!', 'EUROSPAR', 'METRO', 'ЕПІЦЕНТР', 'ВЕЛМАРТ', 'PANORAMA PLAZA', 'ГОТЕЛЬ НАДІЯ', 'РЕСТОРАН', 'НАДІЯ', 'NADIYA PALACE', 'ТЕАТР', 'ІМЕНІ ІВАНА ФРАНКА', 'РИНОК', 'ІВАНО-ФРАНКІВСЬК', 'МЕДИЧНИЙ УНІВЕРСИТЕТ', '1894', 'ЦЕНТРАЛЬНИЙ РИНОК', 'VELES MALL', 'TORBA', 'ЛЮМ’ЄР', 'МАРКЕТ',
  // друга черга (places2.ts); 59 — порожня клітка: нею світяться лампи й смуги
  'NADIYA', 'арсен', 'ELDORADO', 'ФОКСТРОТ', 'Профітроль', 'ОЩАДБАНК', 'ЕЛЬДОРАДО', 'МЕБЛІ', '', 'Сільпо', 'КОПІЙОЧКА', 'КАВ’ЯРНЯ', 'САЛОН КРАСИ', 'ДЕЛІКАТЕСИ', 'АВТОМИЙКА', 'HOTEL',
  // третя черга (places3.ts)
  'Пасаж Гартенберг', '1904', 'YOKI', 'УКРТЕЛЕКОМ', 'міксологія', 'ДЕСЯТКА', 'БІСТРО ДЕСЯТКА', 'otpbank', 'Сімі', 'POVERH', 'NIDO', 'ГОСТ бар', 'VINOTEKA', 'ДАЛІ БУДЕ', 'ШАМПАНЕРІЯ', 'OMNIVORE', 'MONO BAR', 'KURULTAI', 'БЛУД', 'Піцерія', 'ФРАНИК', 'THE SHARK BURGER',
  // четверта черга (places4.ts)
  'НОТАРІУС', 'ОБЛАСНА ФІЛАРМОНІЯ', 'ГОСТ', '— БАР —', 'P', 'УНІВЕРСИТЕТ', 'РЕНОВАЦІЯ'];
export function signTexture() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 4096; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#f00'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const F = ['700 84px "Helvetica Neue",Arial', 'italic 700 84px Georgia,serif', '800 78px "Arial Black",Arial', '600 84px "Trebuchet MS",Arial'];
  WORDS.forEach((w, i) => { const x = i % 3, y = i / 3 | 0; g.save(); g.translate(x * 512 + 256, 4096 - (y * 128 + 64)); g.font = i < 24 ? F[i % 4] : i === 38 || i === 39 || i === 60 ? 'italic 700 96px "Trebuchet MS",Arial' : i === 52 ? '900 118px "Arial Black",Arial' : i === 55 || i === 67 || i === 86 ? 'italic 700 100px Georgia,serif' : i === 71 || i === 77 ? '300 104px "Avenir Next","Helvetica Neue",Arial' : i === 90 ? '700 92px Optima,"Trebuchet MS",serif' : i === 91 || i === 92 ? '900 112px Rockwell,"Roboto Slab",Georgia,serif' : i === 75 ? '900 118px "Arial Rounded MT Bold","Arial Black",Arial' : '800 104px "Avenir Next","Helvetica Neue",Arial'; const m = g.measureText(w).width; g.scale(i < 24 ? Math.min(1, 470 / m) : Math.max(.3, Math.min(1.35, 496 / m)), 1); g.fillText(w, 0, 6); g.restore(); });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; U.uSigns.value = t; return t;
}
