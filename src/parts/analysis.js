/* ---------- audio analysis ---------- */
const N = 2048, HALF = N/2;
const REV = new Uint32Array(N), COS = new Float32Array(HALF), SIN = new Float32Array(HALF), HANN = new Float32Array(N);
for (let i = 0, b = Math.log2(N); i < N; i++) { let r = 0; for (let k = 0; k < b; k++) r |= ((i >> k) & 1) << (b - 1 - k); REV[i] = r; HANN[i] = .5 - .5*Math.cos(2*Math.PI*i/(N - 1)); }
for (let k = 0; k < HALF; k++) { COS[k] = Math.cos(2*Math.PI*k/N); SIN[k] = Math.sin(2*Math.PI*k/N); }

class Analyzer {
  constructor(sr){
    this.sr = sr; this.re = new Float32Array(N); this.im = new Float32Array(N);
    this.mag = new Float32Array(HALF); this.lm = new Float32Array(HALF); this.prev = new Float32Array(HALF);
    this.bins = BANDS.map(b => [Math.max(1, Math.round(b.lo*N/sr)), Math.min(HALF - 1, Math.round(b.hi*N/sr))]);
    this.b = BANDS.map(() => ({peak:-45, lvl:0, mean:0, dev:0, pf:0, last:-9, hit:0, onset:false}));
    this.t = 0; this.n = 0;
  }
  step(x, dt, sens){
    const {re, im, mag, lm, prev} = this;
    for (let i = 0; i < N; i++) { const j = REV[i]; re[i] = (x[j] || 0)*HANN[j]; im[i] = 0; }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N/size;
      for (let i = 0; i < N; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
        const l = i + j + half, tr = re[l]*COS[k] + im[l]*SIN[k], ti = im[l]*COS[k] - re[l]*SIN[k];
        re[l] = re[i + j] - tr; im[l] = im[i + j] - ti; re[i + j] += tr; im[i + j] += ti;
      }
    }
    for (let k = 0; k < HALF; k++) { mag[k] = Math.hypot(re[k], im[k])*(4/N); lm[k] = Math.log1p(mag[k]*200); }
    this.t += dt; this.n++;
    const range = 34 - 18*sens, kThr = 2.6 - 1.7*sens;
    BANDS.forEach((B, bi) => {
      const s = this.b[bi], [lo, hi] = this.bins[bi];
      let p = 0, fl = 0;
      for (let k = lo; k <= hi; k++) { p += mag[k]*mag[k]; const df = lm[k] - prev[k]; if (df > 0) fl += df; }
      const cnt = hi - lo + 1; p /= cnt; fl /= cnt;
      const db = 10*Math.log10(p + 1e-20);
      s.peak = Math.max(db, s.peak - dt*3, -62);
      let x = db < -78 ? 0 : Math.min(1, Math.max(0, (db - (s.peak - range))/range));
      x = Math.pow(x, 1.6);
      s.lvl += (x - s.lvl)*(1 - Math.exp(-dt/(x > s.lvl ? .025 : .16)));
      const thr = s.mean + kThr*s.dev + .002;
      s.onset = false;
      if (this.n > 8 && fl > thr && fl > s.pf && this.t - s.last > B.ref && db > -72) {
        s.onset = true; s.last = this.t;
        s.hit = Math.max(s.hit, Math.min(1, .55 + .45*(fl - s.mean)/(4*s.dev + 1e-6)));
      } else s.hit *= Math.exp(-dt/B.dec);
      const ka = 1 - Math.exp(-dt/.9);
      s.mean += (fl - s.mean)*ka; s.dev += (Math.abs(fl - s.mean) - s.dev)*ka; s.pf = fl;
    });
    prev.set(lm);
  }
  idle(dt){ for (const s of this.b) { s.lvl *= Math.exp(-dt/.25); s.hit *= Math.exp(-dt/.15); s.onset = false; } }
}

