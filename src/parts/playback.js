/* ---------- audio playback ---------- */
let ctx = null, gainNode, recDest, song = null, srcNode = null, playing = false, startAt = 0, offset = 0;
let analyzer = null, clock = new BeatClock(), beatT0 = performance.now()/1000;
let live = null; // {stream, an, buf, node, az}
let media = null; // {kind:'image'|'video', el, w, h, name, url, lastT, lastFix}
const win = new Float32Array(N);
function ensureCtx(){
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    gainNode = ctx.createGain(); gainNode.connect(ctx.destination);
    recDest = ctx.createMediaStreamDestination(); gainNode.connect(recDest);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(()=>{});
  return ctx;
}
function songWin(t){
  const end = Math.floor(t*song.sr), start = end - N, m = song.mono;
  if (start >= 0 && end <= m.length) return m.subarray(start, end);
  win.fill(0);
  for (let i = Math.max(0, start); i < Math.min(end, m.length); i++) win[i - start] = m[i];
  return win;
}
const pos = () => playing ? ctx.currentTime - startAt : offset;
function play(){
  if (!song) return; ensureCtx();
  if (offset >= song.dur - .05) offset = 0;
  srcNode = ctx.createBufferSource(); srcNode.buffer = song.buf; srcNode.connect(gainNode);
  const me = srcNode;
  srcNode.onended = () => { if (srcNode === me && playing) { playing = false; offset = 0; ui.sync(); onSongEnd(); } };
  srcNode.start(0, offset); startAt = ctx.currentTime - offset; playing = true; ui.sync();
}
function pause(){ if (!playing) return; offset = pos(); playing = false; const s = srcNode; srcNode = null; try { s.stop(); } catch(e) {} ui.sync(); }
function seek(t){ const was = playing; if (was) pause(); offset = Math.max(0, Math.min(song ? song.dur : 0, t)); if (was) play(); else ui.sync(); }
let onSongEnd = () => {};

function setSong(buf, name, videoEl){
  pause();
  const mono = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) mono[i] += d[i]/buf.numberOfChannels; }
  song = {buf, mono, sr:buf.sampleRate, dur:buf.duration, name, video:videoEl || null, grid:null};
  analyzer = new Analyzer(song.sr); offset = 0;
  $('#songName').textContent = name + ' · finding the tempo…';
  setSrc('song'); ui.sync();
  analyzeSong(song).catch(() => { if (song) $('#songName').textContent = song.name; });
}

