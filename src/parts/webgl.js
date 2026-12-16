/* ---------- WebGL ---------- */
const cv = $('#cv');
const gl = cv.getContext('webgl2', {alpha:true, premultipliedAlpha:true, preserveDrawingBuffer:true, antialias:false});
const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D uSdf;
uniform vec2 uRes, uCenter;
uniform float uFit, uTime, uOutline, uGlow, uGrain;
uniform vec4 uBg;
uniform vec3 uInk;
uniform int uFocus;
uniform float uE[4], uH[4], uP[4], uA[4], uSeed[4];
uniform int uFx[4];
uniform vec3 uCol[4];
uniform vec4 uAx[4];
uniform vec2 uT[4];
uniform sampler2D uBgTex;
uniform int uBgMode;
uniform vec2 uBgSize;
uniform float uBgDim;
uniform vec4 uBgRect, uBgFill;
uniform vec3 uBgXf;
uniform int uBgFit;
uniform sampler2D uTxt;
uniform int uTxtOn, uTxtFront;
uniform vec3 uTxtCol;
uniform vec4 uTxtX;
uniform vec2 uTxtC;
uniform float uTxtGlow;
uniform int uMgM[2];
uniform vec4 uMgV[2];   // amount, energy, hit, phase
uniform vec4 uMgC[2];   // speed, size, angle (radians), pieces (0 = change on hits)
uniform vec3 uMgO[2];   // centre offset x, y (logo px), seed
uniform float uBgWarp, uFade;
uniform int uBgFlip;
uniform vec4 uBgR;      // background reaction: zoom, brightness, shake x, shake y
out vec4 outC;
float gS = 1.;
const vec2 TILE = vec2(${TILE[0]}.,${TILE[1]}.);
const float R = ${META.R.toFixed(1)};

float sd(int i, vec2 q){
  vec2 qc = clamp(q, vec2(.5), TILE - .5);
  vec2 org = vec2(float(i % 2), float(i / 2)) * TILE;
  float v = texture(uSdf, (org + qc) / (TILE * 2.)).r;
  return (v - .5) * 2. * R + length(q - qc);
}
float h11(float n){ return fract(sin(n * 127.1 + 1.7) * 43758.5453); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int k=0;k<4;k++){ s += a*vn(p); p = p*2.03 + 17.1; a *= .5; } return s; }

struct L { vec3 d; float d2; float glow; float alpha; float spark; float ghost; float fillA; };
vec2 rot2(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }
float smin(float a, float b, float k){ float h = clamp(.5 + .5*(b - a)/max(k, 1e-3), 0., 1.); return mix(b, a, h) - k*h*(1. - h); }

/* the background colour at a screen offset from the centre (pixels, y down) */
vec4 bgAt(vec2 so){
  if (uBgMode != 1) return vec4(min(vec3(1.), uBg.rgb*(1. + uBgR.y))*uBg.a, uBg.a);
  so = (so - uBgR.zw*uRes)/(1. + uBgR.x);
  vec2 cs = uBgSize*(uBgRect.zw - uBgRect.xy);
  float sc = (uBgFit == 0 ? max(uRes.x/cs.x, uRes.y/cs.y) : min(uRes.x/cs.x, uRes.y/cs.y))*uBgXf.x;
  vec2 q = (so - uBgXf.yz*uRes*.5)/sc + cs*.5;
  if (uBgFlip == 1) q.x = cs.x - q.x;
  if (q.x >= 0. && q.y >= 0. && q.x <= cs.x && q.y <= cs.y) return vec4(min(vec3(1.), texture(uBgTex, (uBgRect.xy*uBgSize + q)/uBgSize).rgb*(1. - uBgDim)*(1. + uBgR.y)), 1.);
  return vec4(uBgFill.rgb, 1.);
}
float lumAt(vec2 p){
  if (uBgMode != 1) return fbm(p*.004 + vec2(uTime*.05, 0.));
  return dot(bgAt((p - uCenter)*uFit).rgb, vec3(.299, .587, .114));
}

