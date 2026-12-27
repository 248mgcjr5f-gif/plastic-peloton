// Eigen nabewerking: contactschaduw (AO), macro-scherptediepte, gloed en kleurcorrectie.
// De scherptediepte zorgt ervoor dat alles er als een echte miniatuur uitziet.
import * as T from 'three';

const VS = 'varying vec2 uv_;void main(){uv_=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DEPTH = `uniform sampler2D tD;uniform float near,far;float lin(vec2 u){float z=texture2D(tD,u).x*2.-1.;return 2.*near*far/(far+near-z*(far-near));}`;
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
const pass = (fs, u) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 uv_;' + fs, uniforms: Object.fromEntries(Object.entries(u).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false });

export const QUALITY = [
  { name: 'Laag', dpr: .8, msaa: 0, shadow: 1024, ao: false, taps: 0 },
  { name: 'Middel', dpr: 1, msaa: 2, shadow: 2048, ao: false, taps: 18 },
  { name: 'Hoog', dpr: 1.5, msaa: 4, shadow: 2048, ao: true, taps: 32 },
  { name: 'Ultra', dpr: 2, msaa: 4, shadow: 4096, ao: true, taps: 48 },
];

export class Post {
  constructor(renderer) {
    this.r = renderer; this.focus = 18; this.aperture = 1; this.grade = { sat: 1.06, tint: new T.Color(1, 1, 1), lift: 0, exposure: 1, vig: .55 };
    const v2 = () => new T.Vector2();
    this.mAO = pass(`${DEPTH}uniform mat4 pi;uniform vec2 px;uniform float ps;
      vec3 vp(vec2 u){float d=lin(u);vec4 p=pi*vec4(u*2.-1.,0.,1.);vec3 r=p.xyz/p.w;return r*(d/-r.z);}
      void main(){vec3 p=vp(uv_);if(-p.z>90.){gl_FragColor=vec4(1.);return;}
      vec3 l=p-vp(uv_-vec2(px.x,0.)),r=vp(uv_+vec2(px.x,0.))-p,b=p-vp(uv_-vec2(0.,px.y)),t=vp(uv_+vec2(0.,px.y))-p;
      vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
      float a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,o=0.;
      for(int i=0;i<14;i++){float f=(float(i)+.5)/14.,R=.95*f,a=a0+float(i)*2.39996;vec2 u=uv_+vec2(cos(a),sin(a))*R*ps/-p.z*vec2(px.x/px.y,1.);
        vec3 v=vp(u)-p;float d=length(v)+1e-4;o+=max(0.,dot(n,v)/d-.12)*smoothstep(1.9,.2,d);}
      gl_FragColor=vec4(vec3(clamp(1.-o/14.*2.3,0.,1.)),1.);}`, { tD: null, near: 1, far: 1, pi: new T.Matrix4(), px: v2(), ps: 1 });
    this.mBlur = pass(`${DEPTH}uniform sampler2D tA;uniform vec2 d;void main(){float c=lin(uv_),s=0.,w=0.;for(int i=-4;i<=4;i++){vec2 u=uv_+d*float(i);float k=exp(-float(i*i)/9.)*max(0.,1.-abs(lin(u)-c)*2.5/(1.+c*.03));s+=texture2D(tA,u).x*k;w+=k;}gl_FragColor=vec4(vec3(s/max(w,1e-4)),1.);}`, { tD: null, near: 1, far: 1, tA: null, d: v2() });
    this.mDof = pass(`${DEPTH}uniform sampler2D tS,tA;uniform vec2 px;uniform float focus,ap,ao;
      float coc(float d){float r=(d-focus);float dead=focus*.26;float k=max(0.,abs(r)-dead)*sign(r);return clamp(k/d*ap*(r<0.?1.1:1.),-1.,1.);}
      vec3 col(vec2 u){vec3 c=min(texture2D(tS,u).rgb,vec3(24.));return ao>0.?c*mix(vec3(1.),vec3(texture2D(tA,u).x),ao):c;}
      void main(){vec3 c=col(uv_);
      #if TAPS>0
      float cd=lin(uv_),cc=abs(coc(cd)),t=1.;const float M=float(MAXR);
      float a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832;
      for(int i=0;i<TAPS;i++){float r=sqrt((float(i)+.5)/float(TAPS));a+=2.39996;vec2 u=uv_+vec2(cos(a),sin(a))*r*M*px;float sd=lin(u),s=abs(coc(sd));if(sd>cd)s=min(s,cc*2.);float m=smoothstep(r-.12,r+.12,s);c+=mix(c/t,col(u),m);t+=1.;}
      c/=t;
      #endif
      gl_FragColor=vec4(c,1.);}`, { tD: null, near: 1, far: 1, tS: null, tA: null, px: v2(), focus: 18, ap: 1, ao: 1 });
    this.mPre = pass(`uniform sampler2D tS;uniform vec2 px;void main(){vec3 c=vec3(0.);float w=0.;for(int x=0;x<2;x++)for(int y=0;y<2;y++){vec3 s=texture2D(tS,uv_+(vec2(x,y)*2.-1.)*px).rgb;float l=max(s.r,max(s.g,s.b)),k=1./(1.+l);c+=s*smoothstep(.9,2.2,l)*k;w+=k;}gl_FragColor=vec4(c/w,1.);}`, { tS: null, px: v2() });
    this.mDown = pass(`uniform sampler2D tS;uniform vec2 px;void main(){vec3 c=texture2D(tS,uv_).rgb*4.;c+=texture2D(tS,uv_+px).rgb+texture2D(tS,uv_-px).rgb+texture2D(tS,uv_+vec2(px.x,-px.y)).rgb+texture2D(tS,uv_-vec2(px.x,-px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}`, { tS: null, px: v2() });
    this.mUp = pass(`uniform sampler2D tS;uniform vec2 px;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(tS,uv_+vec2(x,y)*px).rgb*float((2-abs(x))*(2-abs(y)));gl_FragColor=vec4(c/16.*.8,1.);}`, { tS: null, px: v2() }); this.mUp.blending = T.AdditiveBlending; this.mUp.transparent = true;
    this.mOut = pass(`uniform sampler2D tS,tB;uniform float ex,sat,vig,lift,time,asp;uniform vec3 tint;
      vec3 aces(vec3 v){v*=.6;mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);v=a*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(b*v,0.,1.);}
      void main(){vec3 c=texture2D(tS,uv_).rgb+texture2D(tB,uv_).rgb*.22;c*=ex*tint;vec2 q=(uv_-.5)*vec2(mix(1.,asp,.35),1.);c*=1.-vig*smoothstep(.12,.85,dot(q,q)*1.7);c=aces(c*1.55);
      c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat);c=mix(c,c*c*(3.-2.*c),.22)+lift*(1.-c);
      c+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5)*.016;gl_FragColor=vec4(c,1.);}`, { tS: null, tB: null, ex: 1, sat: 1, vig: .5, lift: 0, time: 0, asp: 1, tint: new T.Color() });
    this.set(2);
  }
  set(q) { this.q = q; this.Q = QUALITY[q]; if (this.w) this.size(this.w, this.h); }
  size(w, h) {
    this.w = w; this.h = h; const Q = this.Q, dpr = Math.min(window.devicePixelRatio || 1, Q.dpr); this.r.setPixelRatio(dpr); this.r.setSize(w, h, false);
    const W = Math.max(2, w * dpr | 0), H = Math.max(2, h * dpr | 0), o = { type: T.HalfFloatType, depthBuffer: false };
    for (const k of ['rs', 'ra', 'rb', 'rd']) this[k]?.dispose(); this.mips?.forEach(m => m.dispose());
    this.rs = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: Q.msaa }); this.rs.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType);
    this.ra = new T.WebGLRenderTarget(W >> 1, H >> 1, { depthBuffer: false }); this.rb = this.ra.clone(); this.rd = new T.WebGLRenderTarget(W, H, o); this.mips = [];
    for (let i = 1; i <= 6; i++) this.mips.push(new T.WebGLRenderTarget(Math.max(2, W >> i), Math.max(2, H >> i), o));
    this.mDof.defines = { TAPS: Q.taps, MAXR: Math.max(6, Math.round(H * .017)).toFixed(1) }; this.mDof.needsUpdate = true; this.W = W; this.H = H;
  }
  draw(m, rt) { quad.material = m; this.r.setRenderTarget(rt); this.r.render(qs, qc); }
  render(scene, cam, t) {
    const r = this.r, { W, H } = this; r.setRenderTarget(this.rs); r.clear(); r.render(scene, cam); r.autoClear = false;
    for (const m of [this.mAO, this.mBlur, this.mDof]) { m.uniforms.tD.value = this.rs.depthTexture; m.uniforms.near.value = cam.near; m.uniforms.far.value = cam.far; }
    if (this.Q.ao) {
      const u = this.mAO.uniforms; u.pi.value.copy(cam.projectionMatrixInverse); u.px.value.set(2 / W, 2 / H); u.ps.value = cam.projectionMatrix.elements[5] * .5; this.draw(this.mAO, this.ra);
      const b = this.mBlur.uniforms; b.tA.value = this.ra.texture; b.d.value.set(2 / W, 0); this.draw(this.mBlur, this.rb); b.tA.value = this.rb.texture; b.d.value.set(0, 2 / H); this.draw(this.mBlur, this.ra);
    }
    const d = this.mDof.uniforms; d.tS.value = this.rs.texture; d.tA.value = this.ra.texture; d.ao.value = this.Q.ao ? .9 : 0; d.px.value.set(1 / W, 1 / H); d.focus.value = this.focus; d.ap.value = this.aperture; this.draw(this.mDof, this.rd);
    const M = this.mips; this.mPre.uniforms.tS.value = this.rd.texture; this.mPre.uniforms.px.value.set(1 / W, 1 / H); this.draw(this.mPre, M[0]);
    for (let i = 1; i < M.length; i++) { this.mDown.uniforms.tS.value = M[i - 1].texture; this.mDown.uniforms.px.value.set(1 / M[i - 1].width, 1 / M[i - 1].height); this.draw(this.mDown, M[i]); }
    for (let i = M.length - 1; i > 0; i--) { this.mUp.uniforms.tS.value = M[i].texture; this.mUp.uniforms.px.value.set(1 / M[i].width, 1 / M[i].height); this.draw(this.mUp, M[i - 1]); }
    const o = this.mOut.uniforms, g = this.grade; o.tS.value = this.rd.texture; o.tB.value = M[0].texture; o.ex.value = g.exposure; o.sat.value = g.sat; o.vig.value = g.vig; o.lift.value = g.lift; o.tint.value.copy(g.tint); o.time.value = t % 10; o.asp.value = W / H; this.draw(this.mOut, null);
    r.autoClear = true;
  }
}