/* tempo, bar grid, section energy and drops, so autopilot can change on the music */
async function analyzeSong(sg){
  const hop = 512, m = sg.mono, sr = sg.sr, nF = Math.floor((m.length - N)/hop);
  if (nF < 200) { $('#songName').textContent = sg.name; return; }
  const re = new Float32Array(N), im = new Float32Array(N), prev = new Float32Array(HALF);
  const kLo = Math.max(2, Math.round(150*N/sr)), kHi = Math.min(HALF - 1, Math.round(8000*N/sr));
  const on = new Float32Array(nF), low = new Float32Array(nF), en = new Float32Array(nF);
  for (let f = 0; f < nF; f++) {
    const o = f*hop;
    for (let i = 0; i < N; i++) { const j = REV[i]; re[i] = m[o + j]*HANN[j]; im[i] = 0; }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N/size;
      for (let i = 0; i < N; i += size) for (let j = 0, k = 0; j < half; j++, k += step) {
        const l = i + j + half, tr = re[l]*COS[k] + im[l]*SIN[k], ti = im[l]*COS[k] - re[l]*SIN[k];
        re[l] = re[i + j] - tr; im[l] = im[i + j] - ti; re[i + j] += tr; im[i + j] += ti;
      }
    }
    let fl = 0, lo = 0, e = 0;
    for (let k = 1; k <= kHi; k++) {
      const mg = Math.hypot(re[k], im[k]), lm = Math.log1p(mg*50), d = lm - prev[k];
      if (d > 0) fl += d; prev[k] = lm; e += mg*mg; if (k <= kLo) lo += mg*mg;
    }
    on[f] = fl; low[f] = lo; en[f] = e;
    if (f % 1200 === 1199) { await new Promise(r => setTimeout(r, 0)); if (song !== sg) return; }
  }
  const fr = sr/hop, win = Math.round(fr*.4), nov = new Float32Array(nF);
  let run = 0;
  for (let f = 0; f < nF; f++) { run += on[f] - (f >= win ? on[f - win] : 0); nov[f] = Math.max(0, on[f] - run/Math.min(f + 1, win)); }
  const lagMin = Math.floor(60*fr/180), lagMax = Math.ceil(60*fr/70), ac = new Float32Array(lagMax + 2);
  let bestLag = lagMin, best = -1;
  for (let L = lagMin; L <= lagMax + 1; L++) {
    let s2 = 0; for (let f = 0; f + L < nF; f++) s2 += nov[f]*nov[f + L];
    ac[L] = s2/(nF - L);
  }
  for (let L = lagMin; L <= lagMax; L++) {
    const bpm = 60*fr/L, w = Math.exp(-.5*Math.pow(Math.log2(bpm/120)/.85, 2)), sc = ac[L]*w;
    if (sc > best) { best = sc; bestLag = L; }
  }
  const y0 = ac[bestLag - 1] || 0, y1 = ac[bestLag], y2 = ac[bestLag + 1] || 0, den = y0 - 2*y1 + y2;
  const lagF = bestLag + (den !== 0 ? Math.max(-.5, Math.min(.5, .5*(y0 - y2)/den)) : 0);
  const bpm = 60*fr/lagF, spb = 60/bpm;
  let bestP = 0, bestS = -1;
  for (let ph = 0; ph < lagF; ph++) { let s2 = 0; for (let t = ph; t < nF; t += lagF) s2 += nov[Math.round(t)] || 0; if (s2 > bestS) { bestS = s2; bestP = ph; } }
  const kickAt = [0, 0, 0, 0]; let bi = 0;
  for (let t = bestP; t < nF; t += lagF, bi++) kickAt[bi % 4] += low[Math.round(t)] || 0;
  const down = kickAt.indexOf(Math.max(...kickAt));
  let t0 = (bestP + down*lagF)/fr + N/(2*sr); const barLen = 4*spb;
  while (t0 - barLen > 0) t0 -= barLen;
  const nBars = Math.max(1, Math.ceil((sg.dur - t0)/barLen));
  const be = new Float32Array(nBars);
  for (let b = 0; b < nBars; b++) {
    const a0 = Math.floor((t0 + b*barLen)*fr), a1 = Math.min(nF, Math.floor((t0 + (b + 1)*barLen)*fr));
    let s2 = 0; for (let f = a0; f < a1; f++) s2 += en[f];
    be[b] = 10*Math.log10(s2/Math.max(1, a1 - a0) + 1e-12);
  }
  const sorted = [...be].sort((x, y) => x - y), lo10 = sorted[Math.floor(nBars*.1)], hi90 = sorted[Math.floor(nBars*.9)] || lo10 + 1;
  for (let b = 0; b < nBars; b++) be[b] = Math.max(0, Math.min(1, (be[b] - lo10)/Math.max(1, hi90 - lo10)));
  const drops = [];
  for (let b = 4; b < nBars; b++) {
    const before = (be[b - 1] + be[b - 2] + be[b - 3] + be[b - 4])/4;
    if (be[b] - before > .22 && be[b] > .6 && (!drops.length || b - drops[drops.length - 1] >= 8)) drops.push(b);
  }
  sg.grid = {bpm, spb, t0, barLen, be, drops:new Set(drops)};
  if (song === sg) { $('#songName').textContent = `${sg.name} · about ${Math.round(bpm)} BPM${drops.length ? ` · ${drops.length} drop${drops.length > 1 ? 's' : ''} found` : ''}`; ui.sync(); }
}
const songBar = t => { const g = song && song.grid; if (!g) return null; const bar = Math.floor((t - g.t0)/g.barLen); return {bar, energy:g.be[Math.max(0, Math.min(g.be.length - 1, bar))], drop:g.drops.has(bar)}; };
async function loadSong(file){
  ensureCtx();
  $('#songName').textContent = 'Decoding ' + file.name + '…';
  try { setSong(await ctx.decodeAudioData(await file.arrayBuffer()), file.name, null); }
  catch(e) { $('#songName').textContent = 'Could not read that file. Try an MP3, WAV or M4A.'; }
}

