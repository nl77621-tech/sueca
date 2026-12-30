// The 3D table: a real lit scene seen from your chair. Your own hand stays flat on the screen (app.js);
// everything on the table is here. All 40 cards exist all the time and only ever move, as at a real table.
// Frames are drawn only while something moves, so a quiet table costs the phone nothing.
// One unit is the width of a card. x is right, y is up, z is towards you; the middle of the cloth is 0,0,0.
import * as T from './vendor/three.js';

const V = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
const AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
const rot = (a, ang) => Q().setFromAxisAngle(a, ang), DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const smooth = k => k * k * (3 - 2 * k), out3 = k => 1 - (1 - k) ** 3, inOut = k => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
const wob = (c, k) => (((c * 37 + k * 17) % 13) - 6) / 6;
const THICK = .014, CH = 1.4;

/* ---------- looks ---------- */
const LOOKS = {
  night: { cloth: [.016, .046, .165], deep: [.005, .016, .068], thread: [.86, .60, .24], rail: 'leather', railCol: 0x1b1f2a, wallLow: '#22345e', wallHi: 0x2a2f3c, lamp: 0xffb868, key: 0xfff5ea, cool: 0x7fa6ff, wood: [[.030, .017, .010], [.115, .062, .034]] },
  tasca: { cloth: [.012, .125, .062], deep: [.003, .045, .022], thread: [.90, .72, .36], rail: 'wood', railCol: 0xffffff, wallLow: '#1f45ae', wallHi: 0xa08f78, lamp: 0xffb060, key: 0xfff2e2, cool: 0xffb070, wood: [[.060, .024, .010], [.300, .125, .048]] },
  tile: { cloth: [.8, .8, .8], deep: [.5, .5, .5], thread: [.10, .20, .60], rail: 'wood', railCol: 0xffffff, wallLow: '#1f45ae', wallHi: 0xc9b896, lamp: 0xffc888, key: 0xfff4e6, cool: 0x9fc4ff, wood: [[.090, .040, .018], [.420, .205, .092]] },
};

/* ---------- textures painted by the graphics chip, once ---------- */
const NOISE = `
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p,vec2 w){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 a=mod(i,w),b=mod(i+1.,w);return mix(mix(h1(a),h1(vec2(b.x,a.y)),f.x),mix(h1(vec2(a.x,b.y)),h1(b),f.x),f.y);}
float fbm(vec2 p,vec2 w){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p,w);p*=2.;w*=2.;a*=.5;}return s;}`;
const FRAGS = {
  // the whole cloth, with its woven border and the shade the rail throws on it
  cloth: `uniform vec3 cloth,deep,thread;uniform vec2 half_;uniform float rad;
    float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    void main(){vec2 p=(vUv-.5)*2.*half_*1.02;float d=box(p,half_,rad);vec2 W=vec2(4096.);
      float weave=ns(p*vec2(95.,34.),W)*.5+ns(p*vec2(34.,95.)+31.,W)*.5,cloud=fbm(p*.9+7.,W),nap=fbm(p*vec2(5.,2.2)+3.,W);
      vec3 c=mix(deep,cloth,.62+.5*cloud)*(.70+.42*weave+.22*(nap-.5));
      float line=abs(d+.15)-.0045;c=mix(c,thread*(.55+.35*weave),smoothstep(.006,-.001,line)*.62);
      c*=1.-.62*exp(d*9.)-.22*exp(d*2.2);gl_FragColor=vec4(c,1.);}`,
  // a table top of hand-painted tiles: grout, glaze pooling at the edges
  tiles: `uniform sampler2D art;uniform vec2 half_;uniform float rad;
    float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
    void main(){vec2 p=(vUv-.5)*2.*half_*1.02;float d=box(p,half_,rad);vec2 t=p/.92+.5,f=fract(t),i=floor(t);
      vec2 e=min(f,1.-f);float g=min(e.x,e.y);vec3 c=texture2D(art,f).rgb;float v=h1(i+3.);
      c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),.08)*(.90+.14*v);c*=.90+.12*fbm(p*3.,vec2(4096.));c*=mix(.72,1.,smoothstep(.0,.07,g));
      c=mix(vec3(.30,.27,.23)*(.8+.3*ns(p*40.,vec2(4096.))),c,smoothstep(.012,.020,g));
      c*=1.-.55*exp(d*8.)-.18*exp(d*2.);gl_FragColor=vec4(c,1.);}`,
  tilesN: `void main(){vec2 f=fract(vUv);vec2 e=min(f,1.-f);float h=.055;vec2 n=vec2(0.);
      n.x=(smoothstep(.0,h,f.x)-smoothstep(.0,h,1.-f.x))==0.?0.:0.;
      n.x-=(1.-smoothstep(.01,h,f.x))*.75;n.x+=(1.-smoothstep(.01,h,1.-f.x))*.75;n.y-=(1.-smoothstep(.01,h,f.y))*.75;n.y+=(1.-smoothstep(.01,h,1.-f.y))*.75;
      n+=(vec2(fbm(vUv*5.,vec2(5.)),fbm(vUv*5.+9.,vec2(5.)))-.5)*.16;gl_FragColor=vec4(normalize(vec3(n,1.))*.5+.5,1.);}`,
  clothN: `float H(vec2 u){return ns(u*vec2(128.,48.),vec2(128.,48.))*.5+ns(u*vec2(48.,128.)+vec2(7.,3.),vec2(48.,128.))*.5+.35*fbm(u*16.,vec2(16.));}
    void main(){float e=1./512.;vec2 g=vec2(H(vUv+vec2(e,0.))-H(vUv-vec2(e,0.)),H(vUv+vec2(0.,e))-H(vUv-vec2(0.,e)));gl_FragColor=vec4(normalize(vec3(-g*1.5,1.))*.5+.5,1.);}`,
  // wood along x: growth rings pulled out into grain, with pores
  wood: `uniform vec3 a,b;void main(){vec2 u=vUv;float warp=fbm(u*vec2(3.,4.),vec2(3.,4.));float ring=fract(u.y*7.+warp*2.6+.35*fbm(u*vec2(6.,18.),vec2(6.,18.)));
      ring=smoothstep(0.,.75,ring)*(1.-smoothstep(.88,1.,ring));float fine=ns(u*vec2(24.,420.),vec2(24.,420.)),pore=smoothstep(.70,.96,ns(u*vec2(48.,560.)+5.,vec2(48.,560.)));
      vec3 c=mix(a,b,clamp(.18+.62*ring+.34*(fine-.4)+.5*(fbm(u*vec2(2.,5.)+2.,vec2(2.,5.))-.5),0.,1.));c*=1.-.45*pore;gl_FragColor=vec4(c,1.);}`,
  leatherN: `vec2 cell(vec2 u,float n){vec2 p=u*n,i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y),k=mod(i+o,n);vec2 q=o+vec2(h1(k),h1(k+17.))-f;float d=dot(q,q);if(d<a){b=a;a=d;}else if(d<b)b=d;}return vec2(sqrt(a),sqrt(b));}
    float H(vec2 u){vec2 c=cell(u,34.),k=cell(u+.31,13.);return smoothstep(.02,.34,c.y-c.x)*.8+smoothstep(.0,.16,k.y-k.x)*.35+.18*fbm(u*40.,vec2(40.));}
    void main(){float e=1./640.;vec2 g=vec2(H(vUv+vec2(e,0.))-H(vUv-vec2(e,0.)),H(vUv+vec2(0.,e))-H(vUv-vec2(0.,e)));gl_FragColor=vec4(normalize(vec3(-g*.85,1.))*.5+.5,1.);}`,
};
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

