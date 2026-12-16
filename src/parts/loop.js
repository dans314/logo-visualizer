/* ---------- main loop ---------- */
const live_st = lineState();
let exporting = false, lastT = performance.now(), lastStatus = 0;
function syncStatus(){
  if (cfg.src !== 'beat') return;
  const el = $('#syncMsg');
  if (!cfg.sync) el.textContent = 'A steady kick, snare and hat pattern. Tap along, or follow Bitwig\'s MIDI clock. Each line can pulse at its own rate.';
  else if (!midi) el.textContent = window.claude ? 'MIDI is blocked on this hosted page. Use the offline copy in Chrome to follow Bitwig.' : 'Connecting to MIDI…';
  else if (!mclk.seen) el.textContent = 'Waiting for MIDI clock. In Bitwig: Settings, Synchronization, turn on Clock (and SPP) for your virtual MIDI port.';
  else el.textContent = mclk.running ? `Following the DAW at ${mclk.bpm.toFixed(1)} BPM, bar ${Math.floor(clockBeat(performance.now())/4) + 1}.` : 'DAW is stopped. Press play in Bitwig.';
  if (mclk.running && mclk.bpm) { const b = Math.round(mclk.bpm); if ($('#bpm').value != b) $('#bpm').value = b; }
}
const meters = [0,1,2,3].map(i => $('#m' + i)), sws = [0,1,2,3].map(i => $('#sw' + i)), dots = [...$('#beats').children];
let frameTap = null; // set while a WebCodecs recording takes frames
function tick(now){
  requestAnimationFrame(tick);
  if (exporting) return;
  const dt = Math.min(.1, (now - lastT)/1000); lastT = now;
  dawTick(dt); fade.val += (fade.target - fade.val)*(1 - Math.exp(-dt/.25));
  let bands, bc = null;
  if (cfg.src === 'beat') {
    let r = null;
    if (clockOn()) { if (mclk.running) r = clock.stepB(clockBeat(now), mclk.bpm || cfg.bpm); else clock.idle(); }
    else r = clock.step(now/1000 - beatT0, cfg.bpm);
    bands = clock.b; if (r) bc = clock;
    dots.forEach((d, i) => d.classList.toggle('on', !!r && ((r.beat % 4) + 4) % 4 === i && r.f < .5));
  } else if (cfg.src === 'song') {
    if (!analyzer) analyzer = new Analyzer(48000);
    if (song && playing) analyzer.step(songWin(pos() - (ctx.outputLatency || ctx.baseLatency || 0)), dt, cfg.sens); else analyzer.idle(dt);
    bands = analyzer.b;
    if (song && !scrubbing) { const p = pos(); seekEl.value = Math.round(p/song.dur*1000); $('#time').textContent = fmt(p) + ' / ' + fmt(song.dur); }
  } else {
    if (!live) { if (!analyzer) analyzer = new Analyzer(48000); analyzer.idle(dt); bands = analyzer.b; }
    else { live.an.getFloatTimeDomainData(live.buf); live.az.step(live.buf, dt, cfg.sens); bands = live.az.b; }
  }
  if (live && live.pairs) for (const pr of live.pairs) { pr.an.getFloatTimeDomainData(pr.buf); pr.az.step(pr.buf, dt, cfg.sens); }
  syncVideo(now);
  const v = vid();
  if (v && cfg.bg === 'media' && v.readyState >= 2 && (v.currentTime !== media.lastT || !v.paused)) { uploadBg(v); media.lastT = v.currentTime; }
  updateLines(live_st, bands, dt, Math.random, bc);
  auto.time = now/1000; autoEnergy(dt, bands); autoStep(musicPos(now));
  if (now - lastStatus > 300) { lastStatus = now; autoStatus(now); syncStatus(); }
  live_st.focus = recording || perf ? -1 : focus;
  draw(live_st, now/1000);
  if (frameTap) frameTap();
  for (let i = 0; i < 4; i++) { meters[i].style.transform = `scaleX(${live_st.E[i].toFixed(3)})`; sws[i].style.boxShadow = `0 0 0 1px #0006, 0 0 ${(live_st.H[i]*14).toFixed(1)}px ${(live_st.H[i]*3).toFixed(1)}px ${cfg.lines[i].col}`; }
}
requestAnimationFrame(tick);