/* background image or video; a video's own sound becomes the song */
const vid = () => media && media.kind === 'video' ? media.el : null;
const vidSynced = () => !!(song && song.video && song.video === vid());
const peakOf = buf => { const d = buf.getChannelData(0); let m = 0; for (let i = 0; i < d.length; i += 61) m = Math.max(m, Math.abs(d[i])); return m; };
async function loadMedia(file){
  const note = $('#mediaNote');
  const isImg = /^image\//.test(file.type) || /\.(png|jpe?g|webp|gif|avif)$/i.test(file.name);
  const isVid = /^video\//.test(file.type) || /\.(mp4|m4v|mov|webm|mkv)$/i.test(file.name);
  if (!isImg && !isVid) { note.textContent = 'That file is not an image or a video.'; return; }
  clearMedia(true);
  const url = URL.createObjectURL(file);
  try {
    if (isImg) {
      const im = new Image(); im.src = url; await im.decode();
      media = {kind:'image', el:im, w:im.naturalWidth, h:im.naturalHeight, name:file.name, url};
      uploadBg(im);
      note.textContent = file.name + ' is behind the logo.';
    } else {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.loop = true; v.preload = 'auto'; v.src = url;
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('video')); setTimeout(() => rej(new Error('timeout')), 20000); });
      media = {kind:'video', el:v, w:v.videoWidth, h:v.videoHeight, name:file.name, url, lastT:-1, lastFix:0};
      uploadBg(v); v.play().catch(()=>{});
      note.textContent = file.name + ': checking for sound…';
      let withSound = false;
      if (file.size < 400e6) {
        try { ensureCtx(); const buf = await ctx.decodeAudioData(await file.arrayBuffer()); if (buf.duration > .3 && peakOf(buf) > .003 && media && media.el === v) { setSong(buf, file.name + ' (video sound)', v); withSound = true; } } catch(e) {}
      }
      note.textContent = withSound ? file.name + ': the lines react to its sound. Press Play.' : file.name + ': no sound found, so the lines follow your current source.';
    }
    cfg.bg = 'media'; persist(); paintBg(); $('#mediaClear').hidden = false; ui.sync();
  } catch(e) {
    URL.revokeObjectURL(url); media = null;
    note.textContent = isVid ? 'This browser cannot play that video. Try MP4 (H.264) or WebM.' : 'Could not open that image.';
  }
}
function clearMedia(keepBg){
  if (!media) return;
  if (media.close) { const c = media.close; media.close = null; try { c(); } catch(e) {} }
  if (media.live) { media.stream.getVideoTracks().forEach(t => t.stop()); media.el.srcObject = null; }
  else if (media.kind === 'video') { const v = media.el; v.pause(); v.removeAttribute('src'); v.load(); if (song && song.video === v) song.video = null; }
  if (media.url) URL.revokeObjectURL(media.url);
  media = null; $('#camSel').hidden = true;
  $('#mediaClear').hidden = true; $('#mediaNote').textContent = 'Background removed.';
  if (!keepBg && cfg.bg === 'media') { cfg.bg = 'transparent'; paintBg(); persist(); }
}
function syncVideo(now){
  const v = vid(); if (!v || exporting || media.live) return;
  if (vidSynced() && cfg.src === 'song') {
    v.loop = false;
    if (playing) {
      if (v.paused) v.play().catch(()=>{});
      if (Math.abs(v.currentTime - pos()) > .15 && now - media.lastFix > 600) { v.currentTime = Math.min(pos(), v.duration || 0); media.lastFix = now; }
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - offset) > .05 && !v.seeking) v.currentTime = Math.min(offset, v.duration || 0);
    }
  } else { v.loop = true; if (v.paused) v.play().catch(()=>{}); }
}
function seekVideo(v, t){
  return new Promise(res => {
    if (Math.abs(v.currentTime - t) < .001 && v.readyState >= 2) return res();
    let done = false; const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); res(); };
    v.addEventListener('seeked', fin); v.currentTime = t; setTimeout(fin, 2000);
  });
}

async function startLive(deviceId){
  ensureCtx();
  const msg = $('#liveMsg');
  try {
    if (live) stopLive();
    const c = {echoCancellation:false, noiseSuppression:false, autoGainControl:false, channelCount:{ideal:16}};
    if (deviceId) c.deviceId = {exact:deviceId};
    const stream = await navigator.mediaDevices.getUserMedia({audio:c});
    const node = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(); an.fftSize = N; node.connect(an);
    const tr = stream.getAudioTracks()[0], chs = Math.max(1, (tr && tr.getSettings && tr.getSettings().channelCount) || 2);
    /* one analyser per channel pair, so each Bitwig bus can drive its own part */
    const pairs = [];
    if (chs >= 2) {
      node.channelCountMode = 'explicit'; node.channelInterpretation = 'discrete';
      const split = ctx.createChannelSplitter(chs); node.connect(split);
      for (let k = 0; k + 1 < chs && pairs.length < 8; k += 2) {
        const mg = ctx.createChannelMerger(2), pa = ctx.createAnalyser(); pa.fftSize = N;
        split.connect(mg, k, 0); split.connect(mg, k + 1, 1); mg.connect(pa);
        pairs.push({an:pa, buf:new Float32Array(N), az:new Analyzer(ctx.sampleRate)});
      }
    }
    live = {stream, node, an, buf:new Float32Array(N), az:new Analyzer(ctx.sampleRate), pairs, chs};
    $('#liveBtn').textContent = 'Stop live input';
    msg.textContent = `Listening to ${tr && tr.label || 'your input'} (${chs} channel${chs > 1 ? 's' : ''}${pairs.length > 1 ? `, ${pairs.length} buses: pick "Live input ch 1–2", "ch 3–4"… under Reacts to` : ''}).`;
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId !== 'communications');
    const sel = $('#micSel');
    sel.innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Input ' + (i + 1))}</option>`).join('');
    const cur = tr && tr.getSettings ? tr.getSettings().deviceId : '';
    if (cur) sel.value = cur;
    sel.hidden = !devs.length;
    ui.sync();
  } catch(e) {
    msg.textContent = window.claude ? 'Live input is blocked on this hosted page. Open your GitHub link or the offline copy in Chrome to react to live audio, or use the beat clock.' : 'No access to an audio input. Allow the microphone for this page and try again.';
  }
}
function stopLive(){ if (!live) return; live.stream.getTracks().forEach(t => t.stop()); live = null; $('#liveBtn').textContent = 'Start live input'; $('#liveMsg').textContent = 'Live input stopped.'; }