/* ---------- shapes ---------- */
// A card: a rounded sheet with enough points to bend. aSide 0 face, 1 back, 2 edge.
function cardGeometry() {
  const r = .085, hx = .5, hy = CH / 2, K = 10, ys = [];
  for (let i = 0; i <= 5; i++) ys.push(-hy + r * (1 - Math.cos(i / 5 * Math.PI / 2)));
  for (let i = 1; i < 12; i++) ys.push(-hy + r + (2 * hy - 2 * r) * i / 12);
  for (let i = 5; i >= 0; i--) ys.push(hy - r * (1 - Math.cos(i / 5 * Math.PI / 2)));
  const half = y => { const d = Math.max(0, Math.abs(y) - (hy - r)); return hx - r + Math.sqrt(Math.max(0, r * r - d * d)); };
  const P = [], N = [], U = [], S = [], I = [], row = K + 1;
  for (const side of [0, 1]) {
    const o = P.length / 3, z = side ? -THICK / 2 : THICK / 2;
    for (const y of ys) for (let k = 0; k <= K; k++) { const x = (k / K * 2 - 1) * half(y); P.push(x, y, z); N.push(0, 0, side ? -1 : 1); U.push(side ? .5 - x : x + .5, y / CH + .5); S.push(side); }
    for (let j = 0; j < ys.length - 1; j++) for (let k = 0; k < K; k++) { const a = o + j * row + k, b = a + 1, c = a + row, d = c + 1; side ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); }
  }
  const rim = []; ys.forEach(y => rim.push([half(y), y])); [...ys].reverse().forEach(y => rim.push([-half(y), y]));
  const o = P.length / 3;
  rim.forEach(([x, y], i) => { const [ax, ay] = rim[(i - 1 + rim.length) % rim.length], [bx, by] = rim[(i + 1) % rim.length], l = Math.hypot(bx - ax, by - ay) || 1; for (const z of [THICK / 2, -THICK / 2]) { P.push(x, y, z); N.push((by - ay) / l, -(bx - ax) / l, 0); U.push(.5, .5); S.push(2); } });
  for (let i = 0; i < rim.length; i++) { const a = o + i * 2, b = o + ((i + 1) % rim.length) * 2; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(U), 2)); g.setAttribute('aSide', new T.BufferAttribute(new Float32Array(S), 1)); g.setIndex(I); return g;
}
// A moulding: the profile [out, up] carried round a rounded rectangle.
function moulding(hw, hd, r, prof, ustep = 1) {
  const path = [], C = 14, line = (x0, z0, x1, z1, nx, nz, n) => { for (let i = 0; i < n; i++) path.push([lerp(x0, x1, i / n), lerp(z0, z1, i / n), nx, nz]); };
  const arc = (cx, cz, a0) => { for (let i = 0; i < C; i++) { const a = a0 + i / C * Math.PI / 2; path.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } };
  const n = 8; line(hw, -hd + r, hw, hd - r, 1, 0, n); arc(hw - r, hd - r, 0); line(hw - r, hd, -hw + r, hd, 0, 1, n); arc(-hw + r, hd - r, Math.PI / 2); line(-hw, hd - r, -hw, -hd + r, -1, 0, n); arc(-hw + r, -hd + r, Math.PI); line(-hw + r, -hd, hw - r, -hd, 0, -1, n); arc(hw - r, -hd + r, -Math.PI / 2); path.push(path[0]);
  const P = [], U = [], I = [], M = prof.length; let u = 0, v = [0]; for (let j = 1; j < M; j++) v.push(v[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]));
  path.forEach(([x, z, nx, nz], i) => { if (i) { const q = path[i - 1], m = prof[M >> 1][0]; u += Math.hypot(x + nx * m - q[0] - q[2] * m, z + nz * m - q[1] - q[3] * m); } prof.forEach(([ox, y], j) => { P.push(x + nx * ox, y, z + nz * ox); U.push(u / ustep, v[j] / ustep); }); });
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + 1, c = a + M, d = c + 1; I.push(a, c, b, b, c, d); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); g.computeVertexNormals();
  { const nn = g.attributes.normal, e = (path.length - 1) * M; for (let j = 0; j < M; j++) { const x = nn.getX(j) + nn.getX(e + j), y = nn.getY(j) + nn.getY(e + j), z = nn.getZ(j) + nn.getZ(e + j), l = Math.hypot(x, y, z) || 1; nn.setXYZ(j, x / l, y / l, z / l); nn.setXYZ(e + j, x / l, y / l, z / l); } }
  return g;
}
// The table top: a flat rounded rectangle, mapped edge to edge.
function slab(hw, hd, r) {
  const P = [0, 0, 0], U = [.5, .5], N = [0, 1, 0], I = [], add = (x, z) => { P.push(x, 0, z); U.push(x / ((hw - .06) * 2.04) + .5, .5 - z / ((hd - .06) * 2.04)); N.push(0, 1, 0); };
  for (const [cx, cz, a0] of [[hw - r, hd - r, 0], [-hw + r, hd - r, 1], [-hw + r, -hd + r, 2], [hw - r, -hd + r, 3]]) for (let i = 0; i <= 16; i++) { const a = (a0 + i / 16) * Math.PI / 2; add(cx + Math.cos(a) * r, cz + Math.sin(a) * r); }
  const n = P.length / 3 - 1; for (let i = 0; i < n; i++) I.push(0, 1 + (i + 1) % n, 1 + i);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(U), 2)); g.setIndex(I); return g;
}
const curve = (pts, n) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } } o.push(pts.at(-1)); return o; };