/* Mangle: warps the whole logo (and optionally the background), two layers */
vec2 mangle(vec2 p, int k){
  int md = uMgM[k];
  if (md == 0 || md == 7 || md == 10) return p;
  float m = uMgV[k].x, E = uMgV[k].y, H = uMgV[k].z, P = uMgV[k].w;
  float spd = uMgC[k].x, sz = max(.1, uMgC[k].y), ang = uMgC[k].z, pcs = uMgC[k].w, S = uMgO[k].z, T = uTime*spd;
  vec2 c = uCenter + uMgO[k].xy, r = p - c;
  if (md == 1) {             // Twist
    float th = m*(.5 + 2.2*E + 1.6*H)*exp(-length(r)/(420.*sz))*sin(P*.5 + 1.2 + ang);
    return c + rot2(r, th);
  } else if (md == 2) {      // Kaleidoscope
    float n = pcs > 1.5 ? pcs : 3. + mod(S, 5.), seg = 6.28318/n, base = -1.1 + ang + P*.12;
    float z = 1. + m*(.14*H + .05*E);
    float a = atan(r.y, r.x) - base; a = mod(a, seg); a = abs(a - seg*.5) + base;
    gS *= z;
    return c + vec2(cos(a), sin(a))*length(r)*z/sz;
  } else if (md == 3) {      // Melt, in the direction of the angle
    vec2 dn = rot2(vec2(0., 1.), ang), pe = vec2(dn.y, -dn.x);
    float drip = pow(max(0., fbm(vec2(dot(p, pe)*.018/sz, T*.1 + P*.05)) - .36)*2.6, 1.4);
    return p - dn*m*(30. + 190.*E + 110.*H)*drip*smoothstep(-650., 500., dot(r, dn));
  } else if (md == 4) {      // Mirror across a moving line
    float a = ang + (mod(S, 2.) < 1. ? 0. : 1.5708);
    vec2 nr = vec2(cos(a), sin(a));
    float dd = dot(r, nr) - m*(50.*sin(P*.4) + 70.*(E - .3))*sz;
    return dd < 0. ? p - 2.*dd*nr : p;
  } else if (md == 5) {      // Squash
    float q = m*(.38*H + .1*E);
    vec2 rr = rot2(r, -ang)*vec2(1./(1. + q), 1./max(.4, 1. - .7*q));
    return c + rot2(rr, ang);
  } else if (md == 6) {      // Flag wave
    vec2 rr = rot2(r, -ang);
    rr += m*vec2((10. + 48.*E + 26.*H)*sin(rr.y*.011/sz - T*3. - P), (6. + 22.*E)*sin(rr.x*.014/sz + T*2.));
    return c + rot2(rr, ang);
  } else if (md == 8) {      // Tile
    float z = 1. + m*(.5 + 1.*E + .7*H); gS *= z;
    vec2 cell = vec2(780., 1330.)*sz, q = rot2(r, -ang)*z;
    return c + mod(q + cell*.5, cell) - cell*.5;
  } else if (md == 9) {      // Liquify
    vec2 w = vec2(fbm(p*.003/sz + vec2(T*.08, P*.15)), fbm(p*.003/sz + vec2(4.1, -T*.08 + P*.15))) - .5;
    return p + w*m*(140. + 280.*E + 140.*H);
  } else if (md == 11) {     // Displace: the background's light and dark push the logo around
    float e = 6.*sz;
    vec2 g = vec2(lumAt(p + vec2(e, 0.)) - lumAt(p - vec2(e, 0.)), lumAt(p + vec2(0., e)) - lumAt(p - vec2(0., e)));
    return p + rot2(g, ang)*m*(260. + 900.*E + 500.*H) + rot2(vec2(0., 1.), ang)*(lumAt(p) - .5)*m*(30. + 90.*H);
  }
  return p;
}
vec4 txt(vec2 fc){
  if (uTxtOn == 0) return vec4(0.);
  vec2 pc = vec2(fc.x, uRes.y - fc.y);
  pc = (pc - uTxtC)/uTxtX.x + uTxtC - uTxtX.yz;
  if (pc.x < 0. || pc.y < 0. || pc.x > uRes.x || pc.y > uRes.y) return vec4(0.);
  vec2 t = texture(uTxt, pc/uRes).rg;
  float a = t.r*uTxtX.w, g = min(1., t.g*uTxtGlow)*(1. - a);
  return vec4(uTxtCol*(a + g), a + g*.85);
}