/* live feeds: a camera (capture cards and virtual cameras show up as cameras too) or a captured screen, window or tab */
async function useLiveStream(stream, label, opts){
  clearMedia(true);
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.srcObject = stream;
  await v.play().catch(() => {});
  await new Promise(res => { if (v.readyState >= 2) res(); else { v.onloadeddata = res; setTimeout(res, 4000); } });
  media = {kind:'video', el:v, w:v.videoWidth || 1280, h:v.videoHeight || 720, name:label, url:null, live:true, stream, lastT:-1, lastFix:0};
  v.addEventListener('resize', () => { if (media && media.el === v) { media.w = v.videoWidth || media.w; media.h = v.videoHeight || media.h; } });
  const vt = stream.getVideoTracks()[0];
  if (vt) vt.addEventListener('ended', () => { if (media && media.stream === stream) { if (opts && opts.keep) { $('#mediaNote').textContent = label + ' disconnected.'; return; } clearMedia(false); $('#mediaNote').textContent = label + ' ended.'; } });
  cfg.bg = 'media'; persist(); paintBg(); $('#mediaClear').hidden = false; ui.sync();
  $('#mediaNote').textContent = label + ' is live behind the logo.';
}
const blockedMsg = what => window.claude ? `The ${what} is blocked on this hosted page. Open your GitHub link or the offline copy in Chrome to use it.` : `No access to the ${what}. Allow it for this page and try again.`;
async function startCamera(deviceId){
  const note = $('#mediaNote');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { note.textContent = 'This browser cannot use a camera.'; return; }
  try {
    const want = {width:{ideal:1920}, height:{ideal:1080}, frameRate:{ideal:60}};
    const stream = await navigator.mediaDevices.getUserMedia({video:deviceId ? {...want, deviceId:{exact:deviceId}} : want, audio:false});
    const vt = stream.getVideoTracks()[0];
    await useLiveStream(stream, vt && vt.label ? vt.label : 'Camera');
    const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    const sel = $('#camSel');
    sel.innerHTML = devs.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Camera ' + (i + 1))}</option>`).join('');
    const cur = vt && vt.getSettings ? vt.getSettings().deviceId : '';
    if (cur) sel.value = cur;
    sel.hidden = devs.length < 2;
  } catch(e) { note.textContent = blockedMsg('camera'); }
}
async function startScreen(){
  const note = $('#mediaNote');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) { note.textContent = 'This browser cannot capture the screen.'; return; }
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({video:{frameRate:{ideal:60}}, audio:true});
    await useLiveStream(stream, 'Screen capture');
    if (stream.getAudioTracks().length) useStreamAudio(stream, 'the shared tab or screen');
  } catch(e) { if (e && e.name !== 'AbortError' && e.name !== 'NotAllowedError') note.textContent = blockedMsg('screen capture'); else if (window.claude) note.textContent = blockedMsg('screen capture'); }
}
/* the sound of a captured tab drives the lines, through the live input path */
function useStreamAudio(stream, label){
  ensureCtx(); stopLive();
  const as = new MediaStream(stream.getAudioTracks());
  const node = ctx.createMediaStreamSource(as), an = ctx.createAnalyser(); an.fftSize = N; node.connect(an);
  live = {stream:as, node, an, buf:new Float32Array(N), az:new Analyzer(ctx.sampleRate)};
  setSrc('live');
  $('#liveBtn').textContent = 'Stop live input'; $('#liveMsg').textContent = 'Reacting to the sound of ' + label + '.';
}