/* beat clock: kick on every beat, snare on 2 & 4, hats on eighths */
class BeatClock {
  constructor(){ this.b = BANDS.map(() => ({lvl:0, hit:0, onset:false})); this.lastBeat = -1; this.last8 = -1; }
  step(t, bpm){ return this.stepB(t*bpm/60, bpm); }
  stepB(B, bpm){
    const spb = 60/bpm, beat = Math.floor(B), f = B - beat, e8 = Math.floor(B*2), f8 = B*2 - e8;
    this.B = B; this.spb = spb;
    const kick = Math.exp(-f*spb/.11), sn = beat % 2 === 1 ? Math.exp(-f*spb/.13) : 0, hat = Math.exp(-f8*spb*.5/.04)*(e8 % 2 ? 1 : .6);
    const bass = .45 + .35*Math.sin(B*Math.PI/2), mid = .35 + .3*Math.sin(B*Math.PI/4 + 1);
    const newBeat = beat !== this.lastBeat, new8 = e8 !== this.last8;
    this.lastBeat = beat; this.last8 = e8;
    const v = [
      [.15 + .85*kick, kick, newBeat],
      [Math.max(bass, .5*kick), beat % 4 === 0 || beat % 4 === 2 ? kick : (beat % 4 === 3 && f > .5 ? Math.exp(-(f - .5)*spb/.12) : 0), newBeat && beat % 2 === 0],
      [mid + .3*sn, beat % 4 === 0 ? kick*.8 : 0, newBeat && beat % 4 === 0],
      [.1 + .9*sn, sn, newBeat && beat % 2 === 1],
      [.25 + .75*hat, hat, new8],
      [.3 + .5*kick + .3*sn, Math.max(kick, sn), newBeat]
    ];
    v.forEach(([lvl, hit, on], i) => { const s = this.b[i]; s.lvl = Math.min(1, lvl); s.hit = hit; s.onset = on; });
    return {beat, f};
  }
  /* a pulse at a fixed division for one line (or the mangle, i = 4) */
  rate(i, id){
    const r = RI[id]; if (!r || !r.d || this.B == null) return null;
    this.lc = this.lc || [];
    const ph = this.B/r.d - (r.o || 0), c = Math.floor(ph), f = ph - c, len = r.d*this.spb;
    const hit = Math.exp(-f*len/Math.min(.2, len*.4)), on = this.lc[i] !== undefined && this.lc[i] !== c;
    this.lc[i] = c;
    return {lvl:.15 + .85*hit, hit, onset:on};
  }
  idle(){ for (const s of this.b) { s.lvl *= .9; s.hit *= .85; s.onset = false; } }
}

/* per-line state driven by band values */
/* DAW track states, one per MIDI channel (index 1-16) */
const dawT = Array.from({length:17}, () => ({lvl:0, hit:0, onset:false, pend:false, cc:0, note:0, seen:0}));
function dawTick(dt){ for (const t of dawT) { t.onset = t.pend; t.pend = false; t.hit *= Math.exp(-dt/.18); t.note *= Math.exp(-dt/.3); t.lvl = Math.max(t.cc, t.note); } }
const quiet = {lvl:0, hit:0, onset:false};
function bandOf(id, bands){
  if (id && id.charCodeAt(0) === 99 && id.charCodeAt(1) === 104) return dawT[+id.slice(2)] || quiet;
  if (id && id.charCodeAt(0) === 105 && id.charCodeAt(1) === 110) { const pr = typeof live !== 'undefined' && live && live.pairs ? live.pairs[+id.slice(2) - 1] : null; return pr ? pr.az.b[BI.mix] : quiet; }
  return bands[BI[id]] || bands[0];
}
function lineState(){ return {E:new Float32Array(4), H:new Float32Array(4), P:new Float32Array(4), S:new Float32Array([11,23,37,51]), m:[{E:0, H:0, P:0, S:3}, {E:0, H:0, P:0, S:7}], B:null, focus:-1}; }
/* bc: the beat clock when it drives the visuals, so lines with their own rate pulse at that division */
function updateLines(st, bands, dt, rand = Math.random, bc = null){
  cfg.lines.forEach((l, i) => {
    const b = (bc && l.rate && l.rate !== 'pattern' && bc.rate(i, l.rate)) || bandOf(l.band, bands);
    st.E[i] = b.lvl; st.H[i] = b.hit;
    st.P[i] += dt*(.6 + 3.5*b.lvl*Math.max(.3, +l.amt));
    if (b.onset) st.S[i] = rand()*997;
  });
  [cfg.mangle, cfg.mangle2].forEach((M, k) => {
    const s = st.m[k], b = (bc && M.rate && M.rate !== 'pattern' && bc.rate(4 + k, M.rate)) || bandOf(M.band, bands), pu = M.punch ?? .5;
    s.E = b.lvl*(1.5 - pu); s.H = b.hit*(.5 + pu);
    s.P += dt*(.4 + 2.5*b.lvl*Math.max(.3, +M.amt))*(M.speed ?? 1);
    if (b.onset) s.S = Math.floor(rand()*997);
  });
  st.B = bands;
}
/* repeatable random numbers for exports */
function seeded(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296; }; }