L fx(int i, vec2 p){
  float a = uA[i], E = uE[i], H = uH[i], P = uP[i]; int f = uFx[i];
  vec2 c = uAx[i].xy, ax = uAx[i].zw, n = vec2(-ax.y, ax.x);
  vec2 r = p - c; float al = dot(r, ax), ac = dot(r, n);
  float t0 = uT[i].x, t1 = uT[i].y, len = t1 - t0, tn = (al - t0) / len;
  L o; o.glow = .15 + .5*E*a; o.alpha = 1.; o.spark = 0.; o.ghost = 0.; o.fillA = 0.; o.d2 = 0.;
  float d;
  if (f == 0) {            // Pulse: swell + punch on the beat
    float k = 1. + a*(.12*H + .04*E);
    d = sd(i, c + r/k)*k - a*(.8*E + 2.*H);
    o.d = vec3(d); o.glow = .2 + a*(.5*E + 1.4*H);
  } else if (f == 1) {     // Wave travelling along the stroke
    float amp = a*(3. + 14.*E + 8.*H);
    float w = sin(tn*6.2832*1.5 - P*2.2);
    d = sd(i, p - n*amp*w) - a*2.*E;
    o.d = vec3(d);
  } else if (f == 2) {     // Glitch: sliced offsets + RGB split
    float s = uSeed[i];
    float sh = mix(12., 44., h11(s*3.1));
    float band = floor(p.y/sh);
    float mv = step(.45, h21(vec2(band, s)));
    float off = (h21(vec2(band*1.7, s + .3)) - .5)*2.*a*(64.*H + 5.*E)*mv;
    vec2 q = p + vec2(off, 0.);
    float sp = a*(.8 + 8.*H + 2.5*E);
    float dr = sd(i, q + vec2(sp, 0.)), dc = sd(i, q - vec2(sp, 0.));
    o.d = vec3(dr, dc, dc);
    float blk = h21(floor(p/vec2(46., 11.)) + s);
    o.alpha = 1. - step(1. - .16*H*a, blk);
    o.glow = .1 + .4*E*a;
  } else if (f == 3) {     // Shimmer: sparkle halo + jitter
    float j = floor(uTime*24.);
    vec2 q = p + (vec2(h11(j + float(i)*9.), h11(j*1.3 + 7.)) - .5)*a*7.*H;
    d = sd(i, q); o.d = vec3(d);
    float nz = vn(p*.10 + vec2(0., uTime*1.7)) * vn(p*.23 - vec2(uTime*2.1, 0.));
    float halo = exp(-max(d, 0.)/22.) * step(-2., d);
    o.spark = smoothstep(.60 - .28*E*a, .66, nz) * halo * a * (.35 + 1.5*E + H);
    o.glow = .2 + a*(1.2*E + 1.6*H);
  } else if (f == 4) {     // Liquid: noise warp
    float sp = uTime*.3 + P*.45;
    vec2 w = vec2(fbm(p*.007 + vec2(sp, 0.)), fbm(p*.007 + vec2(5.2, 1.3 - sp))) - .5;
    d = sd(i, p + w*a*(24. + 110.*E + 40.*H)) - a*(1.5 + 6.*E);
    o.d = vec3(d);
  } else if (f == 5) {     // Echo: ghost trails
    d = sd(i, p); o.d = vec3(d);
    float off = a*(6. + 30.*H + 10.*E), g = 0.;
    for (int k = 1; k <= 4; k++) {
      float fk = float(k);
      float dk = abs(sd(i, p - n*off*fk)) - .9;
      float cv = clamp(.5 - dk*uFit, 0., 1.);
      g = max(g, cv*(1. - fk/5.)*min(1., .25 + E + H));
    }
    o.ghost = g;
  } else if (f == 6) {     // Shatter: slanted cuts, pieces fly apart
    const float NS = 7.;
    float segP = floor(clamp(tn, 0., .999)*NS), best = 1e5;
    for (int k = -2; k <= 2; k++) {
      float s = segP + float(k);
      if (s < 0. || s > NS - 1.) continue;
      float hs = h11(s*7.13 + uSeed[i]*.37);
      vec2 off = n*(hs - .5)*2.*a*(26.*H + 5.*E) + ax*(s - (NS - 1.)*.5)*a*(5.*H + 1.2*E);
      float rot = (h11(s*3.7 + uSeed[i]) - .5)*a*.3*H;
      vec2 sc = c + ax*(t0 + (s + .5)/NS*len);
      vec2 q = p - off - sc; float cr = cos(rot), sr = sin(rot);
      q = sc + vec2(cr*q.x - sr*q.y, sr*q.x + cr*q.y);
      float lo = 1e5, hi = 1e5;
      if (s > .5) { float an = (h11(s*5.31 + float(i)) - .5)*1.3; vec2 nb = cos(an)*ax + sin(an)*n; lo = dot(q - (c + ax*(t0 + s/NS*len)), nb); }
      if (s < NS - 1.5) { float an = (h11((s + 1.)*5.31 + float(i)) - .5)*1.3; vec2 nb = cos(an)*ax + sin(an)*n; hi = -dot(q - (c + ax*(t0 + (s + 1.)/NS*len)), nb); }
      best = min(best, max(sd(i, q), -min(lo, hi) - 1.5 + a*3.5*H));
    }
    o.d = vec3(best); o.glow = .15 + a*(.4*E + .8*H);
  } else if (f == 7) {     // Neon: glowing outline ring
    d = sd(i, p);
    float w = .9 + a*(1. + 3.*E + 3.5*H);
    o.d = vec3(abs(d) - w); o.d2 = d;
    o.fillA = .08 + .35*H*a;
    o.glow = .3 + a*(.7*E + 1.1*H);
  } else if (f == 8) {     // Ripple: rings burst outward on each hit
    d = sd(i, p) - a*1.2*H; o.d = vec3(d);
    float r1 = min(116., (1. - H)*a*120.), rg = 0.;
    for (int k = 0; k < 2; k++) {
      float rk = k == 0 ? r1 : r1*.5;
      float cv = clamp(.5 - (abs(d - rk) - (1. + 1.5*H))*uFit, 0., 1.)*step(.5, d);
      rg = max(rg, cv*pow(H, .6)*(k == 0 ? 1. : .55)*(1. - rk/122.));
    }
    o.ghost = rg; o.glow = .2 + a*(.4*E + .6*H);
  } else if (f == 9) {     // Pixel: mosaic blocks grow on the beat
    float bs = 1. + a*(4.*E + 22.*H);
    d = sd(i, (floor(p/bs) + .5)*bs); o.d = vec3(d);
  } else if (f == 10) {    // Halftone: the fill breaks into print dots
    d = sd(i, p);
    const float g = 10.;
    vec2 pr = vec2(p.x + p.y, p.y - p.x)*.70711;
    vec2 cell = (fract(pr/g) - .5)*g;
    float rad = g*.5*clamp(1.5 - a*(.45*E + .6*H), .5, 1.5);
    o.d = vec3(max(d, length(cell) - rad)); o.glow = .15 + .4*E*a;
  } else if (f == 11) {    // Strobe: flashes bright on hits, dims between
    d = sd(i, p) - a*1.2*H; o.d = vec3(d);
    float on = clamp(H*1.4 + E*.25, 0., 1.);
    o.alpha = clamp(1. - a*.75*(1. - on), .12, 1.);
    o.glow = .1 + a*2.2*H;
  } else if (f == 12) {    // Dissolve: the stroke crumbles into grains
    d = sd(i, p); o.d = vec3(d);
    float n1 = vn(p*.22 + float(i)*13.)*.65 + vn(p*.9)*.35;
    float th = a*(.08 + .5*E + .35*H)*(1. - .6*clamp(-d/30., 0., 1.));
    o.alpha = smoothstep(th - .03, th + .03, n1);
    float dust = step(.86 - .12*E*a, vn(p*.45 + vec2(uTime*3., -uTime*14.)))*exp(-max(d, 0.)/28.)*step(0., d);
    o.spark = dust*a*(.25 + .9*E + .6*H);
  } else if (f == 13) {    // Hologram: scanlines and row jitter
    float row = floor(p.y/3.);
    float jt = (h21(vec2(row, floor(uTime*30.))) - .5)*a*14.*H*step(.6, h21(vec2(row*.37, floor(uTime*15.))));
    vec2 q = p + vec2(jt, 0.);
    float sp = a*(.5 + 2.*E);
    float dr = sd(i, q + vec2(sp, 0.)), dc = sd(i, q - vec2(sp, 0.));
    o.d = vec3(dr, dc, dc);
    float s = .5 + .5*sin(p.y*1.4 - uTime*9. - P*2.);
    o.alpha = mix(1., .25 + .75*s, clamp(a*(.55 + .4*E), 0., 1.));
    o.glow = .25 + a*(.8*E + .8*H);
  } else {
    d = sd(i, p); o.d = vec3(d); o.glow = .15;
  }
  return o;
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 p = vec2(fc.x - uRes.x*.5, uRes.y*.5 - fc.y)/uFit + uCenter;
  float gr = vn(p*.35)*.6 + vn(p*1.1)*.4;
  vec2 pw = mangle(mangle(p, 1), 0);
  int ke = uMgM[0] == 7 ? 0 : uMgM[1] == 7 ? 1 : -1, kf = uMgM[0] == 10 ? 0 : uMgM[1] == 10 ? 1 : -1;
  float dr[4], fz = 0.;
  vec2 fc0 = uCenter;
  if (kf >= 0) {             // Fuse: how far strokes pull toward the centre
    fz = uMgV[kf].x*clamp(.12 + .3*uMgV[kf].y + .5*uMgV[kf].z, 0., .8); fc0 = uCenter + uMgO[kf].xy;
    for (int j = 0; j < 4; j++) dr[j] = sd(j, pw + (uAx[j].xy - fc0)*fz);
  }
  vec4 acc = vec4(0.);
  for (int i = 0; i < 4; i++) {
    vec2 pi = pw;
    if (ke >= 0) pi -= normalize(uAx[i].xy - uCenter - uMgO[ke].xy + vec2(.01))*uMgV[ke].x*(30.*uMgV[ke].y + 110.*uMgV[ke].z)*uMgC[ke].y;   // Explode
    if (kf >= 0) pi += (uAx[i].xy - fc0)*fz;
    L l = fx(i, pi);
    l.d /= gS;
    if (kf >= 0) {           // Fuse: strokes melt into each other
      float o = 1e5; for (int j = 0; j < 4; j++) if (j != i) o = min(o, dr[j]);
      float k = uMgV[kf].x*(18. + 50.*uMgV[kf].y + 40.*uMgV[kf].z)*uMgC[kf].y;
      l.d = min(l.d, vec3(max(smin(l.d.r, o, k), -o), max(smin(l.d.g, o, k), -o), max(smin(l.d.b, o, k), -o)));
    }
    vec3 col = uCol[i];
    vec3 cov = clamp(.5 - l.d*uFit, 0., 1.);
    float cmax = max(cov.r, max(cov.g, cov.b));
    float gd = max(min(l.d.r, min(l.d.g, l.d.b)), 0.);
    float g = uGlow*l.glow*(.55*exp(-gd/16.) + .45*exp(-gd/60.))*(1. - cmax)*(1. - smoothstep(50., R - 4., gd*gS));
    g = min(g, .85);
    vec4 fill;
    if (uFx[i] == 7) {
      float ci = clamp(.5 - l.d2*uFit, 0., 1.);
      vec3 hot = mix(col, vec3(1.), .4);
      float ia = ci*l.fillA*(1. - cmax);
      fill = vec4(hot*cmax + col*ia, cmax + ia);
    } else {
      vec3 inner = clamp(.5 - (l.d + (uFx[i] == 10 ? 0. : uOutline))*uFit, 0., 1.);
      vec3 fcol = col*(1. - uGrain*gr);
      fill = vec4(fcol*inner + uInk*(cov - inner), cmax);
    }
    fill *= l.alpha;
    vec4 gh = vec4(col*l.ghost, l.ghost);
    vec4 gw = vec4(col*g, g*.9);
    vec4 ln = fill + (gh + gw*(1. - gh.a))*(1. - fill.a);
    float sp = min(l.spark, 1.);
    ln = vec4(vec3(sp), sp) + ln*(1. - sp);
    if (uFocus >= 0 && uFocus != i) ln *= .18;
    acc = ln + acc*(1. - ln.a);
  }
  vec4 bg = bgAt((mix(p, pw, uBgWarp) - uCenter)*uFit);
  vec4 tx = txt(fc);
  if (uTxtFront == 0) bg = tx + bg*(1. - tx.a);
  outC = acc + bg*(1. - acc.a);
  if (uTxtFront == 1) outC = tx + outC*(1. - tx.a);
  outC *= uFade;
}`;

function sh(type, src){ const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
let pg, U = {};
if (gl) {
  pg = gl.createProgram();
  gl.attachShader(pg, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pg);
  if (!gl.getProgramParameter(pg, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pg));
  gl.useProgram(pg);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pg, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  for (const n of ['uSdf','uRes','uCenter','uFit','uTime','uOutline','uGlow','uGrain','uBg','uInk','uFocus','uE','uH','uP','uA','uSeed','uFx','uCol','uAx','uT','uBgTex','uBgMode','uBgSize','uBgDim','uBgRect','uBgFill','uBgXf','uBgFit','uTxt','uTxtOn','uTxtFront','uTxtCol','uTxtX','uTxtC','uTxtGlow','uMgM','uMgV','uMgC','uMgO','uBgWarp','uBgFlip','uFade','uBgR'])
    U[n] = gl.getUniformLocation(pg, n);
  const ax = new Float32Array(16), tt = new Float32Array(8);
  META.lines.forEach((m, i) => { ax.set([m.c[0]*META.W, m.c[1]*META.H, m.ax[0], m.ax[1]], i*4); tt.set([m.t0, m.t1], i*2); });
  gl.uniform4fv(U.uAx, ax); gl.uniform2fv(U.uT, tt); gl.uniform1i(U.uSdf, 0); gl.uniform1i(U.uBgTex, 1); gl.uniform1i(U.uTxt, 2);
}
let texReady = false;
const img = new Image();
img.onload = () => {
  if (!gl) return;
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  texReady = true;
};
img.src = ATLAS_SRC;
let bgTex = null;
function uploadBg(el){
  if (!gl) return;
  gl.activeTexture(gl.TEXTURE1);
  if (!bgTex) {
    bgTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, bgTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  } else gl.bindTexture(gl.TEXTURE_2D, bgTex);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el); } catch(e) {}
  gl.activeTexture(gl.TEXTURE0);
}

const hex = h => [1,3,5].map(k => parseInt(h.slice(k, k+2), 16)/255);

/* text layer: drawn once into a texture (sharp in red, soft glow in green), moved and lit in the shader */
let txtTex = null, txtKey = '', txtC = [0, 0], fontTick = 0;
const fontOf = name => FONTS.find(f => f.name === name) || FONTS[0];
function loadFont(name){ const f = fontOf(name); if (document.fonts && document.fonts.load) document.fonts.load(`${f.w} 40px "${f.name}"`).then(() => { fontTick++; }).catch(() => {}); }
function layoutText(g, W, H){
  const t = cfg.txt, f = fontOf(t.font), tp = t.size/100*H, sp = tp*.42;
  const T = t.upper ? t.title.toUpperCase() : t.title, S = t.upper ? t.sub.toUpperCase() : t.sub;
  const x = t.align === 'left' ? W*.07 : t.align === 'right' ? W*.93 : W/2, maxW = W*.86;
  const gap = T && S ? tp*.28 : 0, blockH = (T ? tp : 0) + (S ? sp : 0) + gap;
  let y = t.y/100*H - blockH/2;
  y = Math.max(tp*.1, Math.min(H - blockH - tp*.1, y));
  const cy = y + blockH/2;
  g.textAlign = t.align; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  const put = (s, px, yy) => {
    if (!s) return;
    g.font = `${f.w} ${px}px "${f.name}", Archivo, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = (t.spacing/100*px).toFixed(1) + 'px';
    const w = g.measureText(s).width;
    if (w > maxW) { px *= maxW/w; g.font = `${f.w} ${px}px "${f.name}", Archivo, sans-serif`; if ('letterSpacing' in g) g.letterSpacing = (t.spacing/100*px).toFixed(1) + 'px'; }
    g.fillText(s, x, yy);
  };
  put(T, tp, y + tp/2);
  put(S, sp, y + (T ? tp + gap : 0) + sp/2);
  return [x, cy, tp];
}
function buildText(W, H){
  const t = cfg.txt, key = [W, H, t.title, t.sub, t.font, t.size, t.y, t.align, t.upper, t.spacing, fontTick].join('|');
  if (key === txtKey) return; txtKey = key;
  const c1 = document.createElement('canvas'), c2 = document.createElement('canvas');
  c1.width = c2.width = W; c1.height = c2.height = H;
  const g1 = c1.getContext('2d', {willReadFrequently:true}), g2 = c2.getContext('2d', {willReadFrequently:true});
  const [x, cy, tp] = layoutText(g1, W, H);
  const blur = Math.max(2, tp*.2);
  if ('filter' in g2) { g2.filter = `blur(${blur}px)`; layoutText(g2, W, H); }
  else { g2.shadowColor = '#fff'; g2.shadowBlur = blur*2; g2.translate(-W*2, 0); g2.shadowOffsetX = W*2; layoutText(g2, W, H); }
  txtC = [t.align === 'center' ? x : t.align === 'left' ? x + W*.2 : x - W*.2, cy];
  const a = g1.getImageData(0, 0, W, H).data, b = g2.getImageData(0, 0, W, H).data, out = new Uint8Array(W*H*4);
  for (let i = 0; i < out.length; i += 4) { out[i] = a[i + 3]; out[i + 1] = b[i + 3]; out[i + 3] = 255; }
  gl.activeTexture(gl.TEXTURE2);
  if (!txtTex) {
    txtTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, txtTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  } else gl.bindTexture(gl.TEXTURE_2D, txtTex);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
  gl.activeTexture(gl.TEXTURE0);
}
const hsh = k => { const x = Math.sin(k*127.1 + 3.1)*43758.5453; return x - Math.floor(x); };

