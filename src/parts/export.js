/* ---------- saving files ---------- */
const dlP = window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
async function saveFile(name, blob){
  const dl = await Promise.race([dlP, new Promise(r => setTimeout(() => r(undefined), 1500))]);
  if (dl) {
    try { await dl.save({filename:name, data:blob}); return true; }
    catch(e) { if (e && e.code === 'declined') return false; showStatus('Saving failed: ' + (e && e.message || 'unavailable'), 0, true); return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return true;
}
const prog = $('#prog'), progBar = $('#progBar'), progTxt = $('#progTxt');
function showStatus(t, frac, done){ prog.hidden = false; $('#cancel').hidden = !!done; progTxt.textContent = t; progBar.style.width = ((frac ?? 0)*100).toFixed(1) + '%'; }
let cancelFlag = false, stopRec = null;
$('#cancel').addEventListener('click', () => { cancelFlag = true; if (stopRec) stopRec(); else prog.hidden = true; });
const stamp = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`; };
const arTag = () => cfg.ar.replace(':', 'x');

/* still */
$('#stillBtn').addEventListener('click', async () => {
  setFixed(ASPECT[cfg.ar]); draw({...live_st, focus:-1}, performance.now()/1000);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  setFixed(null);
  if (blob) saveFile(`logo-${arTag()}-${stamp()}.png`, blob);
});

/* realtime recording */
const pick = list => list.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
/* MP4 (H.264 + AAC where the browser has it) and MKV; no WebM */
const MP4 = ['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1.4d002a,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4;codecs=avc1,opus','video/mp4'];
const MKV = ['video/x-matroska;codecs=avc1,opus','video/x-matroska;codecs=avc1','video/x-matroska;codecs=vp9,opus','video/x-matroska'];
const ALPHA = ['video/x-matroska;codecs=vp9,opus','video/x-matroska;codecs=vp8,opus','video/x-matroska;codecs=vp9','video/x-matroska;codecs=vp8'];
const extOf = m => m.includes('matroska') ? 'mkv' : 'mp4';
/* The browser's MKV leaves its length out of the header (it is written as it records). Add it, so players and
   editors show the duration and can seek. Only the simple layout browsers write is changed; anything else is kept as is. */
async function mkvWithDuration(blob, ms, fps){
  try {
    const a = new Uint8Array(await blob.arrayBuffer());
    const id = i => { const b = a[i], n = b & 0x80 ? 1 : b & 0x40 ? 2 : b & 0x20 ? 3 : b & 0x10 ? 4 : 0; if (!n) throw 0; let v = 0; for (let k = 0; k < n; k++) v = v * 256 + a[i + k]; return {v, n}; };
    const size = i => { const b = a[i]; let n = 1, m = 0x80; while (n <= 8 && !(b & m)) { n++; m >>= 1; } if (n > 8) throw 0; let v = b & (m - 1), unknown = v === m - 1; for (let k = 1; k < n; k++) { v = v * 256 + a[i + k]; if (a[i + k] !== 255) unknown = false; } return {v, n, unknown}; };
    let e = id(0); if (e.v !== 0x1A45DFA3) return blob;
    let z = size(e.n), i = e.n + z.n + z.v;
    e = id(i); if (e.v !== 0x18538067) return blob;
    const seg = size(i + e.n); if (!seg.unknown) return blob;
    i += e.n + seg.n;
    while (i < a.length - 16) {
      e = id(i); z = size(i + e.n);
      const start = i + e.n + z.n, end = start + z.v;
      if (e.v === 0x114D9B74 || e.v === 0x1C53BB6B || z.unknown) return blob;   // a seek index or cues would point at shifted bytes
      if (e.v === 0x1549A966) {
        if (end > a.length) return blob;
        /* the true length: the last frame's time in the clusters (often of unknown size), plus one frame */
        try {
          let j = end, ct = 0, lastT = -1;
          while (j < a.length - 4) {
            const c = id(j), cz = size(j + c.n), d = j + c.n + cz.n;
            if (c.v === 0x1F43B675) { j = d; continue; }                 // cluster: step inside
            if (c.v === 0xE7) { ct = 0; for (let k = 0; k < cz.v; k++) ct = ct * 256 + a[d + k]; }
            else if (c.v === 0xA3) { const tn = size(d).n, rel = (a[d + tn] << 24 >> 16) | a[d + tn + 1]; lastT = Math.max(lastT, ct + rel); }
            if (cz.unknown) break;
            j = d + cz.v;
          }
          if (lastT > 0) ms = lastT + 1000 / (fps || 30);
        } catch (x) {}
        let scale = 1e6;
        for (let j = start; j < end;) { const c = id(j), cz = size(j + c.n), d = j + c.n + cz.n; if (c.v === 0x4489) return blob; if (c.v === 0x2AD7B1) { scale = 0; for (let k = 0; k < cz.v; k++) scale = scale * 256 + a[d + k]; } j = d + cz.v; }
        const dur = new Uint8Array(11); dur[0] = 0x44; dur[1] = 0x89; dur[2] = 0x88; new DataView(dur.buffer).setFloat64(3, ms * 1e6 / (scale || 1e6));
        const len = new Uint8Array(8); len[0] = 0x01; let n = z.v + 11; for (let k = 7; k >= 1; k--) { len[k] = n & 255; n = Math.floor(n / 256); }
        return new Blob([a.slice(0, i + e.n), len, a.slice(start, end), dur, blob.slice(end)], {type:blob.type});
      }
      i = end;
    }
  } catch (x) {}
  return blob;
}
/* What this browser can save. Its own recorder (MediaRecorder) makes MP4 and MKV in Chrome and Edge and MP4 in Safari.
   Where it can't (Firefox), the frames and sound are encoded with WebCodecs and written with mp4-muxer and webm-muxer. */
const MR = {mp4:pick(MP4), mkv:pick(MKV)}, WC = {mp4:false, mkv:false};
const FMTS = ['mp4', 'mkv', 'both'], FMT_NAME = {mp4:'MP4', mkv:'MKV', both:'MP4 and MKV'};
const canFmt = f => f === 'both' ? !!(MR.mp4 && MR.mkv) || (WC.mp4 && WC.mkv) : !!MR[f] || WC[f];
/* one way of recording per take: the browser's recorder when it can make every file asked for, otherwise WebCodecs */
function recPlan(){
  const exts = cfg.recFmt === 'both' ? ['mp4', 'mkv'] : [cfg.recFmt];
  if (exts.every(e => MR[e])) return {via:'mr', exts, mimes:exts.map(e => MR[e])};
  if (exts.every(e => WC[e])) return {via:'wc', exts};
  return null;
}
const isChromium = !!(navigator.userAgentData?.brands || []).find(b => /Chrom/.test(b.brand));
if (isChromium && pick(ALPHA)) $('#alphaBtn').hidden = false;
const NOTE0 = $('#expNote').textContent;
function syncFmt(){   /* offer only the formats this browser can make; a choice it can't make is kept for other browsers */
  const sel = $('#recFmt'), any = FMTS.some(canFmt);
  for (const o of sel.options) { const ok = canFmt(o.value); o.disabled = !ok; o.textContent = FMT_NAME[o.value] + (ok || !any ? '' : ' (not in this browser)'); }
  if (!canFmt(cfg.recFmt)) { const f = FMTS.find(canFmt); if (f) cfg.recFmt = f; }
  sel.value = canFmt(cfg.recFmt) ? cfg.recFmt : 'mp4';
  sel.disabled = !any; $('#recBtn').disabled = !any;
  $('#expNote').textContent = any ? NOTE0 : "This browser can't save MP4 or MKV video. Use Chrome, Edge or Safari, or export PNG frames.";
  recLabel();
}
$('#recFmt').addEventListener('change', e => { cfg.recFmt = e.target.value; persist(); recLabel(); });
async function wcVideoConf(w, h, fps){
  if (!('VideoEncoder' in window && 'VideoFrame' in window)) return null;
  const br = Math.min(24e6, Math.round(w*h*fps*.25)), lv = fps > 30 ? '2a' : '28', AVC = 'V_MPEG4/ISO/AVC';
  for (const [codec, mp4, mkv] of [[`avc1.6400${lv}`, 'avc', AVC], [`avc1.4d00${lv}`, 'avc', AVC], [`avc1.42e0${lv}`, 'avc', AVC], ['vp09.00.40.08', 'vp9', 'V_VP9']]) {
    const base = {codec, width:w, height:h, bitrate:br, framerate:fps, ...(mp4 === 'avc' ? {avc:{format:'avc'}} : {})};
    for (const conf of [{...base, latencyMode:'realtime'}, base]) if ((await VideoEncoder.isConfigSupported(conf).catch(() => ({}))).supported) return {conf, mp4, mkv};
  }
  return null;
}
async function wcAudioConf(sr){
  if (!('AudioEncoder' in window && 'AudioData' in window)) return null;
  for (const rate of [sr, 48000]) for (const [codec, mp4, mkv, bitrate] of [['mp4a.40.2', 'aac', 'A_AAC', 256000], ['opus', 'opus', 'A_OPUS', 192000]]) {
    const conf = {codec, sampleRate:rate, numberOfChannels:2, bitrate};
    if ((await AudioEncoder.isConfigSupported(conf).catch(() => ({}))).supported) return {conf, mp4, mkv};
  }
  return null;
}
(async () => {
  await 0;   /* after the rest of this script has run */
  try {
    if (!(MR.mp4 && MR.mkv) && window.MediaStream && (await wcVideoConf(1080, 1920, 30)) && (await wcAudioConf(48000))) { WC.mp4 = !!window.Mp4Muxer; WC.mkv = !!window.WebMMuxer; }
  } catch(e) {}
  syncFmt();
})();
let recording = false;
/* records the canvas (and song audio) in real time; resolves with the video, or null if cancelled */
async function recordClip(mimes, lenS, what){
  ensureCtx();
  const fps = +cfg.fps, sz = ASPECT[cfg.ar];
  setFixed(sz);
  const tracks = [...cv.captureStream(fps).getVideoTracks()];
  if (cfg.src === 'song' && song) tracks.push(...recDest.stream.getAudioTracks());
  if (cfg.src === 'live' && live) tracks.push(...live.stream.getAudioTracks());
  /* one recorder per format, all on the same picture and sound, so MP4 and MKV come out identical */
  const stream = new MediaStream(tracks);
  const recs = mimes.map(mime => { const r = new MediaRecorder(stream, {mimeType:mime, videoBitsPerSecond:Math.min(24e6, sz[0]*sz[1]*fps*.25), audioBitsPerSecond:256000}); r.chunks = []; r.mime = mime; r.ondataavailable = e => e.data.size && r.chunks.push(e.data); return r; });
  recording = true; let t1 = 0;
  const done = Promise.all(recs.map(r => new Promise(res => { r.onstop = res; })));
  stopRec = () => { if (!t1) t1 = performance.now(); recs.forEach(r => { if (r.state !== 'inactive') r.stop(); }); };
  onSongEnd = () => stopRec();
  if (cfg.src === 'song' && song) { if (offset >= song.dur - .05) offset = 0; if (!playing) play(); }
  recs.forEach(r => r.start(250)); const t0 = performance.now();
  const timer = setInterval(() => { const el = (performance.now() - t0)/1000; showStatus(`Recording ${what}${fmt(el)} of ${fmt(lenS)}`, el/lenS); if (el >= lenS) stopRec(); }, 100);
  await done;
  clearInterval(timer); stopRec = null; onSongEnd = () => {}; recording = false;
  if (cfg.src === 'song') pause();
  setFixed(null);
  if (cancelFlag) return null;
  const ms = (t1 || performance.now()) - t0;
  return Promise.all(recs.map(async r => { const blob = new Blob(r.chunks, {type:r.mime.split(';')[0]}), ext = extOf(r.mime); return {blob:ext === 'mkv' ? await mkvWithDuration(blob, ms, fps) : blob, ext}; }));
}
/* records with WebCodecs: each drawn frame and the sound are encoded here and written as MP4 and/or MKV */
const TAP_JS = `registerProcessor('logoviz-tap', class extends AudioWorkletProcessor {
  constructor(){ super(); this.n = 0; this.L = new Float32Array(2048); this.R = new Float32Array(2048); this.t = 0; }
  process(inputs){
    const i = inputs[0], m = 128;
    if (!this.n) this.t = currentTime;
    if (i && i.length) { this.L.set(i[0], this.n); this.R.set(i[1] || i[0], this.n); } else { this.L.fill(0, this.n, this.n + m); this.R.fill(0, this.n, this.n + m); }
    this.n += m;
    if (this.n >= 2048) { this.port.postMessage({t:this.t, L:this.L, R:this.R}, [this.L.buffer, this.R.buffer]); this.L = new Float32Array(2048); this.R = new Float32Array(2048); this.n = 0; }
    return true;
  }
});`;
let tapReady = null;
function tapNode(){   /* an AudioWorklet that hands over the sound with its exact time; null where worklets can't load */
  if (!ctx.audioWorklet || !window.AudioWorkletNode) return Promise.resolve(null);
  if (!tapReady) { const u = URL.createObjectURL(new Blob([TAP_JS], {type:'text/javascript'})); tapReady = ctx.audioWorklet.addModule(u).then(() => true, () => false); }
  return tapReady.then(ok => ok ? new AudioWorkletNode(ctx, 'logoviz-tap', {numberOfInputs:1, numberOfOutputs:1, outputChannelCount:[2], channelCount:2, channelCountMode:'explicit', channelInterpretation:'speakers'}) : null).catch(() => null);
}
async function recordClipWC(exts, lenS, what){
  ensureCtx();
  const fps = +cfg.fps, sz = ASPECT[cfg.ar];
  const src = cfg.src === 'song' && song ? gainNode : cfg.src === 'live' && live ? live.node : null;
  const vc = await wcVideoConf(sz[0], sz[1], fps), ac = src ? await wcAudioConf(ctx.sampleRate) : null;
  if (!vc || (src && !ac)) { showStatus("This browser can't encode video at this size and frame rate. Try 30 fps, or use Chrome, Edge or Safari.", 0, true); return false; }
  const sr = ac ? ac.conf.sampleRate : 0, rate = ctx.sampleRate, AUD = ac ? {sampleRate:sr, numberOfChannels:2} : null;
  setFixed(sz);
  const W = cv.width, H = cv.height;
  let failed = null, ended = false, t1 = 0, k = 0, lastKey = -1e9, outN = 0;
  const muxers = exts.map(ext => ext === 'mp4'
    ? new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(), video:{codec:vc.mp4, width:W, height:H, frameRate:fps}, ...(AUD ? {audio:{codec:ac.mp4, ...AUD}} : {}), fastStart:'in-memory', firstTimestampBehavior:'cross-track-offset'})
    : new WebMMuxer.Muxer({target:new WebMMuxer.ArrayBufferTarget(), type:'matroska', video:{codec:vc.mkv, width:W, height:H, frameRate:fps}, ...(AUD ? {audio:{codec:ac.mkv, ...AUD}} : {}), firstTimestampBehavior:'permissive'}));
  const fail = e => { if (!failed) failed = e || new Error('encoder stopped'); if (stopRec) stopRec(); };
  const venc = new VideoEncoder({output:(c, m) => { try { muxers.forEach(x => x.addVideoChunk(c, m)); } catch(e) { fail(e); } }, error:fail});
  venc.configure({...vc.conf, width:W, height:H});
  const aenc = ac ? new AudioEncoder({output:(c, m) => { try { muxers.forEach(x => x.addAudioChunk(c, m)); } catch(e) { fail(e); } }, error:fail}) : null;
  if (aenc) aenc.configure(ac.conf);
  /* resampling, only when the sound card's rate isn't one the encoder takes */
  const ratio = rate / (sr || rate), last0 = {L:0, R:0}; let rq = 0;
  const resample = (L, R) => {
    if (ratio === 1) return [L, R];
    const last = L.length - 1, n = last >= rq ? Math.floor((last - rq)/ratio) + 1 : 0, oL = new Float32Array(n), oR = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const x = rq + j*ratio, i0 = Math.floor(x), f = x - i0, i1 = Math.min(i0 + 1, last);
      const a = i0 < 0 ? last0.L : L[i0], b = i0 < 0 ? last0.R : R[i0];
      oL[j] = a + (L[i1] - a)*f; oR[j] = b + (R[i1] - b)*f;
    }
    rq += n*ratio - L.length; last0.L = L[last]; last0.R = R[last];
    return [oL, oR];
  };
  let c0 = 0;
  /* takes a block of sound whose first sample was made at graph time t */
  const takeSound = (t, L, R) => {
    if (!aenc || (ended && t >= t1)) return;
    const g = t - c0;
    if (g + L.length/rate <= 0) return;
    if (!outN && g < 0) { const cut = Math.round(-g*rate); L = L.subarray(cut); R = R.subarray(cut); }
    else if (!outN && g > 0) { const pad = Math.round(g*rate), L2 = new Float32Array(pad + L.length), R2 = new Float32Array(pad + R.length); L2.set(L, pad); R2.set(R, pad); L = L2; R = R2; }
    [L, R] = resample(L, R);
    const m = L.length; if (!m) return;
    const data = new Float32Array(m*2); data.set(L); data.set(R, m);
    const ad = new AudioData({format:'f32-planar', sampleRate:sr, numberOfFrames:m, numberOfChannels:2, timestamp:Math.round(outN*1e6/sr), data});
    try { aenc.encode(ad); } catch(e) { fail(e); } finally { ad.close(); }
    outN += m;
  };
  let tap = null, mute = null;
  if (ac) {
    tap = await tapNode();
    if (tap) tap.port.onmessage = e => takeSound(e.data.t, e.data.L, e.data.R);
    else {   /* older route where worklets can't load: a ScriptProcessor, timed from its playback time */
      const N = 2048; tap = ctx.createScriptProcessor(N, 2, 2); tap.channelCount = 2; tap.channelCountMode = 'explicit'; tap.channelInterpretation = 'speakers';
      tap.onaudioprocess = e => { const ib = e.inputBuffer; takeSound(e.playbackTime - 2*N/rate, ib.getChannelData(0).slice(), (ib.numberOfChannels > 1 ? ib.getChannelData(1) : ib.getChannelData(0)).slice()); };
    }
    mute = ctx.createGain(); mute.gain.value = 0;
    src.connect(tap); tap.connect(mute); mute.connect(ctx.destination);
  }
  const clock = () => ac ? ctx.currentTime : performance.now()/1000;
  recording = true;
  const done = new Promise(res => { stopRec = () => { if (ended) return; ended = true; t1 = clock(); frameTap = null; res(); }; });
  onSongEnd = () => stopRec();
  if (cfg.src === 'song' && song) { if (offset >= song.dur - .05) offset = 0; if (!playing) play(); }
  c0 = clock();
  frameTap = () => {
    if (ended || failed) return;
    const el = clock() - c0; if (el < 0) return;
    const want = Math.floor(el*fps + 1e-6);
    if (want < k) return;
    k = want;
    if (venc.encodeQueueSize > 6) return;   /* the encoder is behind: this frame is skipped */
    const key = k - lastKey >= fps*2; if (key) lastKey = k;
    let vf = null;
    try { vf = new VideoFrame(cv, {timestamp:Math.round(k*1e6/fps), duration:Math.round(1e6/fps), alpha:'discard'}); venc.encode(vf, {keyFrame:key}); } catch(e) { fail(e); } finally { if (vf) vf.close(); }
    k++;
  };
  const timer = setInterval(() => { const el = clock() - c0; showStatus(`Recording ${what}${fmt(el)} of ${fmt(lenS)}`, el/lenS); if (el >= lenS) stopRec(); }, 100);
  await done;
  clearInterval(timer); stopRec = null; onSongEnd = () => {}; recording = false;
  if (tap) await new Promise(r => setTimeout(r, 150));   /* the last blocks of sound still on their way */
  if (tap) { try { src.disconnect(tap); } catch(e) {} tap.disconnect(); mute.disconnect(); if (tap.port) tap.port.onmessage = null; else tap.onaudioprocess = null; }
  if (cfg.src === 'song') pause();
  setFixed(null);
  const close = () => { for (const e of [venc, aenc]) if (e && e.state !== 'closed') try { e.close(); } catch(x) {} };
  if (cancelFlag) { close(); return null; }
  try {
    showStatus('Finishing the video…', 1);
    await venc.flush(); if (aenc) await aenc.flush();
    if (failed) throw failed;
    close();
    return muxers.map((x, i) => { x.finalize(); return {blob:new Blob([x.target.buffer], {type:exts[i] === 'mp4' ? 'video/mp4' : 'video/x-matroska'}), ext:exts[i]}; });
  } catch(e) {
    close();
    showStatus('The video could not be made: ' + (e && e.message || e), 0, true);
    return false;
  }
}
const capture = (plan, lenS, what) => plan.via === 'wc' ? recordClipWC(plan.exts, lenS, what) : recordClip(plan.mimes, lenS, what);
async function record(alpha){
  if (recording) { stopRec && stopRec(); return; }
  if (exporting) return;
  const plan = alpha ? (pick(ALPHA) ? {via:'mr', exts:['mkv'], mimes:[pick(ALPHA)]} : null) : recPlan();
  if (!plan) return showStatus("This browser can't record MP4 or MKV. Use Chrome, Edge or Safari, or export PNG frames.", 0, true);
  if (alpha && cfg.bg !== 'transparent') { cfg.bg = 'transparent'; paintBg(); persist(); }
  cancelFlag = false;
  const label = alpha ? $('#alphaBtn') : $('#recLabel'), old = label.textContent;
  label.textContent = 'Stop recording';
  const lenS = cfg.len === 'full' ? (cfg.src === 'song' && song ? song.dur - (offset >= song.dur - .05 ? 0 : pos()) : 600) : +cfg.len;
  const outs = await capture(plan, lenS, '');
  label.textContent = old;
  if (outs === false) return;
  if (!outs) { prog.hidden = true; return; }
  const name = `logo-${arTag()}${alpha ? '-alpha' : ''}-${stamp()}`, saved = [];
  for (const o of outs) {
    showStatus(`Saving ${(o.blob.size/1e6).toFixed(1)} MB ${o.ext.toUpperCase()}…`, 1);
    if (await saveFile(`${name}.${o.ext}`, o.blob)) saved.push(`${o.ext.toUpperCase()} (${(o.blob.size/1e6).toFixed(1)} MB)`);
  }
  showStatus(saved.length ? `Saved ${saved.join(' and ')}.` : 'Not saved.', 1, true);
}
$('#recBtn').addEventListener('click', () => record(false));
$('#alphaBtn').addEventListener('click', () => record(true));
function recLabel(){ if (recording) return; const p = recPlan(); $('#recLabel').textContent = p ? `Record video with audio (${p.exts.map(e => e.toUpperCase()).join(' + ')})` : 'Recording not available here'; }
syncFmt();

/* offline transparent PNG sequence */
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(u8){ let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(entries){
  const parts = [], central = []; let off = 0;
  const enc = new TextEncoder();
  for (const e of entries) {
    const name = enc.encode(e.name), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, e.crc, true); h.setUint32(18, e.size, true); h.setUint32(22, e.size, true); h.setUint16(26, name.length, true);
    parts.push(h, name, e.blob);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(14, 0x21, true);
    c.setUint32(16, e.crc, true); c.setUint32(20, e.size, true); c.setUint32(24, e.size, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(c, name);
    off += 30 + name.length + e.size;
  }
  const cdSize = central.reduce((s, x) => s + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end], {type:'application/zip'});
}
$('#framesBtn').addEventListener('click', async () => {
  if (exporting || recording) return;
  const fps = +cfg.fps, sz = ASPECT[cfg.ar];
  let start = 0, dur;
  if (cfg.src === 'song') { if (!song) return; pause(); start = offset >= song.dur - .05 ? 0 : offset; dur = cfg.len === 'full' ? song.dur - start : Math.min(+cfg.len, song.dur - start); }
  else dur = cfg.len === 'full' ? 60 : +cfg.len;
  dur = Math.min(dur, 60);
  const n = Math.max(1, Math.round(dur*fps));
  exporting = true; cancelFlag = false; setFixed(sz);
  const st = lineState(), an = cfg.src === 'song' ? new Analyzer(song.sr) : null, bc = new BeatClock();
  if (an) for (let t = Math.max(0, start - 1.5); t < start; t += 1/fps) an.step(songWin(t), 1/fps, cfg.sens);
  const entries = [], v = cfg.bg === 'media' && !(media && media.live) ? vid() : null, synced = vidSynced() && cfg.src === 'song', liveV = cfg.bg === 'media' && media && media.live ? media.el : null;
  if (v) v.pause();
  try {
    for (let k = 0; k < n && !cancelFlag; k++) {
      const t = start + k/fps;
      if (an) an.step(songWin(t), 1/fps, cfg.sens); else bc.step(t, cfg.bpm);
      updateLines(st, an ? an.b : bc.b, 1/fps, Math.random, an ? null : bc);
      auto.time = t;
      if (auto.on) autoStep(an ? songBar(t) : {bar:Math.floor(bc.B/4), energy:.45 + .35*Math.sin(Math.floor(bc.B/4)*1.7), drop:false});
      if (v) { await seekVideo(v, synced ? Math.min(t, v.duration || t) : t % (v.duration || 1)); uploadBg(v); }
      else if (liveV) uploadBg(liveV);
      draw(st, t);
      const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
      const u8 = new Uint8Array(await blob.arrayBuffer());
      entries.push({name:`logo_${String(k + 1).padStart(5, '0')}.png`, blob, crc:crc32(u8), size:u8.length});
      if (k % 3 === 0) showStatus(`Rendering frame ${k + 1} of ${n}`, (k + 1)/n);
    }
  } finally { exporting = false; setFixed(null); lastT = performance.now(); }
  if (cancelFlag) { prog.hidden = true; return; }
  showStatus('Packing frames…', 1);
  const z = zip(entries);
  const ok = await saveFile(`logo-frames-${arTag()}-${fps}fps-${stamp()}.zip`, z);
  showStatus(ok ? `Saved ${n} PNG frames${cfg.bg === 'transparent' ? ' with a transparent background' : ''} at ${fps} fps (${(z.size/1e6).toFixed(0)} MB).` : 'Not saved.', 1, true);
});

/* the same clip, once per look, in one zip */
const fileSafe = t => t.replace(/[^\p{L}\p{N} _.-]/gu, '').trim() || 'look';
async function batchExport(){
  if (recording || exporting) return;
  const items = cfg.batch === 'mine' ? store.presets.map(p => ({id:'preset:' + p.id, name:p.name})) : PRESETS.map((p, i) => ({id:'look:' + i, name:p.name, cat:p.cat})).filter(x => x.cat === cfg.lookCat);
  if (!items.length) return showStatus(cfg.batch === 'mine' ? 'Save some presets first.' : 'No looks in this tab.', 0, true);
  const plan = recPlan(); if (!plan) return showStatus("This browser can't record MP4 or MKV. Use Chrome, Edge or Safari.", 0, true);
  const useSong = cfg.src === 'song' && song;
  const start = useSong ? (offset >= song.dur - .05 ? 0 : offset) : 0;
  const lenS = Math.min(cfg.len === 'full' ? 60 : +cfg.len, useSong ? song.dur - start : 600);
  const before = JSON.parse(snapLook()), wasAuto = auto.on; if (wasAuto) stopAuto();
  const entries = []; cancelFlag = false;
  for (let i = 0; i < items.length && !cancelFlag; i++) {
    fire(items[i].id); undoStack.pop();
    if (useSong) { pause(); offset = start; } else beatT0 = performance.now()/1000;
    const outs = await capture(plan, lenS, `${items[i].name} (${i + 1} of ${items.length}) `);
    if (outs === false) { Object.assign(cfg, cleanLook(before)); cfg.look = before.look; persist(); ui.fill(); if (wasAuto) startAuto(); return; }
    if (!outs) break;
    for (const o of outs) { const u8 = new Uint8Array(await o.blob.arrayBuffer()); entries.push({name:`${String(i + 1).padStart(2, '0')} ${fileSafe(items[i].name)}.${o.ext}`, blob:o.blob, crc:crc32(u8), size:u8.length}); }
  }
  Object.assign(cfg, cleanLook(before)); cfg.look = before.look; persist(); ui.fill();
  if (useSong) { pause(); offset = start; ui.sync(); }
  if (wasAuto) startAuto();
  if (cancelFlag || !entries.length) { prog.hidden = true; return; }
  showStatus('Packing videos…', 1);
  const z = zip(entries);
  const ok = await saveFile(`logo-batch-${arTag()}-${stamp()}.zip`, z);
  showStatus(ok ? `Saved ${entries.length} videos in one zip (${(z.size/1e6).toFixed(0)} MB).` : 'Not saved.', 1, true);
}
$('#batchBtn').addEventListener('click', batchExport);

/* seamless loop: render one extra moment and blend it into the start, so the end runs straight into the beginning */
/* renders one loop; opts can force a tempo and the beat clock (for the loop library). Resolves {blob, frames, L} or null */
async function makeLoop(opts = {}){
  const fps = +cfg.fps, sz = ASPECT[cfg.ar], bars = +cfg.loopBars, useSong = !opts.bpm && cfg.src === 'song' && song, label = opts.label || '';
  const bpm = opts.bpm || (useSong ? (song.grid ? song.grid.bpm : cfg.bpm) : (clockOn() && mclk.bpm ? mclk.bpm : cfg.bpm));
  const L = bars*240/bpm;
  let start = 0;
  if (useSong) {
    pause(); start = offset >= song.dur - .05 ? 0 : offset;
    if (song.grid) { const g = song.grid; start = Math.max(0, g.t0 + Math.ceil((start - g.t0)/g.barLen - 1e-6)*g.barLen); }
    if (start + L + 1 > song.dur) start = Math.max(0, song.dur - L - 1);
  }
  const n = Math.round(L*fps), xf = Math.min(Math.round(Math.min(1, L*.25)*fps), 30);
  const canVideo = 'VideoEncoder' in window && 'VideoFrame' in window && window.Mp4Muxer;
  const asVideo = (opts.video ?? cfg.loopFmt === 'video') && canVideo;
  exporting = true; setFixed(sz);
  const v = cfg.bg === 'media' && !(media && media.live) ? vid() : null, liveV = cfg.bg === 'media' && media && media.live ? media.el : null; if (v) v.pause();
  const mk = () => { const S = {st:lineState(), an:useSong ? new Analyzer(song.sr) : null, bc:new BeatClock(), rand:seeded(9173)}; if (S.an) for (let t = Math.max(0, start - 1.5); t < start; t += 1/fps) S.an.step(songWin(t), 1/fps, cfg.sens); return S; };
  const step = (S, t) => { if (S.an) S.an.step(songWin(start + t), 1/fps, cfg.sens); else S.bc.step(t, bpm); updateLines(S.st, S.an ? S.an.b : S.bc.b, 1/fps, S.rand, S.an ? null : S.bc); };
  const render = async (S, t) => { if (v) { await seekVideo(v, (start + t) % (v.duration || 1)); uploadBg(v); } else if (liveV) uploadBg(liveV); draw(S.st, start + t); };
  const out = document.createElement('canvas'); out.width = sz[0]; out.height = sz[1];
  const og = out.getContext('2d');
  const A = [], B = [], frames = [];
  let enc = null, muxer = null, encErr = null, blob = null;
  try {
    let S = mk();
    for (let k = 0; k < n + xf && !cancelFlag; k++) {
      const t = k/fps; step(S, t);
      if (k < xf) { await render(S, t); A[k] = await createImageBitmap(cv); }
      else if (k >= n) {
        const j = k - n, w = j/xf;
        await render(S, t);
        og.globalCompositeOperation = 'copy'; og.globalAlpha = 1 - w; og.drawImage(cv, 0, 0);
        og.globalCompositeOperation = 'lighter'; og.globalAlpha = w; og.drawImage(A[j], 0, 0);
        A[j].close(); B[j] = await createImageBitmap(out);
      }
      if (k % 12 === 0) { showStatus(label + 'Blending the loop seam…', .3*k/(n + xf)); await new Promise(r => setTimeout(r, 0)); }
    }
    og.globalCompositeOperation = 'source-over'; og.globalAlpha = 1;
    if (asVideo && !cancelFlag) {
      const br = Math.min(20e6, sz[0]*sz[1]*fps*.2);
      let conf = {codec:fps > 30 ? 'avc1.64002a' : 'avc1.640028', width:sz[0], height:sz[1], bitrate:br, framerate:fps, avc:{format:'avc'}}, mc = 'avc';
      let ok = (await VideoEncoder.isConfigSupported(conf).catch(() => ({}))).supported;
      if (!ok) { conf = {codec:'vp09.00.40.08', width:sz[0], height:sz[1], bitrate:br, framerate:fps}; mc = 'vp9'; ok = (await VideoEncoder.isConfigSupported(conf).catch(() => ({}))).supported; }
      if (!ok) throw new Error('no encoder');
      muxer = new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(), video:{codec:mc, width:sz[0], height:sz[1], frameRate:fps}, fastStart:'in-memory'});
      enc = new VideoEncoder({output:(c, m) => muxer.addVideoChunk(c, m), error:e => { encErr = e; }});
      enc.configure(conf);
    }
    const emit = async (src, i) => {
      if (enc) {
        const vf = new VideoFrame(src, {timestamp:Math.round(i*1e6/fps), duration:Math.round(1e6/fps)});
        enc.encode(vf, {keyFrame:i % (fps*2) === 0}); vf.close();
        while (enc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 2));
        if (encErr) throw encErr;
      } else {
        let b;
        if (src === cv) b = await new Promise(r => cv.toBlob(r, 'image/png'));
        else { og.clearRect(0, 0, out.width, out.height); og.drawImage(src, 0, 0); b = await new Promise(r => out.toBlob(r, 'image/png')); }
        const u8 = new Uint8Array(await b.arrayBuffer());
        frames.push({name:`loop_${String(i + 1).padStart(5, '0')}.png`, blob:b, crc:crc32(u8), size:u8.length});
      }
    };
    for (let j = 0; j < xf && !cancelFlag; j++) { await emit(B[j], j); B[j].close(); }
    S = mk();
    for (let k = 0; k < n && !cancelFlag; k++) {
      const t = k/fps; step(S, t);
      if (k >= xf) { await render(S, t); await emit(cv, k); }
      if (k % 6 === 0) { showStatus(`${label}Rendering loop frame ${k + 1} of ${n}`, .3 + .7*k/n); await new Promise(r => setTimeout(r, 0)); }
    }
    if (enc && !cancelFlag) { await enc.flush(); muxer.finalize(); blob = new Blob([muxer.target.buffer], {type:'video/mp4'}); }
  } catch(e) {
    showStatus(asVideo ? 'Video encoding is not available here. Choose PNG frames for the loop instead.' : 'The loop could not be made: ' + (e && e.message || e), 0, true);
    blob = null; cancelFlag = true;
  } finally {
    A.forEach(b => b && b.close && b.close()); B.forEach(b => b && b.close && b.close());
    if (enc && enc.state !== 'closed') try { enc.close(); } catch(e) {}
    exporting = false; setFixed(null); lastT = performance.now();
  }
  if (cancelFlag) { if (!prog.querySelector('#cancel').hidden) prog.hidden = true; return null; }
  return {blob, frames, L, bars, bpm, canVideo};
}
async function exportLoop(){
  if (recording || exporting) return;
  cancelFlag = false;
  const r = await makeLoop(); if (!r) return;
  const {blob, frames, L, bars, bpm, canVideo} = r;
  const name = `logo-loop-${bars}bar-${Math.round(bpm)}bpm-${arTag()}-${stamp()}`;
  if (blob) {
    const ok = await saveFile(name + '.mp4', blob);
    showStatus(ok ? `Saved a ${L.toFixed(1)} second loop (${(blob.size/1e6).toFixed(1)} MB). Set it to repeat when you post it.` : 'Not saved.', 1, true);
  } else {
    showStatus('Packing frames…', 1);
    const z = zip(frames);
    const ok = await saveFile(name + '.zip', z);
    showStatus(ok ? `Saved ${frames.length} loop frames${cfg.loopFmt === 'video' && !canVideo ? ' (this browser cannot encode video, so you got frames)' : ''}.` : 'Not saved.', 1, true);
  }
}
$('#loopBtn').addEventListener('click', exportLoop);

/* loop library: one seamless loop per look at each tempo, in one zip */
async function loopLibrary(){
  if (recording || exporting) return;
  if (!('VideoEncoder' in window && window.Mp4Muxer)) return showStatus('This browser cannot encode video. Use Chrome, Edge or Safari for the loop library.', 0, true);
  const tempos = [...new Set(String(cfg.libTempos).split(/[^0-9.]+/).map(Number).filter(b => b >= 40 && b <= 220).map(b => Math.round(b*10)/10))].slice(0, 8);
  if (!tempos.length) return showStatus('Type one or more tempos, like 120, 124, 128.', 0, true);
  const items = cfg.batch === 'mine' ? store.presets.map(p => ({id:'preset:' + p.id, name:p.name})) : PRESETS.map((p, i) => ({id:'look:' + i, name:p.name, cat:p.cat})).filter(x => x.cat === cfg.lookCat);
  if (!items.length) return showStatus(cfg.batch === 'mine' ? 'Save some presets first.' : 'No looks in this tab.', 0, true);
  const before = JSON.parse(snapLook()), wasAuto = auto.on; if (wasAuto) stopAuto();
  const entries = [], total = items.length*tempos.length; let n = 0;
  cancelFlag = false;
  outer: for (const it of items) for (const bpm of tempos) {
    if (cancelFlag) break outer;
    fire(it.id); undoStack.pop();
    const r = await makeLoop({bpm, video:true, label:`${++n} of ${total}: ${it.name} at ${bpm} BPM. `});
    if (!r || !r.blob) break outer;
    const u8 = new Uint8Array(await r.blob.arrayBuffer());
    entries.push({name:`${fileSafe(it.name)} ${bpm}bpm ${cfg.loopBars}bar.mp4`, blob:r.blob, crc:crc32(u8), size:u8.length});
  }
  Object.assign(cfg, cleanLook(before)); cfg.look = before.look; persist(); ui.fill();
  if (wasAuto) startAuto();
  if (!entries.length) { prog.hidden = true; return; }
  showStatus('Packing loops…', 1);
  const z = zip(entries);
  const ok = await saveFile(`logo-loop-library-${arTag()}-${stamp()}.zip`, z);
  showStatus(ok ? `Saved ${entries.length} loops in one zip (${(z.size/1e6).toFixed(0)} MB).` : 'Not saved.', 1, true);
}
$('#libBtn').addEventListener('click', loopLibrary);