/* ---------- the scene ---------- */
export class Scene3D {
  constructor(canvas, { still = false, onSlow = () => {}, onLost = () => {}, tile = '', keep = false } = {}) {
    this.still = still; this.onSlow = onSlow; this.keep = keep; this.tile = tile; this.canvas = canvas;
    const R = this.R = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false });
    R.toneMapping = T.NeutralToneMapping; R.toneMappingExposure = .92; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false;
    this.onLost = e => { e.preventDefault(); this.dead = true; onLost(); }; canvas.addEventListener('webglcontextlost', this.onLost);
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(45, 1, .1, 60);
    this.table = new T.Group(); this.scene.add(this.table); this.junk = []; this.dpr = Math.min(3, devicePixelRatio || 1); this.push = 0; this.pushTo = 0; this.times = []; this.queue = [];
    this.baker = { scene: new T.Scene(), cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad: new T.Mesh(new T.PlaneGeometry(2, 2)) }; this.baker.scene.add(this.baker.quad); this.baker.quad.frustumCulled = false;
    this.lights(); this.deckOfCards(); this.loop = this.loop.bind(this);
  }
  bake(frag, w, h, uniforms = {}, { color = false, repeat = false, type } = {}) {
    const rt = new T.WebGLRenderTarget(w, h, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, type: type || T.UnsignedByteType });
    if (color && !type) rt.texture.colorSpace = T.SRGBColorSpace;
    const m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 vUv;${NOISE}${frag}`, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), depthTest: false, depthWrite: false, toneMapped: false });
    this.baker.quad.material = m; const was = this.R.toneMapping; this.R.toneMapping = T.NoToneMapping; this.R.setRenderTarget(rt); this.R.render(this.baker.scene, this.baker.cam); this.R.setRenderTarget(null); this.R.toneMapping = was; m.dispose();
    rt.texture.anisotropy = Math.min(8, this.R.capabilities.getMaxAnisotropy()); if (repeat) rt.texture.wrapS = rt.texture.wrapT = T.RepeatWrapping;
    return rt;
  }
  lights() {
    const s = this.scene, L = this.L = {};
    L.key = new T.SpotLight(0xffffff, 1, 0, .62, .75, 0); L.key.castShadow = true; L.key.shadow.mapSize.set(1536, 1536); L.key.shadow.radius = 3.2; L.key.shadow.bias = -.0004; L.key.shadow.normalBias = .012; s.add(L.key, L.key.target);
    L.rim = new T.DirectionalLight(0xffffff, .5); L.rim.position.set(-3, 3.2, -6); s.add(L.rim);
    L.fill = new T.HemisphereLight(0xffffff, 0x201812, .28); s.add(L.fill);
  }
  environment(k) { // what polished things reflect: a warm lamp overhead, a cool window, a dark room
    const e = new T.Scene(), box = (w, h, d, x, y, z, c, i) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); e.add(m); };
    box(30, 16, 30, 0, 4, 0, 0x2a2320, .42); box(3.4, .1, 3.4, 0, 9, -1.5, k.key, 20); box(7, .1, 1.2, 0, 10, 5, k.lamp, 1.1); box(.1, 5, 4, -13, 5, -3, k.cool, 5); box(5, 3, .1, 6, 5, -13, k.lamp, 2.6); box(4, 2.4, .1, -5, 5, -13, k.lamp, 2.2); box(.1, 4, 5, 13, 4, 1, k.lamp, 1.8);
    const g = new T.PMREMGenerator(this.R), rt = g.fromScene(e, .035); g.dispose(); e.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return rt;
  }

  /* ---- cards ---- */
  deckOfCards() {
    const n = 40, g = cardGeometry(), A = this.A = { face: new Float32Array(n * 2), bend: new Float32Array(n * 4) };
    this.aFace = new T.InstancedBufferAttribute(A.face, 2); this.aBend = new T.InstancedBufferAttribute(A.bend, 4); for (const a of [this.aFace, this.aBend]) a.setUsage(T.DynamicDrawUsage);
    g.setAttribute('aFace', this.aFace); g.setAttribute('aBend', this.aBend); // face: which picture, glow. bend: across, along, how flat-lit, dimming
    const bend = `attribute vec2 aFace;attribute vec4 aBend;attribute float aSide;`;
    const U = this.U = { atlas: { value: null }, glow: { value: new T.Color(0xf5a524) } };
    const nrm = '#include <beginnormal_vertex>\nobjectNormal=aSide>1.5?objectNormal:normalize(objectNormal+(aSide>.5?-1.:1.)*vec3(-2.*aBend.x*position.x,-2.*aBend.y*position.y,0.));';
    const pos = '#include <begin_vertex>\ntransformed.z+=aBend.x*(position.x*position.x-.08)+aBend.y*(position.y*position.y-.16);';
    const m = this.cardMat = new T.MeshPhysicalMaterial({ roughness: .58, clearcoat: .14, clearcoatRoughness: .4, envMapIntensity: .32 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${bend}varying vec2 vCard;varying vec4 vInk;`).replace('#include <beginnormal_vertex>', nrm).replace('#include <begin_vertex>', `${pos}\nfloat pic=aSide>.5?40.:aFace.x;vCard=(vec2(mod(pic,7.),floor(pic/7.))+clamp(vec2(uv.x,1.-uv.y),.004,.996))/vec2(7.,6.);vInk=vec4(aBend.z,aSide,aFace.y,aBend.w);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D atlas;uniform vec3 glow;varying vec2 vCard;varying vec4 vInk;')
        .replace('#include <map_fragment>', 'vec3 ink=texture2D(atlas,vCard).rgb;if(vInk.y>1.5)ink=vec3(.72,.73,.76);diffuseColor.rgb=ink*.90;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=ink*.05+glow*vInk.z*(vInk.y>1.5?1.6:.10);')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,sRGBTransferOETF(vec4(ink,1.)).rgb,max(vInk.x,vInk.y<.5?.30:0.));gl_FragColor.rgb*=1.-vInk.w;');
    };
    const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    d.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${bend}`).replace('#include <begin_vertex>', pos); };
    const I = this.inst = new T.InstancedMesh(g, m, n); I.instanceMatrix.setUsage(T.DynamicDrawUsage); I.castShadow = I.receiveShadow = true; I.customDepthMaterial = d; I.frustumCulled = false; this.scene.add(I);
    this.cards = Array.from({ length: n }, (_, i) => ({ i, c: -1, at: 'deck', p: V(0, 0, 0), q: Q(), s: 1, bx: 0, by: 0, flat: 0, dim: 0, glow: 0, fly: null })); this.dirty = true;
  }
  // One picture holding all 40 faces and the back, so the whole deck is a single draw.
  atlas(picture) {
    const first = picture(0); if (!first?.naturalWidth) return false;
    const w = Math.min(292, Math.round(first.naturalWidth / 1.06)), h = Math.round(w * 1.4), cv = document.createElement('canvas'); cv.width = w * 7; cv.height = h * 6; const g = cv.getContext('2d');
    for (let c = 0; c <= 40; c++) { const p = picture(c === 40 ? 'b' : c); if (!p?.naturalWidth) return false; const u = p.naturalWidth / 106, x = c % 7 * w, y = (c / 7 | 0) * h; g.fillStyle = '#fff'; g.fillRect(x, y, w, h); g.drawImage(p, 3 * u, 3 * u, 100 * u, 140 * u, x, y, w, h); }
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = Math.min(16, this.R.capabilities.getMaxAnisotropy()); t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
    this.U.atlas.value?.dispose(); this.U.atlas.value = t; this.wake(); return true;
  }

  /* ---- fitting the scene to the screen ---- */
  resize(G, look, tileArt) {
    const id = [G.W, G.H, G.cy | 0, look, this.dpr].join(); const land = G.W > G.H * 1.05, short = G.land;
    this.G = G; const s = this.unit = G.w * G.ts * (short ? .96 : .94), phi = (short ? 48 : land ? 48 : 54) * DEG, f = this.f = short ? 600 : land ? G.H * 1.02 : G.W * 1.06;
    this.phi = phi; this.dist = f / s;
    const deep = px => px * this.dist / (f * Math.sin(phi) - px * Math.cos(phi)), top = short ? G.bar + 26 : G.bar + 100;
    // A card table is square: as deep as it is wide, give or take what the screen allows.
    const room = clamp((G.W / 2 - (short ? G.W * .1 : 26)) / s - .42, 2.0, 9), far = clamp(deep(G.cy - top), 1.9, 4.6), hw = Math.min(room, land ? far * (short ? 1.45 : 1.12) : 9), hd = Math.min(far, hw * 1.14);
    if (land) { const x = (hw + .62) * s + (short ? 52 : 34); G.seat[1].x = Math.min(G.seat[1].x, G.cx + x); G.seat[3].x = Math.max(G.seat[3].x, G.cx - x); }
    if (this.id === id) return; this.id = id; this.R.setPixelRatio(this.dpr); this.R.setSize(G.W, G.H, false); this.view();
    const k = LOOKS[look] || LOOKS.night, same = this.built === [look, hw.toFixed(2), hd.toFixed(2)].join(); this.hw = hw; this.hd = hd;
    if (!same) { this.built = [look, hw.toFixed(2), hd.toFixed(2)].join(); this.build(k, look, tileArt); }
    this.room(k, tileArt); this.seat(); this.place(); this.wake();
  }
  view() { // the lens is shifted, so the middle of the cloth sits where the layout wants it without tipping the camera
    const { W, H, cx, cy } = this.G, c = this.cam, z = 1 - this.push * .07, d = this.dist * z, n = .3, k = n / this.f;
    c.position.set(0, Math.sin(this.phi) * d, Math.cos(this.phi) * d); c.up.set(0, 1, 0); c.lookAt(0, 0, 0); c.updateMatrixWorld();
    c.projectionMatrix.makePerspective(-cx * k, (W - cx) * k, cy * k, -(H - cy) * k, n, 70, c.coordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  ray(x, y) { const o = this.cam.position, d = V((x - this.G.cx) / this.f, -(y - this.G.cy) / this.f, -1).applyQuaternion(this.cam.quaternion); return { o, d }; }
  onPlane(x, y, h) { const { o, d } = this.ray(x, y), t = (h - o.y) / d.y; return o.clone().addScaledVector(d, t); }
  screen(v) { const p = v.clone().project(this.cam); return { x: (p.x + 1) / 2 * this.G.W, y: (1 - p.y) / 2 * this.G.H }; }

  toss(...x) { this.junk.push(...x); return x[0]; }
  build(k, look, tileArt) {
    this.junk.forEach(x => x.dispose()); this.junk = []; this.table.clear();
    const { hw, hd } = this, r = Math.min(hw, hd) * .25, env = this.toss(this.environment(k)); this.scene.environment = env.texture; this.scene.environmentIntensity = .62; this.rad = r;
    const px = Math.min(2048, 512 * Math.ceil(hw)), tileTop = look === 'tile' && tileArt;
    const map = this.toss(this.bake(FRAGS[tileTop ? 'tiles' : 'cloth'], px, Math.min(2048, Math.round(px * hd / hw)), { cloth: V(...k.cloth), deep: V(...k.deep), thread: V(...k.thread), half_: new T.Vector2(hw, hd), rad: r, art: tileArt || null }, { color: true }));
    const nm = this.toss(this.bake(FRAGS[tileTop ? 'tilesN' : 'clothN'], 512, 512, {}, { repeat: true }));
    nm.texture.repeat.set(hw * 2.04 / (tileTop ? .92 : 1.3), hd * 2.04 / (tileTop ? .92 : 1.3)); if (tileTop) nm.texture.offset.set(.5 - hw * 1.02 / .92, .5 - hd * 1.02 / .92);
    const top = new T.Mesh(this.toss(slab(hw + .06, hd + .06, r + .06)), this.toss(tileTop
      ? new T.MeshPhysicalMaterial({ map: map.texture, normalMap: nm.texture, normalScale: new T.Vector2(.5, .5), roughness: .62, clearcoat: .22, clearcoatRoughness: .26, envMapIntensity: .42 })
      : new T.MeshPhysicalMaterial({ map: map.texture, normalMap: nm.texture, normalScale: new T.Vector2(.55, .55), roughness: .96, sheen: 1, sheenRoughness: .38, sheenColor: new T.Color(...k.cloth).multiplyScalar(1.5), envMapIntensity: .28 })));
    top.receiveShadow = true; this.table.add(top);
    // trump, stitched into the middle of the cloth
    this.crest = new T.Mesh(this.toss(new T.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2)), this.toss(new T.MeshPhysicalMaterial({ color: 0x9a9a9a, transparent: true, roughness: .7, envMapIntensity: .3, normalMap: nm.texture, normalScale: new T.Vector2(.5, .5), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false })));
    this.crest.position.y = .002; this.crest.receiveShadow = true; this.crest.visible = false; this.table.add(this.crest); this.crestOf = null;
    const brass = this.toss(new T.MeshPhysicalMaterial({ color: 0xd9a648, metalness: 1, roughness: .24, envMapIntensity: 1.5 }));
    const ring = new T.Mesh(this.toss(moulding(hw - .015, hd - .015, r - .015, curve([[0, -.01], [.012, .032], [.045, .050], [.078, .036], [.092, -.01]], 5))), brass); ring.castShadow = ring.receiveShadow = true; this.table.add(ring);
    let rail, prof;
    if (k.rail === 'leather') {
      const n = this.toss(this.bake(FRAGS.leatherN, 1024, 1024, {}, { repeat: true }));
      rail = this.toss(new T.MeshPhysicalMaterial({ color: k.railCol, roughness: .56, normalMap: n.texture, normalScale: new T.Vector2(.8, .8), clearcoat: .12, clearcoatRoughness: .5, sheen: .4, sheenRoughness: .5, sheenColor: new T.Color(0x2a3856), envMapIntensity: .75 }));
      prof = curve([[.07, -.02], [.082, .075], [.16, .165], [.285, .200], [.41, .165], [.492, .06], [.50, -.05], [.47, -.13]], 6);
      const st = this.toss(new T.MeshStandardMaterial({ color: 0xc58a3a, roughness: .6 })), sg = this.toss(new T.CylinderGeometry(.008, .008, .066, 5).rotateZ(Math.PI / 2)), path = this.along(hw, hd, r, .372, .112), m = new T.InstancedMesh(sg, st, path.length), M = new T.Matrix4();
      path.forEach((q, i) => m.setMatrixAt(i, M.compose(V(q.x, .181, q.z), rot(AY, q.a), V(1, 1, 1)))); m.castShadow = false; m.receiveShadow = true; this.toss(m); this.table.add(m);
    } else {
      const w = this.toss(this.bake(FRAGS.wood, 2048, 1024, { a: V(...k.wood[0]), b: V(...k.wood[1]) }, { color: true, repeat: true }));
      rail = this.toss(new T.MeshPhysicalMaterial({ map: w.texture, roughness: .38, clearcoat: .8, clearcoatRoughness: .2, envMapIntensity: .85 }));
      prof = curve([[.07, -.02], [.08, .07], [.12, .115], [.20, .130], [.30, .128], [.375, .098], [.40, .060], [.452, .046], [.488, .010], [.492, -.05], [.44, -.10], [.45, -.2]], 5);
    }
    const rm = new T.Mesh(this.toss(moulding(hw, hd, r, prof, k.rail === 'leather' ? 2.3 : 2.6)), rail); rm.castShadow = rm.receiveShadow = true; this.table.add(rm);
    const apron = new T.Mesh(this.toss(moulding(hw, hd, r, [[.44, -.1], [.42, -.55], [.30, -.75]], 2.6)), this.toss(new T.MeshStandardMaterial({ color: 0x0d0a08, roughness: .7 }))); this.table.add(apron);
    const L = this.L; L.key.color.set(k.key); L.key.position.set(-.9, 8.6, -hd * .42); L.key.target.position.set(0, 0, .25); L.key.angle = Math.min(.95, Math.atan((Math.max(hw, hd) + .5) / 8.6)); L.key.penumbra = 1; L.key.intensity = tileTop ? 2.9 : 3.7;
    const c = L.key.shadow.camera; c.near = 4; c.far = 11; L.rim.color.set(k.cool); L.rim.intensity = k.rail === 'leather' ? 1.25 : .55; L.fill.color.set(k.cool); L.fill.intensity = .22; this.k = k;
  }
  along(hw, hd, r, off, step) { // evenly spaced points round the rail
    const o = [], R = r + off, A = hw - r, B = hd - r, legs = [[2 * B, u => [hw + off, -B + u, Math.PI / 2]], [R * Math.PI / 2, u => [A + Math.cos(u / R) * R, B + Math.sin(u / R) * R, Math.PI / 2 - u / R + Math.PI]], [2 * A, u => [A - u, hd + off, 0]], [R * Math.PI / 2, u => { const a = Math.PI / 2 + u / R; return [-A + Math.cos(a) * R, B + Math.sin(a) * R, -a + Math.PI / 2]; }], [2 * B, u => [-hw - off, B - u, Math.PI / 2]], [R * Math.PI / 2, u => { const a = Math.PI + u / R; return [-A + Math.cos(a) * R, -B + Math.sin(a) * R, -a + Math.PI / 2]; }], [2 * A, u => [-A + u, -hd - off, 0]], [R * Math.PI / 2, u => { const a = 1.5 * Math.PI + u / R; return [A + Math.cos(a) * R, -B + Math.sin(a) * R, -a + Math.PI / 2]; }]];
    const len = legs.reduce((a, l) => a + l[0], 0), n = Math.round(len / step); for (let i = 0; i < n; i++) { let u = i / n * len, j = 0; while (u > legs[j][0]) u -= legs[j++][0]; const [x, z, a] = legs[j][1](u); o.push({ x, z, a }); } return o;
  }
  // The room behind the table: built, lit and thrown out of focus once, then kept as a picture.
  room(k, tileArt) {
    const { G } = this, w = Math.round(G.W * .75), h = Math.round(G.H * .75), sc = new T.Scene(), bin = [], keep = x => { bin.push(x); return x; };
    const mesh = (g, m, x, y, z) => { const o = new T.Mesh(keep(g), keep(m)); o.position.set(x, y, z); sc.add(o); return o; };
    const wood = this.bake(FRAGS.wood, 1024, 512, { a: V(...k.wood[0]), b: V(...k.wood[1]) }, { color: true, repeat: true }), zw = -this.hd - 6.2, fy = -4.6; bin.push(wood);
    const fl = wood.texture.clone(); fl.repeat.set(3, 9); keep(fl); mesh(new T.PlaneGeometry(44, 30).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: fl, roughness: .5, color: 0x8a7a70 }), 0, fy, zw + 15);
    mesh(new T.PlaneGeometry(44, 14), new T.MeshStandardMaterial({ color: k.wallHi, roughness: .9 }), 0, fy + 7, zw);
    if (tileArt) { const t = tileArt.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(36.7, 3); t.needsUpdate = true; keep(t); mesh(new T.PlaneGeometry(44, 3.6), new T.MeshStandardMaterial({ map: t, roughness: .25, color: this.k.rail === 'leather' ? 0x7f8fc0 : 0xffffff }), 0, fy + 1.8, zw + .03); }
    const dark = keep(new T.MeshStandardMaterial({ map: wood.texture, roughness: .4, color: 0xb8a090 }));
    mesh(new T.BoxGeometry(44, .28, .22), dark, 0, fy + 3.72, zw + .1); mesh(new T.BoxGeometry(44, .5, .16), dark, 0, fy + .25, zw + .1);
    // a shelf of bottles
    for (const sx of [-1, 1]) {
      mesh(new T.BoxGeometry(6.4, .16, .7), dark, sx * 7.4, fy + 4.7, zw + .4); mesh(new T.BoxGeometry(6.4, .16, .7), dark, sx * 7.4, fy + 6.6, zw + .4);
      for (let i = 0; i < 11; i++) for (const y of [4.78, 6.68]) { const c = ['#2f7a3f', '#7a1626', '#c98a2b', '#1f4f8f', '#d9d2bd', '#4a2413'][(i * 5 + (y > 6 ? 2 : 0) + (sx > 0 ? 1 : 0)) % 6], hh = 1 + ((i * 7) % 5) * .13; const m = keep(new T.MeshPhysicalMaterial({ color: c, roughness: .12, emissive: c, emissiveIntensity: .22 })); mesh(new T.CylinderGeometry(.17, .18, hh, 10), m, sx * 7.4 - 2.8 + i * .56, fy + y + hh / 2, zw + .4); mesh(new T.CylinderGeometry(.06, .10, .42, 8), m, sx * 7.4 - 2.8 + i * .56, fy + y + hh + .2, zw + .4); }
    }
    // wall lamps, and a string of small lights
    const warm = new T.Color(k.lamp).lerp(new T.Color(0xffffff), .38);
    const bulb = i => new T.MeshBasicMaterial({ color: new T.Color(k.lamp).multiplyScalar(i) });
    for (const x of [-2.9, 2.9]) { mesh(new T.SphereGeometry(.26, 16, 12), bulb(9), x, fy + 5.5, zw + .7); const p = new T.PointLight(warm, 34, 0, 1.75); p.position.set(x, fy + 5.5, zw + 1.6); sc.add(p); }
    for (let i = 0; i < 17; i++) { const x = -13 + i * 1.62, y = fy + 6.7 - Math.abs(Math.sin(i * .79 + .4)) * .8; mesh(new T.SphereGeometry(.06, 8, 6), bulb(7.5), x, y, zw + 1.5); }
    // chairs: one behind each player
    const chair = (x, z, a) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = a; sc.add(g); const b = (w2, h2, d2, X, Y, Z) => { const o = new T.Mesh(keep(new T.BoxGeometry(w2, h2, d2)), dark); o.position.set(X, Y, Z); g.add(o); }; for (const X of [-1.15, 1.15]) b(.17, 6.2, .17, X, fy + 3.1, 0); for (const [Y, H2] of [[1.15, .55], [.35, .22], [-.25, .22]]) b(2.3, H2, .11, 0, Y, 0); };
    chair(0, -this.hd - 1.9, 0); chair(-this.hw - 1.9, -.6, Math.PI / 2); chair(this.hw + 1.9, -.6, -Math.PI / 2);
    sc.add(new T.HemisphereLight(k.cool, 0x20140c, .22)); const wl = new T.PointLight(k.cool, 26, 0, 1.6); wl.position.set(-12, 6, -2); sc.add(wl);
    const over = new T.PointLight(warm, 34, 0, 1.8); over.position.set(0, 7, -this.hd * .3); sc.add(over);
    sc.environment = this.scene.environment; sc.environmentIntensity = .25;
    // the table's own shadow on the floor
    const sh = new T.Mesh(keep(new T.PlaneGeometry(this.hw * 4.2, this.hd * 3.4).rotateX(-Math.PI / 2)), keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){float d=length(pow(abs(u),vec2(2.6)));gl_FragColor=vec4(0.,0.,0.,.9*(1.-smoothstep(.25,1.,d)));}' }))); sh.position.set(0, fy + .02, 0); sc.add(sh);
    const a = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, samples: 4 }), R = this.R, tm = R.toneMapping, was = this.push; this.push = 0; this.view();
    R.toneMapping = T.NoToneMapping; R.setPixelRatio(1); R.setRenderTarget(a); R.setClearColor(0x050507); R.clear(); R.render(sc, this.cam); R.setRenderTarget(null); R.toneMapping = tm; this.push = was; this.view();
    const lens = `uniform sampler2D src;uniform vec2 px;uniform float rad;void main(){vec3 s=vec3(0.);float n=0.;for(int i=0;i<90;i++){float t=float(i)+.5,r=sqrt(t/90.)*rad,a=t*2.39996;vec3 c=min(texture2D(src,vUv+vec2(cos(a),sin(a))*r*px).rgb,vec3(14.));float w=1.+dot(c,vec3(.33))*.9;s+=c*w;n+=w;}gl_FragColor=vec4(s/n,1.);}`;
    const b = this.bake(lens, w, h, { src: a.texture, px: new T.Vector2(1 / w, 1 / h), rad: Math.min(w, h) * .021 }, { type: T.HalfFloatType }), c = this.bake(lens, w, h, { src: b.texture, px: new T.Vector2(1 / w, 1 / h), rad: Math.min(w, h) * .006 }, { type: T.HalfFloatType });
    R.setPixelRatio(this.dpr); a.dispose(); b.dispose(); bin.forEach(x => x.dispose());
    this.back?.dispose(); this.back = c;
    if (!this.bg) { this.bg = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { src: { value: null }, zoom: { value: 1 }, mid: { value: new T.Vector2(.5, .5) } }, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}', fragmentShader: 'uniform sampler2D src;uniform float zoom;uniform vec2 mid;varying vec2 vUv;void main(){vec3 c=texture2D(src,(vUv-mid)*zoom+mid).rgb;gl_FragColor=vec4(c*.62,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); this.bg.frustumCulled = false; this.bg.renderOrder = -10; this.scene.add(this.bg); }
    this.bg.material.uniforms.src.value = c.texture; this.bg.material.uniforms.mid.value.set(.5, 1 - G.cy / G.H);
  }
  trump(path, col, key) { // the suit, embroidered: satin stitch inside a gold cord
    if (this.crestOf === key || !this.crest) return; this.crestOf = key;
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'), p = new Path2D(path); g.translate(36, 36); g.scale(4.4, 4.4);
    g.save(); g.clip(p); g.fillStyle = col; g.globalAlpha = .86; g.fillRect(0, 0, 100, 100); g.globalAlpha = 1; for (let i = -100; i < 200; i += 1.5) { g.strokeStyle = i % 3 ? '#ffffff20' : '#0000003a'; g.lineWidth = .7; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 46, 100); g.stroke(); } g.restore();
    g.lineJoin = 'round'; g.lineWidth = 3.4; g.strokeStyle = '#7a5214'; g.stroke(p); g.lineWidth = 2.2; g.strokeStyle = '#e8b85a'; g.stroke(p); g.setLineDash([1.1, 1.3]); g.lineWidth = 2; g.strokeStyle = '#fff0c066'; g.stroke(p);
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const m = this.crest.material; m.map?.dispose(); m.map = t; m.needsUpdate = true; this.crest.visible = true; this.wake();
  }

  /* ---- where things lie ---- */
  seat() { // where each player holds their cards: under their face on the screen, out over the rail
    const { G } = this, g = G.seat, at = (r, dx, dy, h) => this.onPlane(g[r].x + dx, g[r].y + dy, h), short = G.land;
    const hold = (p, bx, by, bz, s) => { const z = V(-bx, -by, -bz).normalize(), y = V(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = y.clone().cross(z); return { p, s, q: Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)) }; };
    this.hold = [hold(this.onPlane(G.cx + (short ? 0 : 30), G.handY - G.h * (short ? .1 : .32), .5), 0, .75, 1, short ? .5 : .52), hold(at(1, short ? -4 : -11, short ? 46 : 68, .50), -.55, .62, 1, short ? .44 : .41), hold(at(2, 0, short ? 40 : 54, .55), 0, .55, 1, short ? .56 : .60), hold(at(3, short ? 4 : 11, short ? 46 : 68, .50), .55, .62, 1, short ? .44 : .41)];
    const z = -this.hd + .70, x = this.hw - .66; const far = -this.hd + .84; this.pile = [V(short ? 1.2 : x, 0, z), V(-x, 0, z)];
    const ux = short ? this.hw - .92 : Math.max(.98, this.hw - 1.22), uz = short ? .9 : Math.min(1.72, this.hd - .72); this.upAt = [V(1.2, 0, this.hd * .42), V(ux, 0, uz), V(short ? 1.2 : this.hw - .72, 0, far), V(-ux, 0, uz)];
  }
  // Every resting place a card can have.
  pose(c) {
    const lie = (x, y, z, a, down) => { const q = rot(AY, a).multiply(rot(AX, -Math.PI / 2)); if (down) q.multiply(rot(AY, Math.PI)); return { p: V(x, y, z), q, s: 1, bx: 0, by: 0, flat: 0 }; };
    const k = c.at;
    if (k === 'trick') { const r = c.r, x = [0, 1.03, 0, -1.03][r] + wob(c.c, 1) * .035, z = [.74, 0, -.74, 0][r] + wob(c.c, 2) * .045; const o = lie(x, THICK * .6 + c.n * .021, z, (-wob(c.c, 3) * 3.4 + [0, -4, 0, 4][r]) * DEG); o.p.y += .004; o.s = 1.03; return o; }
    if (k === 'up') { const p = this.upAt[c.r]; const o = lie(p.x, .012, p.z, [6, 9, -7, -9][c.r] * DEG); o.s = c.r & 1 ? .8 : .9; return o; }
    if (k === 'pile') { const p = this.pile[c.r], t = c.n >> 2, j = c.n & 3; const o = lie(p.x + wob(c.i, 5) * .03 + (t & 1) * .05, THICK * .6 + c.n * (THICK + .0035), p.z + wob(c.i, 6) * .03, ((t & 1 ? 15 : -9) + wob(c.i, 7) * 3.5 + j) * DEG, true); o.s = .70; return o; }
    if (k === 'deck') { const h = this.hold[this.dealer ?? 2], p = h.p.clone(); if (this.dealer === 0) p.set(.4, 0, this.hd * .55); else { p.x *= .70; p.z = p.z * (this.dealer === 2 ? .74 : 1); } const o = lie(p.x, THICK * .6 + c.n * (THICK + .001), p.z, (4 + wob(c.i, 2) * .7) * DEG, true); o.s = .86; return o; }
    if (k[0] === 'h') { // held in a fan, backs to us
      const h = this.hold[c.r], n = c.of, i = c.n, step = Math.min(7.6, (c.r & 1 ? 42 : 50) / Math.max(1, n)) * DEG, a = (i - (n - 1) / 2) * step, R = 2.1;
      const p = V(Math.sin(a) * R, Math.cos(a) * R - R, i * .016).multiplyScalar(h.s).applyQuaternion(h.q).add(h.p);
      return { p, q: h.q.clone().multiply(rot(AZ, -a)), s: h.s, bx: .10, by: .05, flat: 0 };
    }
    return null;
  }
  // The same place as a flat card on the glass: x, y its middle, w its width in pixels, r its lean.
  glass({ x, y, w, r = 0 }) {
    const d = 2.5, { G, f } = this; return { p: V((x - G.cx) / f * d, -(y - G.cy) / f * d, -d).applyQuaternion(this.cam.quaternion).add(this.cam.position), q: this.cam.quaternion.clone().multiply(rot(AZ, -r * DEG)), s: w * d / f, bx: 0, by: 0, flat: 1 };
  }
  set(c, o) { c.p.copy(o.p); c.q.copy(o.q); c.s = o.s; c.bx = o.bx; c.by = o.by; c.flat = o.flat; c.fly = null; this.dirty = true; }
  // Send a card somewhere. up: height of the arc. curl: how much it bends in the air. spin: extra turns on the way.
  go(c, to, { dur = .45, delay = 0, up = .5, curl = .2, spin = 0, ease = 'throw', land } = {}) {
    if (!to) return; if (this.still) { dur = .01; delay = 0; }
    const from = { p: c.p.clone(), q: c.q.clone(), s: c.s, bx: c.bx, by: c.by, flat: c.flat };
    c.fly = { from, to, t: performance.now() + delay * 1000, dur: dur * 1000, up, curl, spin, ease, land }; this.wake();
  }
  place() { for (const c of this.cards) { const o = c.at === 'hand' ? null : this.pose(c); if (o) this.set(c, o); } this.write(); } // after a resize: straight to where they belong
  fan(r, dur = .28) { const h = this.cards.filter(c => c.at === 'h' && c.r === r).sort((a, b) => a.n - b.n); h.forEach((c, i) => { c.n = i; c.of = h.length; if (!c.fly || c.fly.fan) { this.go(c, this.pose(c), { dur, up: 0, curl: 0, ease: 'soft' }); c.fly.fan = true; } else c.fly.to = this.pose(c); }); }

  /* ---- drawing, only when something moves ---- */
  wake() { if (!this.raf && !this.dead) { this.prev = 0; this.raf = requestAnimationFrame(this.loop); } }
  loop(now) {
    this.raf = 0; if (this.dead) return; const t = performance.now(); let busy = this.queue.length > 0;
    if (busy) { const due = this.queue.filter(x => x.t <= t); if (due.length) { this.queue = this.queue.filter(x => x.t > t); due.forEach(x => x.f()); } }
    for (const c of this.cards) {
      const f = c.fly; if (c.glowTo !== undefined && c.glow !== c.glowTo) { c.glow = Math.abs(c.glowTo - c.glow) < .02 ? c.glowTo : lerp(c.glow, c.glowTo, .18); this.dirty = busy = true; }
      if (!f) continue; busy = true; if (t < f.t) continue; this.dirty = true;
      const k = Math.min(1, (t - f.t) / f.dur), e = f.ease === 'throw' ? out3(k) : f.ease === 'soft' ? smooth(k) : inOut(k), arc = f.ease === 'throw' ? Math.sin(Math.PI * Math.min(1, k ** .8)) : Math.sin(Math.PI * k), { from: a, to: b } = f;
      c.p.lerpVectors(a.p, b.p, e); c.p.y += arc * f.up; c.q.slerpQuaternions(a.q, b.q, smooth(Math.min(1, e * 1.04)));
      if (f.spin) c.q.premultiply(rot(AY, f.spin * (1 - e) * Math.PI * 2 * Math.min(1, k * 4)));
      c.s = lerp(a.s, b.s, e); const wave = Math.sin(Math.PI * Math.min(1, k * 1.05)) * f.curl, set = k > .72 ? Math.sin((k - .72) / .28 * Math.PI * 2.5) * (1 - k) * .55 * f.curl : 0;
      c.bx = lerp(a.bx, b.bx, e) + wave * .45 + set; c.by = lerp(a.by, b.by, e) + wave - set; c.flat = lerp(a.flat, b.flat, b.flat > a.flat ? smooth(clamp((k - .15) / .55, 0, 1)) : smooth(Math.min(1, k * 2.2)));
      if (k === 1) { this.set(c, b); f.land?.(c); }
    }
    if (Math.abs(this.pushTo - this.push) > .002) { this.push += (this.pushTo - this.push) * .09; this.view(); this.bg.material.uniforms.zoom.value = 1 - this.push * .035; busy = true; } else if (this.push !== this.pushTo) { this.push = this.pushTo; this.view(); }
    if (this.dirty) this.write();
    this.R.render(this.scene, this.cam); this.frames = (this.frames || 0) + 1;
    if (this.prev && busy) this.pace(now - this.prev); this.prev = now;
    if (busy) this.raf = requestAnimationFrame(this.loop);
  }
  write() {
    const m = new T.Matrix4(), s = V(1, 1, 1), { face, bend } = this.A;
    for (const c of this.cards) { const v = c.at === 'hand' && !c.fly ? 0 : c.s; m.compose(c.p, c.q, s.set(v, v, v)); this.inst.setMatrixAt(c.i, m); face[c.i * 2] = c.c < 0 ? 40 : c.c; face[c.i * 2 + 1] = c.glow; bend.set([c.bx, c.by, c.flat, c.dim], c.i * 4); }
    this.inst.instanceMatrix.needsUpdate = this.aFace.needsUpdate = this.aBend.needsUpdate = true; this.R.shadowMap.needsUpdate = true; this.dirty = false;
  }
  pace(dt) { // too slow for this phone? fewer pixels first, then say so
    if (this.keep || dt > 3000) return; this.times.push(dt); const n = this.times.length; if (n < 24 && (n < 7 || this.times.reduce((a, b) => a + b, 0) < 1800)) return;
    const mid = this.times.sort((a, b) => a - b)[n >> 1]; this.times = []; if (mid < 24) { this.slow = 0; return; }
    if (mid > 110) return this.onSlow(); // hopeless: don't even try to save it
    if (this.dpr > 1.25) { this.dpr = Math.max(1.2, this.dpr * .72); this.id = ''; const G = this.G; this.R.setPixelRatio(this.dpr); this.R.setSize(G.W, G.H, false); this.wake(); } else if (this.dpr > 1.15 && this.L.key.shadow.mapSize.x > 800) { this.L.key.shadow.mapSize.set(768, 768); this.L.key.shadow.map?.dispose(); this.L.key.shadow.map = null; this.dirty = true; } else if (mid > 38 && (this.slow = (this.slow || 0) + 1) > 1) this.onSlow();
  }

  /* ---- the game ---- */
  // st: { hand:[c], n:[cards held by relative seat], trick:[{c,r}], up:{c,r}|null, took:[ours, theirs], winner: relative seat, dealer, watch }
  // Puts everything straight where it belongs, for joining or reloading in the middle of a hand.
  snap(st) {
    const L = [...this.cards]; for (const c of L) { c.fly = null; c.glowTo = c.glow = 0; c.c = -1; } this.dealer = st.dealer;
    const take = (n, f) => { for (let i = 0; i < n && L.length; i++) f(L.shift(), i); };
    take(st.hand.length, (c, i) => { c.at = 'hand'; c.c = st.hand[i]; }); st.trick.forEach((x, i) => take(1, c => Object.assign(c, { at: 'trick', c: x.c, r: x.r, n: i })));
    if (st.up) take(1, c => Object.assign(c, { at: 'up', c: st.up.c, r: st.up.r }));
    for (let r = st.watch ? 0 : 1; r < 4; r++) { const n = st.n[r] - (st.up?.r === r ? 1 : 0); take(n, (c, i) => Object.assign(c, { at: 'h', r, n: i, of: n })); }
    const p = [st.took[0] * 4, st.took[1] * 4]; [0, 1].forEach(r => take(p[r], (c, i) => Object.assign(c, { at: 'pile', r, n: i }))); let n = 0; for (const c of L) Object.assign(c, { at: 'pile', r: 0, n: p[0] + n++ });
    this.place(); this.wake();
  }
  // The deal: cards are squared up in front of the dealer, then go round one at a time.
  // slot(i) says where the i-th card of my hand sits on the glass; landed(c) hands it over to the flat hand.
  deal(st, slot, landed) {
    this.dealer = st.dealer; this.pushTo = 0; const from = st.watch ? 0 : 1; let d = 0;
    if (this.fresh) { this.cards.forEach((c, i) => { c.at = 'deck'; c.n = i; c.c = -1; c.glow = c.glowTo = 0; this.set(c, this.pose(c)); }); this.fresh = false; }
    else { this.cards.forEach((c, i) => { const hid = c.at === 'hand'; c.at = 'deck'; c.n = i; c.c = -1; c.glow = c.glowTo = 0; const o = this.pose(c); if (hid) { this.set(c, o); c.s = 0; } this.go(c, o, { dur: .34, delay: (i % 8) * .012, up: .3, curl: .1, ease: 'inout' }); }); d = .42; }
    const got = [0, 0, 0, 0]; let mine = 0;
    [...this.cards].sort((a, b) => b.n - a.n).forEach((c, k) => {
      const r = (st.dealer + 1 + k) & 3, i = got[r]++; const at = d + k * .040; let to, land, o;
      if (r === 0 && from) { const m = mine++, id = st.hand[m]; to = this.glass(slot(m)); land = () => { c.at = 'hand'; this.dirty = true; landed(id); }; o = { dur: .42, up: .35, curl: .30, spin: 0, land }; this.later(at + .12, () => { if (c.next === id) { c.c = id; this.dirty = true; } }); c.next = id; }
      else { c.next = -1; to = null; o = { dur: .36, up: .42, curl: .28, spin: r === 2 ? .25 : r === 1 ? -.35 : .35 }; }
      const start = () => { if (c.at !== 'deck') return; if (to) c.at = 'air'; else { c.at = 'h'; c.r = r; c.n = i; c.of = 10; to = this.pose(c); } this.go(c, to, o); };
      this.later(at, start);
    });
    if (st.up) this.later(d + 40 * .040 + .34, () => this.turnUp(st.up)); this.wake();
  }
  turnUp(up) { if (this.cards.some(c => c.at === 'up')) return; const h = this.cards.filter(c => c.at === 'h' && c.r === up.r), c = h[h.length >> 1]; if (!c) return; c.at = 'up'; c.c = up.c; this.go(c, this.pose(c), { dur: .5, up: .5, curl: .25, ease: 'inout' }); this.fan(up.r); }
  later(s, f) { this.queue.push({ t: performance.now() + (this.still ? 0 : s * 1000), f }); }
  halt() { this.queue = []; }
  // A card is played. From my hand it leaves the glass exactly where the flat one was.
  play(c, r, i, glass, { cut = false } = {}) {
    let k = this.cards.find(x => x.c === c && x.at !== 'pile' && x.at !== 'deck'); if (k?.at === 'trick') { k.n = i; return k; }
    if (glass) { k ||= this.cards.find(x => x.at === 'hand'); if (!k) return; this.set(k, this.glass(glass)); }
    else if (!k || k.at === 'hand') { const h = this.cards.filter(x => x.at === 'h' && x.r === r); k = h[Math.floor(h.length * (.5 + wob(c, 9) * .3))] || k; }
    if (!k) return; const was = k.at; Object.assign(k, { c, at: 'trick', r, n: i });
    this.go(k, this.pose(k), glass ? { dur: cut ? .40 : .46, up: cut ? .55 : .25, curl: .24 } : { dur: .52, up: cut ? .95 : .55, curl: .30, spin: was === 'up' ? 0 : [0, -.12, .06, .12][r] });
    if (was === 'h') this.fan(r); return k;
  }
  shine(c) { for (const k of this.cards) { const on = k.at === 'trick' && k.c === c; k.glowTo = on ? 1 : 0; if (on) { const o = this.pose(k); o.p.y += .13; k.n = 6; this.go(k, o, { dur: .3, up: 0, curl: .06, ease: 'soft' }); } } this.wake(); }
  gather(r, team) { // the trick is squared up in the middle, turned over and slid across to the side that won it
    const L = this.cards.filter(c => c.at === 'trick').sort((a, b) => a.n - b.n); let n = this.cards.filter(c => c.at === 'pile' && c.r === team).length;
    L.forEach((c, i) => { Object.assign(c, { at: 'pile', r: team, n: n++ }); c.glowTo = 0; this.go(c, this.pose(c), { dur: .56, delay: i * .035, up: .62, curl: .22, ease: 'inout' }); });
  }
  // Follow the game from one state to the next. at(c): where my card is on the glass, for cards that leave my hand by themselves.
  sync(st, at) {
    for (const c of this.cards) if (c.at === 'trick' && st.hand.includes(c.c) && c.c !== st.pending) { c.at = 'hand'; c.fly = null; this.dirty = true; }
    const now = this.cards.filter(c => c.at === 'trick').map(c => c.c), want = st.trick.map(x => x.c), done = [];
    if (now.length && now.some(c => !want.includes(c) && c !== st.pending)) { const stay = this.cards.filter(c => c.at === 'trick' && (want.includes(c.c) || c.c === st.pending)); stay.forEach(c => { c.at = 'hold'; }); this.gather(st.winner, st.winner & 1); stay.forEach(c => { c.at = 'trick'; }); }
    st.trick.forEach((x, i) => { const k = this.cards.find(c => c.at === 'trick' && c.c === x.c); if (k) { if (k.n < 6 && k.n !== i) { k.n = i; if (!k.fly) this.go(k, this.pose(k), { dur: .15, up: 0, curl: 0, ease: 'soft' }); } return; } this.play(x.c, x.r, i, x.r === 0 && !st.watch ? at(x.c) : null, { cut: x.cut }); done.push(x); });
    if (st.up && !st.dealing) this.turnUp(st.up); else if (!st.up) { const u = this.cards.find(c => c.at === 'up'); if (u) { u.at = 'h'; u.n = 99; u.c = -1; this.fan(u.r); } }
    this.pushTo = st.push || 0; if (!st.dealing) this.check(st); this.wake(); return done;
  }
  check(st) {
    if (this.queue.length || this.cards.some(c => c.at === 'air' || c.at === 'deck')) return; // still being dealt
    // the count has to agree with the table; if it ever doesn't, put it right
    const n = (at, r) => this.cards.filter(c => c.at === at && c.r === r).length; let bad = this.cards.filter(c => c.at === 'hand').length !== st.hand.filter(c => c !== st.pending).length && !st.watch;
    for (let r = st.watch ? 0 : 1; r < 4; r++) if (n('h', r) !== st.n[r] - (st.up?.r === r ? 1 : 0)) bad = true;
    if (bad) this.snap(st);
  }
  dispose() { this.halt(); this.dead = true; cancelAnimationFrame(this.raf); this.canvas.removeEventListener('webglcontextlost', this.onLost); this.junk.forEach(x => x.dispose()); this.back?.dispose(); this.U.atlas.value?.dispose(); this.inst.geometry.dispose(); this.cardMat.dispose(); this.R.dispose(); }
}
export const texture = img => { const t = new T.CanvasTexture(img); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