function draw(st, time){
  if (!gl || !texReady) return;
  const W = cv.width, H = cv.height;
  gl.viewport(0, 0, W, H);
  const fit = cfg.size*Math.min(W/(676*1.25), H/(1205*1.18));
  gl.uniform2f(U.uRes, W, H); gl.uniform2f(U.uCenter, 479.5, 720);
  gl.uniform1f(U.uFit, fit); gl.uniform1f(U.uTime, time);
  gl.uniform1f(U.uOutline, cfg.outline ? 1.6 : 0); gl.uniform1f(U.uGlow, +cfg.glow); gl.uniform1f(U.uGrain, +cfg.grain);
  let bg = cfg.bg === 'custom' ? [...hex(cfg.bgCol), 1] : (BGS[cfg.bg] || BGS.transparent);
  const useMedia = cfg.bg === 'media' && media && bgTex;
  gl.uniform1i(U.uBgMode, useMedia ? 1 : 0); gl.uniform2f(U.uBgSize, useMedia ? media.w || 1 : 1, useMedia ? media.h || 1 : 1); gl.uniform1f(U.uBgDim, useMedia ? +cfg.bgDim : 0);
  if (perf && bg[3] === 0) bg = [0,0,0,1];
  gl.uniform4fv(U.uBg, bg); gl.uniform3fv(U.uInk, hex(cfg.ink));
  gl.uniform1i(U.uFocus, st.focus ?? -1);
  gl.uniform1fv(U.uE, st.E); gl.uniform1fv(U.uH, st.H); gl.uniform1fv(U.uP, st.P); gl.uniform1fv(U.uSeed, st.S);
  const tr = typeof auto !== 'undefined' ? auto.tr : null;
  let tk = 1;
  if (tr) { tk = Math.max(0, Math.min(1, (time - tr.t0)/tr.dur)); tk = tk*tk*(3 - 2*tk); if (time - tr.t0 >= tr.dur || time < tr.t0 - 1) auto.tr = null; }
  gl.uniform1fv(U.uA, cfg.lines.map((l, i) => +l.amt*(tr && !tr.keep[i] ? tk : 1)));
  gl.uniform1iv(U.uFx, cfg.lines.map(l => FX.indexOf(l.fx)));
  gl.uniform3fv(U.uCol, cfg.lines.flatMap((l, i) => { const c = hex(l.col); if (!tr) return c; const f = hex(tr.from[i]); return c.map((v, j) => f[j] + (v - f[j])*tk); }));
  const cr = cfg.crop;
  gl.uniform4f(U.uBgRect, cr.l/100, cr.t/100, 1 - cr.r/100, 1 - cr.b/100);
  gl.uniform3f(U.uBgXf, cfg.bgZoom, cfg.bgX, cfg.bgY); gl.uniform1i(U.uBgFit, cfg.bgFit === 'contain' ? 1 : 0);
  gl.uniform4fv(U.uBgFill, [...hex(cfg.bgCol), 1]);
  const Ms = [cfg.mangle, cfg.mangle2], sm = st.m || [{E:0,H:0,P:0,S:0},{E:0,H:0,P:0,S:0}];
  gl.uniform1iv(U.uMgM, Ms.map(M => Math.max(0, MANGLES.indexOf(M.mode))));
  gl.uniform4fv(U.uMgV, Ms.flatMap((M, k) => [+M.amt, sm[k].E, sm[k].H, sm[k].P]));
  gl.uniform4fv(U.uMgC, Ms.flatMap(M => [+M.speed, +M.size, M.angle*Math.PI/180, +M.pieces]));
  gl.uniform3fv(U.uMgO, Ms.flatMap((M, k) => [M.cx*676, M.cy*1205, sm[k].S]));
  gl.uniform1f(U.uBgWarp, +cfg.bgWarp); gl.uniform1i(U.uBgFlip, cfg.bgFlip ? 1 : 0);
  gl.uniform1f(U.uFade, typeof fade !== 'undefined' ? fade.val : 1);
  const BR = cfg.bgReact, rb = st.B ? bandOf(BR.band, st.B) : null, rh = rb ? rb.hit : 0, re2 = rb ? rb.lvl : 0, ra = +BR.amt;
  let bz = 0, bb = 0, bx = 0, by = 0;
  if (BR.mode === 'pulse' || BR.mode === 'both') bz = ra*(.07*rh + .02*re2);
  if (BR.mode === 'flash' || BR.mode === 'both') bb = ra*(.7*rh + .1*re2);
  if (BR.mode === 'shake') { const k = Math.floor(time*30); bx = (hsh(k + 1.7) - .5)*ra*.04*rh; by = (hsh(k + 9.1) - .5)*ra*.04*rh; }
  gl.uniform4f(U.uBgR, bz, bb, bx, by);
  const T = cfg.txt, tOn = !!(T.title.trim() || T.sub.trim());
  gl.uniform1i(U.uTxtOn, tOn ? 1 : 0);
  if (tOn) {
    buildText(W, H);
    const b = st.B ? bandOf(T.band, st.B) : null, h = b ? b.hit : 0, e = b ? b.lvl : 0, a = +T.amt;
    let sc = 1, ox = 0, oy = 0, al = 1, glow = .25*(+cfg.glow);
    if (T.react === 'pulse') sc = 1 + a*(.09*h + .03*e);
    else if (T.react === 'shake') { const k = Math.floor(time*30); ox = (hsh(k) - .5)*a*.03*H*h; oy = (hsh(k + 7.3) - .5)*a*.03*H*h; }
    else if (T.react === 'flicker') al = 1 - Math.min(.85, a*.9*h*hsh(Math.floor(time*24)));
    else if (T.react === 'glow') glow += a*(.3 + 1.6*h + .5*e);
    gl.uniform4f(U.uTxtX, sc, ox, oy, al); gl.uniform2f(U.uTxtC, txtC[0], txtC[1]); gl.uniform1f(U.uTxtGlow, glow);
    gl.uniform3fv(U.uTxtCol, hex(T.color)); gl.uniform1i(U.uTxtFront, T.layer === 'front' ? 1 : 0);
  } else gl.uniform1i(U.uTxtFront, 0);
  gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

