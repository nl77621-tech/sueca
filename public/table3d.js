// The table, drawn once per screen size as a lit 3D object (a height field in a WebGL shader), then kept as a still picture.
// Nothing here runs while cards are moving. Without WebGL the plain CSS table stays.
const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `
precision highp float;
uniform vec2 R; uniform float S, W, H, F; uniform vec4 T; uniform float tilt, rad; uniform int look;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(p);p=p*2.03+17.1;a*=.5;}return s;}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
const float RIM=22.;
// height of the padded rail at distance d from the cloth's edge (0 = edge, RIM = outside)
float rail(float d){float x=clamp((d-3.5)/(RIM-3.5),0.,1.);return 11.*pow(max(0.,1.-pow(abs(x*2.-1.),2.6)),.55);}
vec3 wood(vec2 p,vec3 a,vec3 b){float g=fbm(vec2(p.x*.012,p.y*.16)+fbm(p*.02)*1.6);float l=.5+.5*sin((p.y*.22+g*9.)*1.);float pore=ns(vec2(p.x*.05,p.y*1.7));return mix(a,b,clamp(l*.55+g*.55,0.,1.))*(.86+.2*pore);}
vec3 room(vec2 q){ // the floor around the table
  if(look==1){float k=floor(q.x/74.);vec3 c=wood(vec2(q.y+k*311.,q.x*1.),vec3(.105,.062,.034),vec3(.25,.150,.082))*(.8+.35*h1(vec2(k,3.)));float e=abs(fract(q.x/74.)-.5)*74.;c*=smoothstep(37.,35.4,e)*.75+.25;return c;}
  float n=fbm(q*.35);return mix(vec3(.048,.060,.082),vec3(.066,.082,.112),n);
}
vec3 scene(vec2 px){
  vec2 c=vec2(W*.5,H*.38); vec3 o=vec3(c,F), dir=normalize(vec3(px,0.)-o);
  vec2 mid=T.xy+T.zw*.5, hb=T.zw*.5; float ct=cos(tilt),st=sin(tilt);
  vec3 u=vec3(1,0,0), v=vec3(0,ct,st), n=vec3(0,-st,ct); // table axes on screen (y down, z towards you)
  float dn=dot(dir,n); vec3 M=vec3(mid,0.);
  float t0=(dot(M-o,n))/dn; vec3 hit=o+dir*t0; vec2 q=vec2(dot(hit-M,u),dot(hit-M,v));
  vec2 step2=vec2(dot(dir,u),dot(dir,v))/dn; // how far along the table one unit of height moves
  float d=box(q,hb,rad), z=d>=RIM+16.?-30.:0.;
  if(d>-14.&&d<RIM+16.){ // walk down on to the padded rail
    float hi=12.; z=hi; for(int i=0;i<26;i++){vec2 k=q+step2*z; float hz=box(k,hb,rad); float y=hz>RIM?-30.:rail(hz); if(z<=y)break; z-=max(.28,(z-y)*.33); if(z<-26.)break;}
  }
  vec2 k=q+step2*max(z,0.); d=box(k,hb,rad);
  vec3 lamp=vec3(0.,-hb.y*.28,460.);
  if(z<-.6&&d>RIM-1.){ // beside or below the table: side of the slab, then the floor
    vec2 q2=q+step2*max(z,-26.); float d2=box(q2,hb,rad);
    float drop=box(px-(mid+vec2(0.,40.)),hb*vec2(1.,.93),rad*.95);
    vec3 col=room(px); float pool=exp(-dot((px-mid)/vec2(W*.62,H*.42),(px-mid)/vec2(W*.62,H*.42)));
    col*=.55+1.25*pool; col*=mix(.16,1.,smoothstep(-6.,74.,drop)); 
    float vg=length((px-vec2(W,H)*.5)/vec2(W,H)); col*=1.-.55*smoothstep(.35,.85,vg);
    if(d2<RIM+.6&&z>-25.){vec3 side=look==1?vec3(.11,.060,.030):vec3(.040,.048,.064);col=side*(1.+z/30.)+vec3(.02);}
    return col;
  }
  // surface normal from the height field
  vec2 e=vec2(.6,0.); vec2 g=vec2(box(k+e.xy,hb,rad)-box(k-e.xy,hb,rad),box(k+e.yx,hb,rad)-box(k-e.yx,hb,rad))/1.2;
  vec3 N=vec3(0,0,1), col; float hgt=0.; vec3 P=vec3(k,0.);
  vec3 L,Vw=normalize(vec3(0.,dot(o-M,v)*.9,dot(o-M,n))-vec3(k,0.)*.6);
  if(d<0.){ // cloth
    vec3 base=look==1?vec3(.052,.275,.165):vec3(.120,.165,.262), deep=look==1?vec3(.020,.120,.072):vec3(.040,.056,.092);
    float fib=ns(k*vec2(2.9,.8))*.5+ns(k*vec2(.9,3.1)+9.)*.5, fuzz=h1(floor(k*S*1.2)), cloud=fbm(k*.018+4.);
    N=normalize(vec3((fib-.5)*.20,(ns(k*vec2(.9,3.1)+9.)-.5)*.20,1.));
    float l=exp(-dot((k-lamp.xy)/(hb*1.05),(k-lamp.xy)/(hb*1.05)));
    col=mix(deep,base,.22+1.02*l)*(.86+.22*fib+.10*fuzz)*(.90+.22*cloud);
    col+=(look==1?vec3(.05,.10,.05):vec3(.035,.052,.092))*pow(l,2.4)*.95;                     // sheen under the lamp
    col*=1.-.70*exp(d/7.)-.22*exp(d/30.);                                                  // shade from the rail
    float ln=abs(d+17.)-.55; float dash=smoothstep(.1,.35,abs(fract((atan(k.y,k.x)*26.+k.x*.045))-.5)); // stitched line
    vec3 thread=look==1?vec3(.80,.72,.50):vec3(.66,.62,.52); float a=(1.-smoothstep(0.,.9,ln))*(.35+.4*l); col=mix(col,thread*(.35+.75*l),a*.62);
    col*=1.-.30*(1.-smoothstep(0.,2.4,abs(d+15.6)-.4))*.5;
    return col;
  }
  float dz=(rail(d+.5)-rail(d-.5)); N=normalize(vec3(-g*dz,1.)); P.z=rail(d);
  L=normalize(lamp-P); vec3 Hf=normalize(L+Vw); float fall=.55+.75*exp(-dot(k/(hb*1.5),k/(hb*1.5)));
  if(d<3.8){ // brass inlay between cloth and rail
    float x=(d-1.9)/1.9; vec3 B=normalize(vec3(g*x*.9,1.)); float ang=atan(k.y,k.x);
    float env=.5+.5*sin(ang*3.+x*2.2+.8), sp=pow(max(dot(B,Hf),0.),26.), br=ns(vec2(ang*160.,d*2.));
    col=mix(vec3(.36,.19,.035),vec3(1.,.74,.29),clamp(.18+.62*env*fall+.18*br,0.,1.))*(.55+.6*max(dot(B,L),0.))+vec3(1.,.9,.62)*sp*.85;
    col*=1.-.55*smoothstep(.72,1.,abs(x)); return col;
  }
  if(look==1){ // varnished walnut
    vec2 w=vec2(atan(k.y/hb.y,k.x/hb.x)*210.,d*2.4); col=wood(w,vec3(.150,.066,.026),vec3(.46,.235,.098));
    float df=max(dot(N,L),0.); col*=(.20+.98*df)*fall; float sp=pow(max(dot(N,Hf),0.),60.); col+=vec3(1.,.86,.66)*sp*.62; col+=vec3(.22,.15,.09)*pow(1.-max(dot(N,Vw),0.),3.)*.7;
  } else { // dark stitched leather
    vec2 w=k*.30; float a=.7*ns(w)+.3*ns(w*2.1+5.),b=.7*ns(w+vec2(.3,0.))+.3*ns(w*2.1+vec2(5.6,5.)),c2=.7*ns(w+vec2(0.,.3))+.3*ns(w*2.1+vec2(5.,5.6)); N=normalize(N+vec3((a-b)*.30,(a-c2)*.30,0.));
    float df=max(dot(N,L),0.); col=vec3(.074,.086,.112)*(.30+1.55*df)*fall*(.90+.16*a);
    float sp=pow(max(dot(N,Hf),0.),22.); col+=vec3(.55,.64,.80)*sp*.40*(.8+.4*a); col+=vec3(.16,.22,.34)*pow(1.-max(dot(N,Vw),0.),2.6)*.55;
    float seam=abs(d-RIM*.80)-.35; float sd=smoothstep(.12,.3,abs(fract(atan(k.y,k.x)*30.+k.x*.06)-.5)); col=mix(col,vec3(.62,.42,.14)*fall,(1.-smoothstep(0.,.8,seam))*sd*.8);
  }
  col*=.35+.65*smoothstep(RIM,RIM-3.5,d)+.0; col*=mix(.45,1.,smoothstep(3.6,6.5,d));
  return col;
}
void main(){
  vec2 px=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/S; vec3 c=vec3(0.); float o=.25/S;
  c+=scene(px+vec2(-o,-o*.4));c+=scene(px+vec2(o*.4,-o));c+=scene(px+vec2(o,o*.4));c+=scene(px+vec2(-o*.4,o)); c*=.25;
  c=c/(1.+c*.35); c=pow(c,vec3(.82))*1.12; c+=(h1(gl_FragCoord.xy)-.5)/255.; // no banding in the dark
  gl_FragColor=vec4(c,1.);
}`;
const kept = new Map();
export function drawTable(img, o, done) { // o: W,H (css px), table {x,y,w,h}, tilt (deg), rad, look
  const S = Math.min(devicePixelRatio || 1, Math.sqrt(3.6e6 / (o.W * o.H))), w = Math.round(o.W * S), h = Math.round(o.H * S), id = JSON.stringify([w, h, o]);
  if (img.dataset.id === id) return true;
  let pic = kept.get(id);
  if (!pic) {
    try {
      const gc = document.createElement('canvas'); gc.width = w; gc.height = h;
      const gl = gc.getContext('webgl', { antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) return false;
      const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); if (!hp || !hp.precision) return false;
      const P = gl.createProgram(); for (const [k, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(P, s); }
      gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) { console.warn('table:', gl.getProgramInfoLog(P), gl.getAttachedShaders(P).map(s => gl.getShaderInfoLog(s)).join()); return false; }
      gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(P, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(P, 'p'), 2, gl.FLOAT, false, 0, 0);
      const f = (n, ...v) => gl[`uniform${v.length}f`](gl.getUniformLocation(P, n), ...v);
      f('R', w, h); f('S', S); f('W', o.W); f('H', o.H); f('F', 900); f('T', o.t.x, o.t.y, o.t.w, o.t.h); f('tilt', o.tilt * Math.PI / 180); f('rad', o.rad); gl.uniform1i(gl.getUniformLocation(P, 'look'), o.look === 'tasca' ? 1 : 0);
      gl.viewport(0, 0, w, h);
      gl.enable(gl.SCISSOR_TEST); for (let y = 0; y < h; y += 256) { gl.scissor(0, y, w, 256); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); } // in strips, so slow phones don't stall on one long job
      if (gl.getError() || gl.isContextLost()) return false;
      pic = document.createElement('canvas'); pic.width = w; pic.height = h; pic.getContext('2d').drawImage(gc, 0, 0); gl.getExtension('WEBGL_lose_context')?.loseContext();
      if (kept.size > 1) { const [k, old] = kept.entries().next().value; if (old.url) URL.revokeObjectURL(old.url); kept.delete(k); }; kept.set(id, pic);
    } catch { return false; }
  }
  img.dataset.id = id;
  if (pic.url) { img.src = pic.url; return true; }
  pic.toBlob(b => { if (!b) return; pic.url = URL.createObjectURL(b); pic.width = pic.height = 1; if (img.dataset.id === id) { img.src = pic.url; img.decode().catch(() => {}).then(done); } }, 'image/jpeg', .94);
  return false;
}
