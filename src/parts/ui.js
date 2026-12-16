/* ---------- UI ---------- */
const fmt = t => { t = Math.max(0, t || 0); return Math.floor(t/60) + ':' + String(Math.floor(t%60)).padStart(2, '0'); };
const rnd = (a, b) => a + Math.random()*(b - a);
const pickR = a => a[Math.floor(Math.random()*a.length)];
function hsl(h, s, l){
  const k = n => (n + h/30) % 12, a = s*Math.min(l, 1 - l);
  const f = n => l - a*Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return '#' + [f(0), f(8), f(4)].map(x => Math.round(x*255).toString(16).padStart(2, '0')).join('');
}
function seg(el, attr, get, set){
  el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; set(b.dataset[attr]); paint(); });
  const paint = () => el.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset[attr] === get())));
  paint(); return paint;
}
const toastEl = $('#toast'); let toastT = 0;
function toast(t){ toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => toastEl.hidden = true, 1300); }
document.querySelectorAll('.dice, .dice-i').forEach(b => b.innerHTML = DICE);

function setSrc(s){
  cfg.src = s; persist();
  if (s !== 'song') pause();
  if (s !== 'live') stopLive();
  $('#tpSong').hidden = s !== 'song'; $('#tpBeat').hidden = s !== 'beat'; $('#tpLive').hidden = s !== 'live';
  document.body.classList.toggle('src-beat', s === 'beat');
  if (auto.on) auto.lastBar = null;
  paintSrc(); ui.sync();
}
const paintSrc = seg($('#srcSeg'), 'src', () => cfg.src, setSrc);

/* undo */
const undoStack = [];
const snapLook = () => JSON.stringify({...Object.fromEntries(LOOK_KEYS.map(k => [k, cfg[k]])), look:cfg.look});
function pushUndo(){ undoStack.push(snapLook()); if (undoStack.length > 50) undoStack.shift(); $('#undoBtn').disabled = false; }
function undo(){
  const s = undoStack.pop(); if (!s) return;
  const o = JSON.parse(s); Object.assign(cfg, cleanLook(o)); cfg.look = o.look;
  if (cfg.bg === 'media' && !media) cfg.bg = 'transparent';
  persist(); ui.fill(); $('#undoBtn').disabled = !undoStack.length; toast('Undo');
}
$('#undoBtn').addEventListener('click', undo);

/* built-in looks */
const presetsEl = $('#presets'), catSeg = $('#catSeg');
catSeg.innerHTML = CATS.map(c => `<button data-cat="${c}">${c}</button>`).join('');
const paintCat = seg(catSeg, 'cat', () => cfg.lookCat, v => { cfg.lookCat = v; persist(); renderLooks(); });
function renderLooks(){
  presetsEl.innerHTML = PRESETS.map((p, i) => p.cat !== cfg.lookCat ? '' : `<button data-p="${i}" title="${esc(p.tip)}"><span>${esc(p.name)}</span>${p.pal ? `<span class="pal">${PALETTES[p.pal].c.map(c => `<i style="background:${c}"></i>`).join('')}</span>` : ''}</button>`).join('');
  paintLooks();
}
function applyPalette(P, rand){
  const c = P.c.slice();
  if (rand) for (let k = c.length - 1; k > 0; k--) { const j = Math.floor(rand()*(k + 1)); [c[k], c[j]] = [c[j], c[k]]; }
  cfg.lines.forEach((l, k) => l.col = c[k]); cfg.ink = P.ink; cfg.bgCol = P.bg;
}
function applyLook(i){
  const p = PRESETS[i]; if (!p) return;
  pushUndo();
  p.l.forEach(([band, fx, amt], k) => Object.assign(cfg.lines[k], {band, fx, amt}));
  cfg.glow = p.glow ?? .35; if (p.grain != null) cfg.grain = p.grain;
  if (p.pal && !cfg.keepCol) applyPalette(PALETTES[p.pal]);
  if (p.cat !== cfg.lookCat) { cfg.lookCat = p.cat; paintCat(); renderLooks(); }
  cfg.look = 'look:' + i; persist(); ui.fill(); toast(p.name);
}
presetsEl.addEventListener('click', e => { const b = e.target.closest('button'); if (b) applyLook(+b.dataset.p); });

/* look maker: one colour and a vibe become a palette and effect mixes */
const VIBES = {
  Chill:{h:[0, -20, 20, 8], s:[.45, .65], l:[.66, .8], fx:['Liquid','Wave','Shimmer','Echo','Ripple'], amt:[.5, .9], glow:[.3, .5], grain:.06, warp:.2, warps:['Liquify','Flag wave'], wamt:[.2, .5]},
  Dreamy:{h:[0, -25, 30, 15], s:[.45, .6], l:[.78, .88], white:1, fx:['Liquid','Shimmer','Echo','Neon','Dissolve'], amt:[.6, 1], glow:[.55, .85], grain:.04, warp:.35, warps:['Liquify','Twist','Melt'], wamt:[.25, .6]},
  Hype:{h:[0, 180, 120, 240], s:[.9, 1], l:[.56, .64], white:1, fx:['Pulse','Strobe','Glitch','Shatter','Ripple','Pixel'], amt:[1, 1.5], glow:[.4, .7], grain:.05, warp:.45, warps:['Squash','Explode','Kaleidoscope'], wamt:[.6, 1]},
  Dark:{h:[0, -10, 10, 0], s:[.5, .75], l:[.42, .6], ink:.05, fx:['Dissolve','Echo','Glitch','Hologram','Pulse'], amt:[.8, 1.2], glow:[.2, .35], grain:.12, warp:.35, warps:['Melt','Mirror','Displace'], wamt:[.4, .8]},
  Retro:{h:[0, 150, 210, 30], s:[.55, .72], l:[.6, .7], fx:['Halftone','Pixel','Hologram','Wave'], amt:[.8, 1.2], glow:[.2, .35], grain:.2, warp:.3, warps:['Flag wave','Tile','Mirror'], wamt:[.4, .8]},
  Glitchy:{h:[0, 180, 300, 60], s:[.85, 1], l:[.55, .65], white:1, fx:['Glitch','Pixel','Hologram','Shatter'], amt:[1, 1.4], glow:[.25, .45], grain:.06, warp:.45, warps:['Tile','Mirror','Displace','Squash'], wamt:[.5, 1]},
  Organic:{h:[0, -30, 12, 30], s:[.32, .52], l:[.6, .74], fx:['Liquid','Wave','Dissolve','Halftone'], amt:[.6, 1], glow:[.2, .35], grain:.15, warp:.35, warps:['Melt','Liquify'], wamt:[.3, .7]},
  Minimal:{h:[0, 0, 0, 0], s:[.1, .3], l:[.85, .95], white:2, fx:['Pulse','Echo','Wave','Shimmer'], amt:[.35, .7], glow:[.15, .3], grain:.05, warp:0, warps:[], wamt:[0, 0]},
  Psychedelic:{h:[0, 90, 180, 270], s:[.95, 1], l:[.58, .66], fx:['Liquid','Neon','Ripple','Echo','Wave'], amt:[1.1, 1.6], glow:[.6, .9], grain:.04, warp:.65, warps:['Kaleidoscope','Twist','Fuse','Liquify'], wamt:[.6, 1.1]},
  Club:{h:[0, 180, 0, 180], s:[.95, 1], l:[.56, .62], white:1, fx:['Neon','Pulse','Strobe','Ripple','Glitch'], amt:[1, 1.3], glow:[.6, .9], grain:.04, warp:.35, warps:['Squash','Explode','Kaleidoscope'], wamt:[.6, 1]}
};
function hexHsl(hx){
  const [r, g, b] = hex(hx), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn)/2;
  let h = 0, s2 = 0;
  if (mx !== mn) { const d = mx - mn; s2 = l > .5 ? d/(2 - mx - mn) : d/(mx + mn); h = (mx === r ? (g - b)/d + (g < b ? 6 : 0) : mx === g ? (b - r)/d + 2 : (r - g)/d + 4)*60; }
  return [h, s2, l];
}
let made = [];
function makeLooks(){
  const V = VIBES[cfg.mk.vibe] || VIBES.Chill, [h0, s0] = hexHsl(cfg.mk.col), grey = s0 < .08;
  made = [];
  for (let n = 0; n < 6; n++) {
    let cols = V.h.map(o => hsl((((h0 + o + rnd(-9, 9)) % 360) + 360) % 360, rnd(...V.s)*(grey ? .12 : 1), rnd(...V.l)));
    const rot = n % 4; cols = cols.slice(rot).concat(cols.slice(0, rot));
    for (let w = 0; w < (V.white || 0); w++) cols[(n + w*2 + 1) % 4] = hsl(h0, grey ? 0 : .28, .94);
    if (n < 3) cols[n % 4] = cfg.mk.col;
    const fxs = V.fx.slice().sort(() => Math.random() - .5);
    const lines = [0,1,2,3].map(k => ({band:k === 0 ? (Math.random() < .6 ? 'kick' : pickR(['bass','mix'])) : pickR(['bass','snare','hats','mids','kick']), fx:k < fxs.length && Math.random() < .7 ? fxs[k] : pickR(V.fx), amt:+rnd(...V.amt).toFixed(2), col:cols[k]}));
    made.push({name:`${cfg.mk.vibe} ${n + 1}`, lines, ink:hsl(h0, grey ? 0 : Math.min(.6, s0 + .1), V.ink ?? .14), bg:hsl(h0, grey ? 0 : Math.min(.5, s0), .07),
      glow:+rnd(...V.glow).toFixed(2), grain:V.grain, warp:Math.random() < V.warp ? {...MG_DEFAULT, mode:pickR(V.warps), amt:+rnd(...V.wamt).toFixed(2), band:pickR(['kick','bass','mix'])} : null});
  }
  $('#mkGrid').innerHTML = made.map((m, i) => `<button data-m="${i}" title="${esc(m.lines.map(l => l.fx).join(', ') + (m.warp ? ' + ' + m.warp.mode + ' warp' : ''))}"><span>${esc(m.name)}</span><span class="pal">${m.lines.map(l => `<i style="background:${l.col}"></i>`).join('')}</span></button>`).join('');
}
$('#mkVibe').innerHTML = Object.keys(VIBES).map(v => `<option>${v}</option>`).join('');
$('#mkBtn').addEventListener('click', makeLooks);
$('#mkVibe').addEventListener('change', e => { cfg.mk.vibe = e.target.value; persist(); makeLooks(); });
let mkT = 0;
$('#mkCol').addEventListener('input', e => { cfg.mk.col = e.target.value; persist(); clearTimeout(mkT); mkT = setTimeout(makeLooks, 150); });
$('#mkGrid').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const m = made[+b.dataset.m]; if (!m) return;
  pushUndo();
  m.lines.forEach((x, k) => Object.assign(cfg.lines[k], {band:x.band, fx:x.fx, amt:x.amt, col:x.col}));
  cfg.ink = m.ink; cfg.bgCol = m.bg; cfg.glow = m.glow; cfg.grain = m.grain;
  cfg.mangle = m.warp ? {...m.warp} : {...cfg.mangle, mode:'Off'};
  cfg.look = null; persist(); ui.fill();
  $('#mkGrid').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  toast(m.name + ': save it under My presets to keep it');
});
function paintLooks(){
  presetsEl.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(cfg.look === 'look:' + b.dataset.p)));
  document.querySelectorAll('#plist .pname').forEach(b => b.setAttribute('aria-pressed', String(cfg.look === 'preset:' + b.closest('.pi').dataset.id)));
}

/* lines */
const diceBtn = (r, i, label) => `<button type="button" class="dice" data-r="${r}" data-i="${i}" title="Random ${label}" aria-label="Random ${label}">${DICE}</button>`;
const linesEl = $('#lines');
linesEl.innerHTML = LINE_NAMES.map((n, i) => `
  <div class="ln" data-i="${i}">
    <div class="lh"><span class="sw" id="sw${i}"></span><b>${n}</b><small>Line ${i + 1}</small><span class="meter"><i id="m${i}"></i></span>${diceBtn('line', i, 'settings for this line')}</div>
    <div class="lc">
      <label><span class="lt">Reacts to${diceBtn('band', i, 'sound')}</span><select id="band${i}">${bandOptions()}</select></label>
      <label><span class="lt">Effect${diceBtn('fx', i, 'effect')}</span><select id="fx${i}">${FX.map(f => `<option>${f}</option>`).join('')}</select></label>
      <label><span class="lt">Amount${diceBtn('amt', i, 'amount')}</span><input type="range" id="amt${i}" min="0" max="2" step="0.05"></label>
      <label><span class="lt">Color${diceBtn('col', i, 'color')}</span><input type="color" id="col${i}"></label>
      <label class="rate"><span class="lt">Beat clock rate${diceBtn('rate', i, 'beat rate')}</span><select id="rate${i}">${RATES.map(r => `<option value="${r.id}">${r.name}</option>`).join('')}</select></label>
    </div>
  </div>`).join('');
let focus = -1, perf = false;
const custom = () => { cfg.look = null; paintLooks(); persist(); };
linesEl.querySelectorAll('.ln').forEach(el => {
  const i = +el.dataset.i;
  el.addEventListener('pointerenter', () => focus = i); el.addEventListener('pointerleave', () => focus = -1);
  el.addEventListener('focusin', () => focus = i); el.addEventListener('focusout', () => focus = -1);
  $('#band' + i).onchange = e => { cfg.lines[i].band = e.target.value; custom(); };
  $('#fx' + i).onchange = e => { cfg.lines[i].fx = e.target.value; custom(); };
  $('#amt' + i).oninput = e => { cfg.lines[i].amt = +e.target.value; custom(); };
  $('#col' + i).oninput = e => { cfg.lines[i].col = e.target.value; $('#sw' + i).style.setProperty('--c', e.target.value); const lp = $('#lp' + i); if (lp) lp.style.setProperty('--c', e.target.value); custom(); };
  $('#rate' + i).onchange = e => { cfg.lines[i].rate = e.target.value; custom(); };
});

/* mangle: two warp layers share one set of controls */
let mgK = 0;
const MG = () => mgK ? cfg.mangle2 : cfg.mangle;
$('#mgMode').innerHTML = MANGLES.map(m => `<option>${m}</option>`).join('');
$('#mgBand').innerHTML = bandOptions();
$('#mgRate').innerHTML = RATES.map(r => `<option value="${r.id}">${r.id === 'pattern' ? 'Follow its sound' : r.name}</option>`).join('');
const paintMgK = seg($('#mgLayer'), 'k', () => String(mgK), v => { mgK = +v; fillMg(); });
const MG_CTL = [['mgMode','mode'],['mgBand','band'],['mgAmt','amt',1],['mgSpeed','speed',1],['mgSize','size',1],['mgAngle','angle',1],['mgCx','cx',1],['mgCy','cy',1],['mgPunch','punch',1],['mgPieces','pieces',1],['mgRate','rate']];
MG_CTL.forEach(([id, key, isNum]) => $('#' + id).addEventListener(id === 'mgMode' || id === 'mgBand' || id === 'mgPieces' || id === 'mgRate' ? 'change' : 'input', e => { MG()[key] = isNum ? +e.target.value : e.target.value; custom(); }));
function fillMg(){ const M = MG(); MG_CTL.forEach(([id, key]) => $('#' + id).value = M[key]); $('#bgWarp').value = cfg.bgWarp; paintMgK(); }
$('#bgWarp').addEventListener('input', e => { cfg.bgWarp = +e.target.value; custom(); });
$('#mgReset').addEventListener('click', () => { pushUndo(); Object.assign(MG(), {...MG_DEFAULT, band:MG().band}); custom(); fillMg(); });
$('#mgOff').addEventListener('click', () => { pushUndo(); cfg.mangle.mode = cfg.mangle2.mode = 'Off'; custom(); fillMg(); });

/* style */
const paintBg = seg($('#bgSeg'), 'bg', () => cfg.bg, v => {
  if (v === 'media' && !media) { $('#mediaFile').click(); return; }
  cfg.bg = v; persist();
});
const paintAr = seg($('#arSeg'), 'ar', () => cfg.ar, v => { cfg.ar = v; persist(); layout(); });
const bind = (id, key, isNum, look) => { const el = $('#' + id); el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => { cfg[key] = el.type === 'checkbox' ? el.checked : (isNum ? +el.value : el.value); if (look) cfg.look = null, paintLooks(); persist(); }); };
bind('bgCol', 'bgCol', 0, 1); bind('ink', 'ink', 0, 1); bind('outline', 'outline', 0, 1); bind('glow', 'glow', 1, 1); bind('size', 'size', 1, 1);
bind('sens', 'sens', 1); bind('grain', 'grain', 1, 1); bind('bgDim', 'bgDim', 1, 1); bind('keepCol', 'keepCol');
bind('len', 'len'); bind('fps', 'fps');
$('#bgCol').addEventListener('input', () => { cfg.bg = 'custom'; paintBg(); });
$('#allCol').addEventListener('input', e => { cfg.lines.forEach(l => l.col = e.target.value); cfg.look = null; persist(); ui.fill(); });
$('#mediaFile').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadMedia(f); });
$('#mediaClear').addEventListener('click', () => clearMedia(false));
$('#camBtn').addEventListener('click', () => startCamera());
$('#screenBtn').addEventListener('click', startScreen);
$('#camSel').addEventListener('change', e => startCamera(e.target.value));
$('#bgFlip').addEventListener('change', e => { cfg.bgFlip = e.target.checked; persist(); });

/* background framing */
const paintFit = seg($('#fitSeg'), 'fit', () => cfg.bgFit, v => { cfg.bgFit = v; persist(); });
['bgZoom','bgX','bgY'].forEach(k => $('#' + k).addEventListener('input', e => { cfg[k] = +e.target.value; persist(); }));
[['cropL','l'],['cropR','r'],['cropT','t'],['cropB','b']].forEach(([id, k]) => $('#' + id).addEventListener('input', e => { cfg.crop[k] = +e.target.value; persist(); }));
$('#frameReset').addEventListener('click', () => { Object.assign(cfg, {bgFit:'cover', bgZoom:1, bgX:0, bgY:0, crop:{l:0, r:0, t:0, b:0}}); persist(); ui.fill(); });
let adjusting = false, drag = null;
$('#adjustBtn').addEventListener('click', () => { adjusting = !adjusting; $('#adjustBtn').setAttribute('aria-pressed', String(adjusting)); stage.classList.toggle('adjust', adjusting); });
const fillFrame = () => { for (const k of ['bgZoom','bgX','bgY']) $('#' + k).value = cfg[k]; };
stage.addEventListener('pointerdown', e => { if (!adjusting || !media) return; drag = {x:e.clientX, y:e.clientY}; stage.setPointerCapture(e.pointerId); e.preventDefault(); });
stage.addEventListener('pointermove', e => {
  if (!drag) return;
  cfg.bgX = Math.max(-1.5, Math.min(1.5, cfg.bgX + (e.clientX - drag.x)/stage.clientWidth*2));
  cfg.bgY = Math.max(-1.5, Math.min(1.5, cfg.bgY + (e.clientY - drag.y)/stage.clientHeight*2));
  drag = {x:e.clientX, y:e.clientY}; fillFrame();
});
const endDrag = () => { if (drag) { drag = null; persist(); } };
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('wheel', e => { if (!adjusting || !media) return; e.preventDefault(); cfg.bgZoom = Math.max(.25, Math.min(4, cfg.bgZoom*Math.exp(-e.deltaY*.0015))); fillFrame(); persist(); }, {passive:false});

/* text layer */
$('#txtFont').innerHTML = FONTS.map(f => `<option>${f.name}</option>`).join('');
$('#txtBand').innerHTML = bandOptions();
/* background reaction */
$('#brBand').innerHTML = bandOptions();
$('#brMode').addEventListener('change', e => { cfg.bgReact.mode = e.target.value; custom(); });
$('#brBand').addEventListener('change', e => { cfg.bgReact.band = e.target.value; custom(); });
$('#brAmt').addEventListener('input', e => { cfg.bgReact.amt = +e.target.value; custom(); });
/* picking a DAW track connects MIDI */
document.addEventListener('change', e => { if (e.target.tagName === 'SELECT' && /^ch\d/.test(e.target.value) && !midi) connectMidi(); });
const tb = (id, key, isNum) => { const el = $('#' + id); el.addEventListener(el.type === 'checkbox' ? 'change' : 'input', () => { cfg.txt[key] = el.type === 'checkbox' ? el.checked : (isNum ? +el.value : el.value); if (key === 'font') loadFont(cfg.txt.font); persist(); }); };
tb('txtTitle', 'title'); tb('txtSub', 'sub'); tb('txtFont', 'font'); tb('txtColor', 'color'); tb('txtSize', 'size', 1); tb('txtY', 'y', 1);
tb('txtAlign', 'align'); tb('txtLayer', 'layer'); tb('txtReact', 'react'); tb('txtBand', 'band'); tb('txtSpacing', 'spacing', 1); tb('txtUpper', 'upper');
loadFont(cfg.txt.font);

/* randomize */
const randCol = () => Math.random() < .25 ? '#ffffff' : hsl(rnd(0, 360), rnd(.7, 1), rnd(.6, .74));
const randDark = () => hsl(rnd(0, 360), rnd(.35, .85), rnd(.05, .16));
function palette(){
  const h = rnd(0, 360), m = pickR(['named','named','white','mono','analog','split','duo']);
  if (m === 'named') return pickR(Object.values(PALETTES)).c.slice();
  if (m === 'white') return ['#ffffff','#ffffff','#ffffff','#ffffff'];
  if (m === 'mono') { const c = hsl(h, rnd(.7, 1), rnd(.62, .75)); return [c, c, c, c]; }
  if (m === 'analog') return [0,1,2,3].map(k => hsl((h + k*24) % 360, rnd(.75, 1), rnd(.6, .72)));
  if (m === 'split') return [hsl(h, .9, .66), hsl((h + 150) % 360, .9, .66), hsl((h + 210) % 360, .9, .66), '#ffffff'];
  const c = hsl(h, .95, .66); return [c, '#ffffff', c, '#ffffff'];
}
const RAND = {
  line: i => { RAND.band(i); RAND.fx(i); RAND.amt(i); RAND.rate(i); if (!cfg.keepCol) RAND.col(i); },
  rate: i => { cfg.lines[i].rate = Math.random() < .35 ? 'pattern' : pickR(RATES.slice(1)).id; },
  mgMode: () => { MG().mode = pickR(MANGLES.slice(1)); },
  mgBand: () => { MG().band = pickR(BANDS).id; },
  mgAmt: () => { MG().amt = +rnd(.3, 1.2).toFixed(2); },
  mgAll: () => { Object.assign(MG(), randWarp()); },
  band: i => { cfg.lines[i].band = pickR(BANDS).id; },
  fx: i => { cfg.lines[i].fx = pickR(FX.slice(0, -1)); },
  amt: i => { cfg.lines[i].amt = +rnd(.5, 1.6).toFixed(2); },
  col: i => { cfg.lines[i].col = randCol(); },
  bg: () => { cfg.bg = pickR(media ? ['transparent','black','custom','media'] : ['transparent','black','custom']); if (cfg.bg === 'custom') cfg.bgCol = randDark(); },
  bgCol: () => { cfg.bgCol = randDark(); cfg.bg = 'custom'; },
  ink: () => { cfg.ink = Math.random() < .4 ? '#151515' : hsl(rnd(0, 360), rnd(.5, .9), rnd(.1, .35)); cfg.outline = true; },
  allCol: () => palette().forEach((c, i) => cfg.lines[i].col = c),
  glow: () => { cfg.glow = +rnd(0, 1.1).toFixed(2); },
  size: () => { cfg.size = +rnd(.8, 1.15).toFixed(2); },
  sens: () => { cfg.sens = +rnd(.3, .8).toFixed(2); },
  grain: () => { cfg.grain = +rnd(0, .22).toFixed(2); },
  bgDim: () => { cfg.bgDim = +rnd(0, .6).toFixed(2); }
};
function randWarp(){
  return {mode:pickR(MANGLES.slice(1)), band:pickR(BANDS).id, amt:+rnd(.3, 1.1).toFixed(2), speed:+rnd(.5, 1.8).toFixed(2), size:+rnd(.6, 1.8).toFixed(2),
    angle:Math.round(rnd(-180, 180)), cx:+rnd(-.2, .2).toFixed(2), cy:+rnd(-.2, .2).toFixed(2), pieces:pickR([0, 0, 3, 4, 6, 8]), punch:+rnd(.2, .9).toFixed(2), rate:'pattern'};
}
function randomizeAll(){
  pushUndo();
  for (let i = 0; i < 4; i++) { RAND.band(i); RAND.fx(i); RAND.amt(i); RAND.rate(i); }
  cfg.mangle = Math.random() < .45 ? {...MG_DEFAULT, ...randWarp()} : {...cfg.mangle, mode:'Off'};
  cfg.mangle2 = Math.random() < .2 ? {...MG_DEFAULT, ...randWarp(), band:'kick'} : {...cfg.mangle2, mode:'Off'};
  cfg.bgWarp = media && Math.random() < .4 ? +rnd(.2, .8).toFixed(2) : 0;
  if (!cfg.keepCol) { RAND.allCol(); RAND.bg(); if (Math.random() < .3) RAND.ink(); else cfg.outline = Math.random() < .75; }
  RAND.glow(); RAND.grain(); RAND.size(); RAND.sens(); if (media) RAND.bgDim();
  cfg.look = null; persist(); ui.fill(); toast('Randomized');
}
$('#randAll').addEventListener('click', randomizeAll);
document.addEventListener('click', e => {
  const b = e.target.closest('.dice'); if (!b) return;
  e.preventDefault();
  const r = b.dataset.r, i = b.dataset.i != null ? +b.dataset.i : null;
  if (!RAND[r]) return;
  pushUndo(); RAND[r](i); cfg.look = null; persist(); ui.fill();
});

/* saved presets: in your account on the hosted page, in this browser otherwise */
const trigToList = m => Object.entries(m).map(([id, o]) => ({id, ...(o.key !== undefined ? {key:o.key} : {}), ...(o.midi !== undefined ? {midi:o.midi} : {})}));
const trigFromList = l => Object.fromEntries((Array.isArray(l) ? l : []).filter(e => e && typeof e.id === 'string').map(e => [e.id, {...('key' in e ? {key:e.key} : {}), ...('midi' in e ? {midi:e.midi} : {})}]));
const store = {
  presets: [], trig: {}, col: null, q: Promise.resolve(),
  loadLocal(){ try { const s = JSON.parse(localStorage.getItem('logoviz.presets.v1') || 'null'); if (s && typeof s === 'object') { this.presets = Array.isArray(s.presets) ? s.presets.filter(p => p && p.id && p.cfg) : []; this.trig = s.trig && typeof s.trig === 'object' ? s.trig : {}; } } catch(e) {} },
  saveLocal(){ try { localStorage.setItem('logoviz.presets.v1', JSON.stringify({presets:this.presets, trig:this.trig})); } catch(e) {} },
  write(fn){ this.q = this.q.then(fn).catch(() => { $('#pNote').textContent = 'Could not save to your account just now. Export your presets to keep a copy.'; }); return this.q; },
  put(p){
    const i = this.presets.findIndex(x => x.id === p.id); if (i >= 0) this.presets[i] = p; else this.presets.push(p);
    renderPresets(); renderTrig();
    if (this.col) { const d = structuredClone(p); this.write(() => this.col.doc(p.id).set(d)); } else this.saveLocal();
  },
  del(id){
    this.presets = this.presets.filter(x => x.id !== id); delete this.trig['preset:' + id];
    if (cfg.look === 'preset:' + id) cfg.look = null;
    renderPresets();
    if (this.col) this.write(() => this.col.doc(id).delete());
    this.putTrig();
  },
  putTrig(){
    renderTrig();
    if (this.col) { const list = trigToList(this.trig); this.write(() => this.col.doc('triggers').set({kind:'triggers', list})); } else this.saveLocal();
  },
  async connect(){
    if (!window.claude?.use) return;
    let db = null, user = null;
    try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); } catch(e) { return; }
    if (!db || !user) return;
    const id = await user.id().catch(() => null); if (!id) return;
    const col = db.collection('data/users/' + id);
    let ready = false;
    col.onSnapshot(s => {
      const docs = s.docs.map(d => ({...structuredClone(d.data() || {}), id:d.id}));
      const remote = docs.filter(d => d.kind === 'preset' && d.cfg).sort((a, b) => (a.created || 0) - (b.created || 0));
      const t = docs.find(d => d.id === 'triggers');
      if (!ready) {
        if (s.metadata.fromCache) return;
        ready = true; this.col = col;
        const local = this.presets.filter(p => !remote.some(r => r.id === p.id)), localTrig = this.trig;
        local.forEach(p => { const d = structuredClone(p); this.write(() => col.doc(p.id).set(d)); });
        this.presets = remote.concat(local);
        this.trig = t ? trigFromList(t.list) : localTrig;
        if (!t && Object.keys(localTrig).length) this.putTrig();
        try { localStorage.removeItem('logoviz.presets.v1'); } catch(e) {}
        $('#pNote').textContent = 'Saved to your account, so they are here every time you open this page. Export them to use in the offline copy.';
      } else { this.presets = remote; this.trig = t ? trigFromList(t.list) : {}; }
      renderPresets(); renderTrig();
    }, () => {});
  }
};
function renderPresets(){
  const el = $('#plist');
  if (!store.presets.length) { el.innerHTML = '<p class="empty">No saved looks yet. Dial one in, give it a name and press Save.</p>'; return; }
  el.innerHTML = store.presets.map(p => `<div class="pi" data-id="${esc(p.id)}"><button class="pname" data-act="load" aria-pressed="${cfg.look === 'preset:' + p.id}">${esc(p.name)}</button><span class="pkeys">${esc(trigLabel('preset:' + p.id))}</span><button class="mini" data-act="rename">Rename</button><button class="mini" data-act="del">Delete</button></div>`).join('');
}
function applyUserPreset(id){
  const p = store.presets.find(x => x.id === id); if (!p) return;
  pushUndo();
  Object.assign(cfg, structuredClone(cleanLook(p.cfg || {})));
  if (cfg.bg === 'media' && !media) cfg.bg = 'transparent';
  cfg.look = 'preset:' + id; persist(); ui.fill(); toast(p.name);
}
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const currentLook = () => structuredClone(Object.fromEntries(LOOK_KEYS.map(k => [k, cfg[k]])));
$('#saveForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = ($('#pName').value.trim() || 'Look ' + (store.presets.length + 1)).slice(0, 40), id = newId();
  cfg.look = 'preset:' + id;
  store.put({kind:'preset', id, name, created:Date.now(), cfg:currentLook()});
  persist(); $('#pName').value = ''; paintLooks(); toast('Saved ' + name);
});
$('#plist').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const row = b.closest('.pi'), id = row.dataset.id, p = store.presets.find(x => x.id === id); if (!p) return;
  const act = b.dataset.act;
  if (act === 'load') applyUserPreset(id);
  else if (act === 'del') {
    if (b.dataset.armed) return store.del(id);
    b.dataset.armed = '1'; b.textContent = 'Confirm'; b.classList.add('warn');
    setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Delete'; b.classList.remove('warn'); } }, 3000);
  } else if (act === 'rename') {
    const nb = row.querySelector('.pname'), inp = document.createElement('input');
    inp.type = 'text'; inp.value = p.name; inp.maxLength = 40; inp.className = 'pinput'; inp.setAttribute('aria-label', 'New name for ' + p.name);
    nb.replaceWith(inp); inp.focus(); inp.select();
    let done = false;
    const commit = ok => { if (done) return; done = true; const v = inp.value.trim(); if (ok && v && v !== p.name) store.put({...p, name:v.slice(0, 40)}); else renderPresets(); };
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); commit(true); } else if (ev.key === 'Escape') { ev.preventDefault(); commit(false); } });
    inp.addEventListener('blur', () => commit(true));
  }
});
$('#pExport').addEventListener('click', () => {
  if (!store.presets.length) { $('#pNote').textContent = 'Save a preset first, then export.'; return; }
  const data = {app:'logo-beat-visualizer', version:1,
    presets:store.presets.map(p => { const t = getTrig('preset:' + p.id); return {name:p.name, cfg:p.cfg, key:t.key, midi:t.midi}; }),
    triggers:Object.fromEntries(Object.entries(store.trig).filter(([k]) => !k.startsWith('preset:')))};
  saveFile(`logo-presets-${stamp()}.json`, new Blob([JSON.stringify(data, null, 1)], {type:'application/json'}));
});
$('#pImport').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importPresets(f); });
async function importPresets(f){
  try {
    const d = JSON.parse(await f.text()), list = Array.isArray(d.presets) ? d.presets : [];
    let n = 0;
    for (const x of list) {
      if (!x || typeof x !== 'object' || !x.cfg || typeof x.cfg !== 'object') continue;
      const c = cleanLook(x.cfg); if (!c.lines) continue;
      const nm = String(x.name || 'Imported look').slice(0, 40);
      if (store.presets.some(q => q.name === nm && JSON.stringify(cleanLook(q.cfg || {})) === JSON.stringify(c))) continue;
      const id = newId() + n;
      store.put({kind:'preset', id, name:nm, created:Date.now() + n, cfg:c});
      if (typeof x.key === 'string' && !RESERVED.has(x.key)) setTrigField('preset:' + id, 'key', x.key, true);
      if (typeof x.midi === 'string' && /^[nck]:\d+:\d+$/.test(x.midi)) setTrigField('preset:' + id, 'midi', x.midi, true);
      n++;
    }
    if (d.triggers && typeof d.triggers === 'object') for (const [k, v] of Object.entries(d.triggers)) {
      if (!/^(look:\d+|act:\w+)$/.test(k) || !v || typeof v !== 'object') continue;
      if (v.key === null || (typeof v.key === 'string' && !RESERVED.has(v.key))) setTrigField(k, 'key', v.key, true);
      if (v.midi === null || (typeof v.midi === 'string' && /^[nck]:\d+:\d+$/.test(v.midi))) setTrigField(k, 'midi', v.midi, true);
    }
    store.putTrig(); renderPresets();
    $('#pNote').textContent = n ? `Imported ${n} preset${n === 1 ? '' : 's'}.` : 'No new presets in that file.';
  } catch(err) { $('#pNote').textContent = 'That file is not a presets file from this page.'; }
}

/* key and MIDI triggers */
const ACTIONS = [
  {id:'act:random', name:'Randomize everything', key:'r'},
  {id:'act:undo', name:'Undo', key:'z'},
  {id:'act:next', name:'Next look', key:'ArrowRight'},
  {id:'act:prev', name:'Previous look', key:'ArrowLeft'},
  {id:'act:tap', name:'Tap tempo', key:'t'},
  {id:'act:auto', name:'Autopilot on or off', key:'a'},
  {id:'act:autonext', name:'Autopilot: change now', key:'n'},
  {id:'act:blackout', name:'Blackout', key:'b'}
];
/* knobs: a MIDI CC sets a slider */
const KNOBS = [
  {id:'k:glow', name:'Glow', set:v => cfg.glow = v*1.5},
  {id:'k:size', name:'Logo size', set:v => cfg.size = .5 + v*.9},
  {id:'k:mg1', name:'Warp 1 amount', set:v => cfg.mangle.amt = v*1.5},
  {id:'k:mg2', name:'Warp 2 amount', set:v => cfg.mangle2.amt = v*1.5},
  {id:'k:mgs', name:'Warp 1 speed', set:v => cfg.mangle.speed = v*3},
  {id:'k:bgw', name:'Warp the background', set:v => cfg.bgWarp = v},
  {id:'k:dim', name:'Darken background', set:v => cfg.bgDim = v*.85},
  {id:'k:bra', name:'Background reaction', set:v => cfg.bgReact.amt = v*1.5},
  ...[0,1,2,3].map(i => ({id:'k:a' + i, name:LINE_NAMES[i] + ' amount', set:v => cfg.lines[i].amt = v*2})),
  {id:'k:sens', name:'Sensitivity', set:v => cfg.sens = v},
  {id:'k:fade', name:'Master brightness', set:v => { fade.val = fade.target = v; }}
];
const LOOK_DEFAULT_KEYS = ['1','2','3','4','5','6','7','8','9','0','-','='];
const RESERVED = new Set([' ', 'f', 'Escape', 'Tab', 'Enter', 'Backspace', 'Delete', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'ContextMenu', 'Dead', 'Process', 'Unidentified']);
const defKey = id => id.startsWith('look:') ? (LOOK_DEFAULT_KEYS[+id.slice(5)] || null) : (ACTIONS.find(a => a.id === id)?.key || null);
function getTrig(id){ const o = store.trig[id] || {}; return {key:o.key !== undefined ? o.key : defKey(id), midi:o.midi || null}; }
const trigItems = () => [
  ...PRESETS.map((p, i) => ({id:'look:' + i, name:p.name, g:'Looks · ' + p.cat})),
  ...store.presets.map(p => ({id:'preset:' + p.id, name:p.name, g:'My presets'})),
  ...ACTIONS.map(a => ({id:a.id, name:a.name, g:'Actions'})),
  ...KNOBS.map(k => ({id:k.id, name:k.name, g:'Knobs (turn a MIDI knob or fader)', knob:true}))];
function setTrigField(id, kind, val, quiet){
  if (val) for (const it of trigItems()) if (it.id !== id && getTrig(it.id)[kind] === val) store.trig[it.id] = {...(store.trig[it.id] || {}), [kind]:null};
  store.trig[id] = {...(store.trig[id] || {}), [kind]:val};
  if (!quiet) store.putTrig();
}
const KEYNAMES = {ArrowRight:'→', ArrowLeft:'←', ArrowUp:'↑', ArrowDown:'↓', PageUp:'Page up', PageDown:'Page down'};
const keyLabel = k => !k ? '' : KEYNAMES[k] || (k.length === 1 ? k.toUpperCase() : k);
const NOTES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const midiLabel = m => { if (!m) return ''; const [t, ch, n] = m.split(':'); return (t === 'n' ? NOTES[+n % 12] + (Math.floor(+n/12) - 1) : 'CC' + n) + ' ch' + ch; };
let knobT = 0;
const trigLabel = id => { const t = getTrig(id); return [keyLabel(t.key), midiLabel(t.midi)].filter(Boolean).join(' · '); };
let learn = null, learnT = 0;
function renderTrig(){
  let g = '';
  $('#trig').innerHTML = trigItems().map(it => {
    const t = getTrig(it.id), lk = learn && learn.id === it.id ? learn.kind : '';
    const head = it.g !== g ? (g = it.g, `<div class="tg">${g}</div>`) : '';
    return head + `<div class="tr"><span class="tn" title="${esc(it.name)}">${esc(it.name)}</span>` +
      (it.knob ? '<span></span>' : `<button class="chip${lk === 'key' ? ' on' : ''}" data-id="${esc(it.id)}" data-kind="key" aria-label="Key for ${esc(it.name)}">${lk === 'key' ? 'Press key' : (esc(keyLabel(t.key)) || '<span class="dim">Key</span>')}</button>`) +
      `<button class="chip${lk === 'midi' ? ' on' : ''}" data-id="${esc(it.id)}" data-kind="midi" aria-label="MIDI for ${esc(it.name)}">${lk === 'midi' ? (it.knob ? 'Turn a knob' : 'Send MIDI') : (esc(midiLabel(t.midi)) || '<span class="dim">MIDI</span>')}</button></div>`;
  }).join('');
  document.querySelectorAll('#plist .pi').forEach(r => { const k = r.querySelector('.pkeys'); if (k) k.textContent = trigLabel('preset:' + r.dataset.id); });
  if ($('#pickBox').open) renderPicks();
}
function endLearn(){ learn = null; clearTimeout(learnT); renderTrig(); }
function assign(id, kind, val){ learn = null; clearTimeout(learnT); setTrigField(id, kind, val); toast(val ? (kind === 'key' ? keyLabel(val) : midiLabel(val)) + ' assigned' : 'Cleared'); }
$('#trig').addEventListener('click', e => {
  const b = e.target.closest('.chip'); if (!b) return;
  const id = b.dataset.id, kind = b.dataset.kind;
  if (learn && learn.id === id && learn.kind === kind) return endLearn();
  learn = {id, kind}; clearTimeout(learnT); learnT = setTimeout(endLearn, 15000);
  if (kind === 'midi' && !midi) connectMidi();
  renderTrig();
});
const lookIds = () => [...PRESETS.map((_, i) => 'look:' + i), ...store.presets.map(p => 'preset:' + p.id)];
function fire(id){
  if (id.startsWith('look:')) applyLook(+id.slice(5));
  else if (id.startsWith('preset:')) applyUserPreset(id.slice(7));
  else if (id === 'act:random') randomizeAll();
  else if (id === 'act:undo') undo();
  else if (id === 'act:next' || id === 'act:prev') {
    const d = id === 'act:next' ? 1 : -1, sl = cfg.setlist;
    if (sl.length) { cfg.setIdx = ((cfg.setIdx < 0 ? (d > 0 ? -1 : 0) : cfg.setIdx) + d + sl.length) % sl.length; persist(); fire(sl[cfg.setIdx]); renderSet(); toast(`${cfg.setIdx + 1} of ${sl.length} · ${lookName(sl[cfg.setIdx])}`); }
    else { const ids = lookIds(), i = ids.indexOf(cfg.look), n = ids.length; fire(ids[i < 0 ? 0 : (i + d + n) % n]); }
  }
  else if (id === 'act:blackout') blackout();
  else if (id === 'act:tap') { if (cfg.src !== 'beat') setSrc('beat'); tap(); }
  else if (id === 'act:auto') auto.on ? stopAuto() : startAuto();
  else if (id === 'act:autonext') autoNow();
}
const findTrig = (kind, val) => trigItems().find(it => getTrig(it.id)[kind] === val)?.id;
let midi = null; const ccLast = {};
async function connectMidi(){
  const msg = $('#midiMsg');
  if (!navigator.requestMIDIAccess) { msg.textContent = 'This browser has no MIDI support. Use Chrome or Edge for MIDI; key triggers work everywhere.'; return; }
  try { midi = await navigator.requestMIDIAccess({sysex:false}); }
  catch(e) { midi = null; msg.textContent = window.claude ? 'MIDI is blocked on this hosted page. Open the offline copy of this tool in Chrome to use a controller. Key triggers work here.' : 'MIDI access was refused. Allow MIDI for this page and try again.'; if (learn && learn.kind === 'midi') endLearn(); return; }
  const hook = () => {
    const names = []; midi.inputs.forEach(inp => { inp.onmidimessage = onMidi; names.push(inp.name); });
    msg.textContent = names.length ? 'Listening to ' + names.join(', ') + '. Click a MIDI box, then hit a pad or key.' : 'No MIDI device found. Plug one in and it connects by itself.';
    $('#midiBtn').textContent = names.length ? 'MIDI connected' : 'Connect MIDI controller';
  };
  midi.onstatechange = hook; hook();
}
function onMidi(e){
  const st = e.data[0], d1 = e.data[1], d2 = e.data[2] || 0, type = st & 0xf0, ch = (st & 15) + 1;
  if (st >= 0xF8 || st === 0xF2) return onClock(st, e);
  if (st >= 0xF0) return;
  const T = dawT[ch];
  if (type === 0x90 && d2 > 0) { T.pend = true; T.hit = Math.max(T.hit, .45 + .55*d2/127); T.note = Math.max(T.note, .3 + .7*d2/127); T.seen = performance.now(); }
  if (type === 0xB0) {
    const kc = `k:${ch}:${d1}`;
    if (learn && learn.kind === 'midi' && learn.id.startsWith('k:')) return assign(learn.id, 'midi', kc);
    const kn = KNOBS.find(k => getTrig(k.id).midi === kc);
    if (kn) { kn.set(d2/127); cfg.look = null; persist(); clearTimeout(knobT); knobT = setTimeout(() => ui.fill(), 120); return; }
    T.cc = d2/127; T.seen = performance.now();
  }
  if (learn && learn.kind === 'midi' && learn.id.startsWith('k:')) return;
  let code = null;
  if (type === 0x90 && d2 > 0) code = `n:${ch}:${d1}`;
  else if (type === 0xB0) { const k = ch + ':' + d1, was = ccLast[k] ?? 0; ccLast[k] = d2; if (d2 >= 64 && was < 64) code = `c:${ch}:${d1}`; }
  if (!code) return;
  if (learn && learn.kind === 'midi') return assign(learn.id, 'midi', code);
  const id = findTrig('midi', code); if (id) fire(id);
}
$('#midiBtn').addEventListener('click', connectMidi);

/* DAW sync: Bitwig (or any DAW) sends MIDI clock, 24 ticks per beat, plus start, stop and song position */
const mclk = {seen:false, running:false, ticks:0, times:[], bpm:0, lastAt:0};
function onClock(st, e){
  const now = e.timeStamp || performance.now();
  if (st === 0xFA) { mclk.running = true; mclk.ticks = 0; mclk.lastAt = now; if (auto.on) auto.lastBar = null; if (cfg.auto.withDaw && !auto.on) startAuto(); }
  else if (st === 0xFB) { mclk.running = true; mclk.lastAt = now; if (cfg.auto.withDaw && !auto.on) startAuto(); }
  else if (st === 0xFC) { mclk.running = false; if (cfg.auto.withDaw && auto.on) stopAuto(); }
  else if (st === 0xF2) { mclk.ticks = ((e.data[2] << 7) | e.data[1])*6; if (auto.on) auto.lastBar = null; }
  else if (st === 0xF8) {
    mclk.seen = true; if (mclk.running) mclk.ticks++;
    mclk.times.push(now); if (mclk.times.length > 97) mclk.times.shift();
    const n = mclk.times.length - 1;
    if (n >= 12) { const b = 60000/((mclk.times[n] - mclk.times[0])/n*24); if (b > 20 && b < 400) mclk.bpm = mclk.bpm ? mclk.bpm + (b - mclk.bpm)*.2 : b; }
    mclk.lastAt = now;
  }
}
function clockBeat(now){
  const tick = mclk.bpm ? 60000/mclk.bpm/24 : 20;
  return (mclk.ticks + (mclk.running ? Math.min(.98, Math.max(0, (now - mclk.lastAt)/tick)) : 0))/24;
}
const clockOn = () => cfg.sync && mclk.seen;
$('#syncChk').addEventListener('change', e => { cfg.sync = e.target.checked; persist(); if (cfg.sync && !midi) connectMidi(); });

/* autopilot: changes looks on bar lines, matches calm or wild looks to the music, keeps one palette */
const FXW = {Pulse:.5, Wave:.35, Glitch:.85, Shimmer:.3, Liquid:.4, Echo:.5, Shatter:.8, Neon:.55, Ripple:.6, Pixel:.75, Halftone:.45, Strobe:.9, Dissolve:.55, Hologram:.6, Still:0};
const intensity = lines => lines.reduce((s2, x) => s2 + (FXW[x.fx] ?? .5)*Math.min(1.6, +x.amt || 1), 0)/Math.max(1, lines.length);
PRESETS.forEach(p => p.int = intensity(p.l.map(([band, fx, amt]) => ({band, fx, amt}))));
const INT_LO = Math.min(...PRESETS.map(p => p.int)), INT_HI = Math.max(...PRESETS.map(p => p.int));
const normInt = v => Math.max(0, Math.min(1, (v - INT_LO)/Math.max(.01, INT_HI - INT_LO)));
const auto = {on:false, lastBar:null, lastSwitchBar:0, nextIn:8, recent:[], pal:null, eS:0, eL:0, lastDropT:-1e9, pendingDrop:false, mangleUntil:0, savedMangle:null, rand:Math.random, tr:null, time:0, lastE:.5};
$('#autoPool').innerHTML = [['all','All built-in looks'], ...CATS.map(c => [c, c + ' looks']), ['mine','My presets'], ['mix','Built-in and my presets'], ['picked','Looks I pick']].map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
$('#autoColors').innerHTML = [['current','Keep my current colors'], ['own',"Each look's own colors"], ...Object.entries(PALETTES).map(([k, P]) => [k, P.name + ' palette'])].map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
const builtItems = () => PRESETS.map((p, i) => ({id:'look:' + i, name:p.name, cat:p.cat, l:p.l.map(([band, fx, amt]) => ({band, fx, amt})), glow:p.glow, grain:p.grain, pal:p.pal, int:normInt(p.int)}));
const mineItems = () => store.presets.filter(p => p.cfg && Array.isArray(p.cfg.lines) && p.cfg.lines.length === 4).map(p => ({id:'preset:' + p.id, name:p.name, l:p.cfg.lines.map(x => ({band:x.band, fx:x.fx, amt:x.amt})), glow:p.cfg.glow, grain:p.cfg.grain, cols:p.cfg.lines.map(x => x.col), int:normInt(intensity(p.cfg.lines))}));
function autoPool(){
  const P = cfg.auto.pool, b = builtItems();
  if (P === 'picked') { const set = new Set(cfg.auto.picks); return b.concat(mineItems()).filter(x => set.has(x.id)); }
  return P === 'all' ? b : P === 'mine' ? mineItems() : P === 'mix' ? b.concat(mineItems()) : b.filter(x => x.cat === P);
}
function renderPicks(){
  const set = new Set(cfg.auto.picks); let g = '';
  const items = [...PRESETS.map((p, i) => ({id:'look:' + i, name:p.name, g:p.cat})), ...store.presets.map(p => ({id:'preset:' + p.id, name:p.name, g:'My presets'}))];
  $('#pickList').innerHTML = items.map(it => (it.g !== g ? (g = it.g, `<div class="tg">${esc(g)}</div>`) : '') + `<label class="check"><input type="checkbox" data-id="${esc(it.id)}"${set.has(it.id) ? ' checked' : ''}>${esc(it.name)}</label>`).join('');
}
$('#pickBox').addEventListener('toggle', () => { if ($('#pickBox').open) renderPicks(); });
$('#pickList').addEventListener('change', e => {
  const c = e.target.closest('input[data-id]'); if (!c) return;
  const set = new Set(cfg.auto.picks); c.checked ? set.add(c.dataset.id) : set.delete(c.dataset.id);
  cfg.auto.picks = [...set];
  if (set.size && cfg.auto.pool !== 'picked') { cfg.auto.pool = 'picked'; $('#autoPool').value = 'picked'; }
  persist();
});
const tempoNow = () => cfg.src === 'song' && song && song.grid ? song.grid.bpm : clockOn() && mclk.bpm ? mclk.bpm : cfg.bpm;
function planNext(){ const every = +cfg.auto.every; auto.nextIn = cfg.auto.vary === 'loose' ? Math.max(1, Math.round(every*(.5 + auto.rand()))) : every; }
function capturePal(){ const c = cfg.auto.colors; auto.pal = c === 'current' ? {c:cfg.lines.map(l => l.col), ink:cfg.ink, bg:cfg.bgCol} : c === 'own' ? null : (PALETTES[c] || null); }
function startAuto(){ auto.on = true; auto.lastBar = null; auto.recent = []; capturePal(); planNext(); $('#autoBtn').textContent = 'Stop autopilot'; $('#autoBtn').classList.add('live'); syncHdr(); toast('Autopilot on'); }
function stopAuto(){
  auto.on = false; auto.tr = null;
  if (auto.savedMangle) { cfg.mangle = auto.savedMangle; auto.savedMangle = null; ui.fill(); }
  $('#autoBtn').textContent = 'Start autopilot'; $('#autoBtn').classList.remove('live'); $('#autoMsg').textContent = 'Off.'; syncHdr(); toast('Autopilot off');
}
function autoSwitch(target, drop, bar){
  const A = cfg.auto, pool = autoPool();
  if (!pool.length) { $('#autoMsg').textContent = 'No looks to choose from. Pick some looks, or change Looks from.'; return; }
  const tgt = drop ? 1 : Math.max(0, Math.min(1, target + A.lean));
  const fresh = pool.filter(x => x.id !== cfg.look && !auto.recent.includes(x.id)), list = fresh.length ? fresh : pool;
  let best = list[0], bs = -1e9;
  for (const x of list) { const sc = -Math.abs(x.int - tgt)*A.match*3 + auto.rand()*.5; if (sc > bs) { bs = sc; best = x; } }
  auto.recent.push(best.id); while (auto.recent.length > Math.min(4, pool.length - 1)) auto.recent.shift();
  const from = cfg.lines.map(l => l.col);
  cfg.lines.forEach((l, k) => {
    if (A.lock[k]) return;
    const x = best.l[k];
    if (A.chFx) Object.assign(l, {band:x.band, fx:x.fx, amt:x.amt});
    if (A.chRate && cfg.src === 'beat') l.rate = auto.rand() < .4 ? 'pattern' : RATES[1 + Math.floor(auto.rand()*(RATES.length - 1))].id;
  });
  if (A.chGlow) { cfg.glow = best.glow ?? .35; if (best.grain != null) cfg.grain = best.grain; }
  if (A.chCol) {
    let cols = null, ink = null, bgc = null;
    if (auto.pal) { cols = auto.pal.c.slice(); ink = auto.pal.ink; bgc = auto.pal.bg; if (A.shuffle) for (let k = 3; k > 0; k--) { const j2 = Math.floor(auto.rand()*(k + 1)); [cols[k], cols[j2]] = [cols[j2], cols[k]]; } }
    else if (best.pal) { const P = PALETTES[best.pal]; cols = P.c.slice(); ink = P.ink; bgc = P.bg; }
    else if (best.cols) cols = best.cols.slice();
    if (cols) cfg.lines.forEach((l, k) => { if (!A.lock[k]) l.col = cols[k]; });
    if (ink) cfg.ink = ink; if (bgc) cfg.bgCol = bgc;
  }
  if (drop && A.mangle) {
    if (!auto.savedMangle) auto.savedMangle = structuredClone(cfg.mangle);
    cfg.mangle = {...MG_DEFAULT, mode:pickR(['Twist','Kaleidoscope','Squash','Explode','Fuse','Liquify','Flag wave','Mirror']), amt:.85, band:'kick', punch:.8};
    auto.mangleUntil = bar + +A.dropBars;
  } else if (A.chWarp && !auto.savedMangle) {
    cfg.mangle = auto.rand() < .5 ? {...MG_DEFAULT, ...randWarp(), amt:+(.3 + tgt*.7).toFixed(2)} : {...cfg.mangle, mode:'Off'};
  }
  if (A.trans !== 'cut') auto.tr = {t0:auto.time, dur:(A.trans === 'beat' ? 1 : 4)*60/tempoNow(), from, keep:A.lock.slice()};
  cfg.look = A.chFx ? best.id : null; auto.lastSwitchBar = bar; planNext(); persist(); ui.fill(); toast(best.name + (drop ? ' · drop' : ''));
}
function autoStep(mp){
  if (!auto.on || !mp) return;
  auto.lastE = mp.energy;
  if (auto.lastBar === null) { auto.lastBar = mp.bar; auto.lastSwitchBar = mp.bar; return; }
  if (mp.bar === auto.lastBar) return;
  auto.lastBar = mp.bar;
  const A = cfg.auto, drop = mp.drop || auto.pendingDrop; auto.pendingDrop = false;
  if (auto.savedMangle && mp.bar >= auto.mangleUntil) { cfg.mangle = auto.savedMangle; auto.savedMangle = null; ui.fill(); }
  const every = +A.every, waited = mp.bar - auto.lastSwitchBar;
  if (A.drops && drop) return autoSwitch(1, true, mp.bar);
  if (waited >= auto.nextIn && (A.vary === 'loose' || ((mp.bar % every) + every) % every === 0 || waited >= 2*every)) autoSwitch(mp.energy, false, mp.bar);
}
function autoEnergy(dt, bands){
  const mix = bands ? bands[BI.mix].lvl : 0, nowS = performance.now()/1000;
  auto.eS += (mix - auto.eS)*(1 - Math.exp(-dt/1.5)); auto.eL += (mix - auto.eL)*(1 - Math.exp(-dt/10));
  if (cfg.src !== 'song' && auto.eS - auto.eL > .18 && auto.eS > .5 && nowS - auto.lastDropT > 12) { auto.lastDropT = nowS; auto.pendingDrop = true; }
}
const liveEnergy = () => Math.max(0, Math.min(1, (auto.eS - .12)/.6));
function musicPos(now){
  if (cfg.src === 'song') return song && playing ? songBar(pos()) : null;
  if (clockOn()) return mclk.running ? {bar:Math.floor(clockBeat(now)/4), energy:liveEnergy(), drop:false} : null;
  const bar = Math.floor((now/1000 - beatT0)*cfg.bpm/240);
  if (cfg.src === 'beat') return {bar, energy:.45 + .35*Math.sin(bar*1.7), drop:false};
  return live ? {bar, energy:liveEnergy(), drop:false} : null;
}
function autoStatus(now){
  if (!auto.on) return;
  const mp = musicPos(now);
  let why = '';
  if (cfg.src === 'song') why = !song ? 'Load a song to start.' : !playing ? 'Waiting for you to press Play.' : !song.grid ? 'Still finding the tempo…' : `Song tempo about ${Math.round(song.grid.bpm)} BPM.`;
  else if (clockOn()) why = mclk.running ? `Following the DAW at ${mclk.bpm.toFixed(1)} BPM.` : 'Waiting for the DAW to play.';
  else if (cfg.src === 'beat') why = `Beat clock at ${cfg.bpm} BPM.`;
  else why = live ? `Live input, counting bars at ${cfg.bpm} BPM (tap to set).` : 'Start live input to begin.';
  const left = mp && auto.lastBar !== null ? Math.max(1, auto.nextIn - (mp.bar - auto.lastSwitchBar)) : null;
  $('#autoMsg').textContent = (left ? `Next change in ${left} bar${left > 1 ? 's' : ''}. ` : '') + why + (auto.savedMangle ? ' Drop warp on.' : '');
}
function autoNow(){ if (!auto.on) startAuto(); autoSwitch(auto.lastE ?? .5, false, auto.lastBar ?? 0); }
$('#autoBtn').addEventListener('click', () => auto.on ? stopAuto() : startAuto());
$('#autoNow').addEventListener('click', autoNow);
const ab = (id, key, kind) => { const el = $('#' + id); el.addEventListener(kind === 'b' ? 'change' : 'input', () => { cfg.auto[key] = kind === 'b' ? el.checked : kind === 'n' ? +el.value : el.value; persist(); if (key === 'colors' && auto.on) capturePal(); if (key === 'every' || key === 'vary') planNext(); }); };
ab('autoEvery', 'every'); ab('autoVary', 'vary'); ab('autoPool', 'pool'); ab('autoTrans', 'trans'); ab('autoColors', 'colors'); ab('autoDropBars', 'dropBars');
ab('autoMatch', 'match', 'n'); ab('autoLean', 'lean', 'n');
ab('autoDrops', 'drops', 'b'); ab('autoMangle', 'mangle', 'b'); ab('autoShuffle', 'shuffle', 'b');
['chFx','chCol','chGlow','chWarp','chRate'].forEach(k => ab(k, k, 'b'));
[0,1,2,3].forEach(i => $('#lock' + i).addEventListener('change', e => { cfg.auto.lock[i] = e.target.checked; persist(); }));

/* blackout: fade the whole picture to black and back */
const fade = {val:1, target:1};
function blackout(){ fade.target = fade.target > .5 ? 0 : 1; $('#blackBtn').classList.toggle('live', fade.target === 0); $('#blackBtn').textContent = fade.target === 0 ? 'Bring it back' : 'Blackout'; syncHdr(); }
$('#blackBtn').addEventListener('click', blackout);

/* output window: only the visuals, for the projector, while the controls stay here */
let outWin = null, outPoll = 0;
function closeOutput(){ outWin = null; outSize = null; clearInterval(outPoll); $('#outBtn').textContent = 'Open output window'; layout(); }
function openOutput(){
  if (outWin && !outWin.closed) { outWin.close(); closeOutput(); return; }
  let w = null;
  try { w = window.open('', 'logoviz-output', 'popup,width=1280,height=720'); } catch(e) {}
  if (!w) { $('#outMsg').textContent = window.claude ? 'Pop-up windows are blocked on this hosted page. Use your GitHub link or the offline copy for the output window, or go fullscreen here.' : 'The browser blocked the pop-up. Allow pop-ups for this page and try again.'; return; }
  outWin = w;
  w.document.open();
  w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>Logo output</title><style>html,body{margin:0;height:100%;background:#000;overflow:hidden}video{width:100%;height:100%;object-fit:contain;display:block}body.idle{cursor:none}</style></head><body><video autoplay muted playsinline></video></body></html>');
  w.document.close();
  const v = w.document.querySelector('video');
  v.srcObject = cv.captureStream(60); v.play().catch(() => {});
  const fit = () => { const d = Math.min(2, w.devicePixelRatio || 1); outSize = [Math.min(3840, Math.round(w.innerWidth*d)), Math.min(2160, Math.round(w.innerHeight*d))]; layout(); };
  w.addEventListener('resize', fit); fit();
  w.addEventListener('dblclick', () => { const de = w.document.documentElement; (w.document.fullscreenElement ? w.document.exitFullscreen() : de.requestFullscreen()).catch(() => {}); });
  w.addEventListener('keydown', e => onKey(e));
  let idle = 0; w.addEventListener('mousemove', () => { w.document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => w.document.body.classList.add('idle'), 1500); });
  outPoll = setInterval(() => { if (!outWin || outWin.closed) closeOutput(); }, 1000);
  $('#outBtn').textContent = 'Close output window';
  $('#outMsg').textContent = 'Output window open. Drag it to the projector and double-click it for fullscreen. Keys work in either window.';
}
$('#outBtn').addEventListener('click', openOutput);
addEventListener('pagehide', () => { if (outWin && !outWin.closed) outWin.close(); });

/* set list: Next and Previous walk through it in order */
const lookName = id => id.startsWith('look:') ? (PRESETS[+id.slice(5)] || {}).name || 'Look' : (store.presets.find(p => 'preset:' + p.id === id) || {}).name || 'Missing preset';
function renderSet(){
  const el = $('#slList'), sl = cfg.setlist;
  if (!sl.length) { el.innerHTML = '<p class="empty">Empty. Pick a look, then press Add current look. Repeat for each song.</p>'; return; }
  el.innerHTML = sl.map((id, i) => `<div class="pi" data-i="${i}"><span class="pkeys" style="min-width:22px;text-align:right">${i + 1}</span><button class="pname" data-act="go" aria-pressed="${i === cfg.setIdx}">${esc(lookName(id))}</button><button class="mini" data-act="up" aria-label="Move up">↑</button><button class="mini" data-act="down" aria-label="Move down">↓</button><button class="mini" data-act="rm" aria-label="Remove">×</button></div>`).join('');
}
$('#slList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const i = +b.closest('.pi').dataset.i, sl = cfg.setlist, act = b.dataset.act;
  if (act === 'go') { cfg.setIdx = i; fire(sl[i]); }
  else if (act === 'up' && i > 0) { [sl[i - 1], sl[i]] = [sl[i], sl[i - 1]]; if (cfg.setIdx === i) cfg.setIdx--; }
  else if (act === 'down' && i < sl.length - 1) { [sl[i + 1], sl[i]] = [sl[i], sl[i + 1]]; if (cfg.setIdx === i) cfg.setIdx++; }
  else if (act === 'rm') { sl.splice(i, 1); if (cfg.setIdx >= sl.length) cfg.setIdx = sl.length - 1; }
  persist(); renderSet();
});
$('#slAdd').addEventListener('click', () => {
  let id = cfg.look;
  if (!id) { const pid = newId(), name = 'Set look ' + (cfg.setlist.length + 1); store.put({kind:'preset', id:pid, name, created:Date.now(), cfg:currentLook()}); id = cfg.look = 'preset:' + pid; }
  cfg.setlist.push(id); cfg.setIdx = cfg.setlist.length - 1; persist(); renderSet(); paintLooks(); toast('Added ' + lookName(id));
});
$('#slClear').addEventListener('click', () => { cfg.setlist = []; cfg.setIdx = -1; persist(); renderSet(); });

/* a copy of this tool to keep on a USB stick, when it is opened from a website */
if (!window.claude && /^https?:/.test(location.protocol)) $('#dlCopy').hidden = false;
$('#dlCopy').addEventListener('click', async () => {
  try { const r = await fetch(location.href, {cache:'no-store'}); const t = await r.text(); await saveFile('Logo Visualizer offline.html', new Blob([t], {type:'text/html'})); }
  catch(e) { $('#outMsg').textContent = 'Could not make the copy. Use your browser’s Save Page instead.'; }
});
$('#autoDaw').addEventListener('change', e => { cfg.auto.withDaw = e.target.checked; persist(); if (cfg.auto.withDaw && !midi) connectMidi(); });
$('#libTempos').addEventListener('input', e => { cfg.libTempos = e.target.value; persist(); });

/* ui state */
const ui = {
  fill(){
    cfg.lines.forEach((l, i) => { $('#band' + i).value = l.band; $('#fx' + i).value = l.fx; $('#amt' + i).value = l.amt; $('#col' + i).value = l.col; $('#rate' + i).value = l.rate || 'pattern'; $('#sw' + i).style.setProperty('--c', l.col); const lp = $('#lp' + i); if (lp) lp.style.setProperty('--c', l.col); });
    for (const k of ['bgCol','ink','glow','size','sens','grain','bgDim','len','fps','bpm','bgZoom','bgX','bgY']) $('#' + k).value = cfg[k];
    $('#cropL').value = cfg.crop.l; $('#cropR').value = cfg.crop.r; $('#cropT').value = cfg.crop.t; $('#cropB').value = cfg.crop.b;
    $('#outline').checked = cfg.outline; $('#keepCol').checked = !!cfg.keepCol; $('#syncChk').checked = cfg.sync;
    fillMg(); $('#bgFlip').checked = cfg.bgFlip;
    const T = cfg.txt;
    $('#txtTitle').value = T.title; $('#txtSub').value = T.sub; $('#txtFont').value = T.font; $('#txtColor').value = T.color; $('#txtSize').value = T.size; $('#txtY').value = T.y;
    $('#txtAlign').value = T.align; $('#txtLayer').value = T.layer; $('#txtReact').value = T.react; $('#txtBand').value = T.band; $('#txtSpacing').value = T.spacing; $('#txtUpper').checked = T.upper;
    const A = cfg.auto;
    $('#autoEvery').value = A.every; $('#autoPool').value = A.pool; $('#autoColors').value = A.colors; $('#autoDrops').checked = A.drops; $('#autoMangle').checked = A.mangle;
    $('#autoVary').value = A.vary; $('#autoTrans').value = A.trans; $('#autoDropBars').value = A.dropBars; $('#autoMatch').value = A.match; $('#autoLean').value = A.lean; $('#autoShuffle').checked = A.shuffle;
    for (const k of ['chFx','chCol','chGlow','chWarp','chRate']) $('#' + k).checked = A[k];
    $('#autoDaw').checked = A.withDaw; $('#libTempos').value = cfg.libTempos;
    $('#brMode').value = cfg.bgReact.mode; $('#brBand').value = cfg.bgReact.band; $('#brAmt').value = cfg.bgReact.amt;
    A.lock.forEach((v, i) => $('#lock' + i).checked = v);
    if (!$('#autoPool').value) $('#autoPool').value = A.pool = 'all';
    if (!$('#autoColors').value) $('#autoColors').value = A.colors = 'current';
    $('#batchPool').value = cfg.batch; $('#loopBars').value = cfg.loopBars; $('#loopFmt').value = cfg.loopFmt;
    paintLooks(); paintBg(); paintAr(); paintFit();
  },
  sync(){
    $('#play').disabled = !song; $('#play').textContent = playing ? 'Pause' : 'Play';
    const hint = $('#hint');
    if (cfg.src === 'song' && !song) { hint.hidden = false; hint.textContent = 'Load a song, or a video with sound, to make the lines move to it.'; }
    else if (cfg.src === 'live' && !live) { hint.hidden = false; hint.textContent = 'Start live input to react to the room.'; }
    else hint.hidden = true;
    $('#framesBtn').disabled = $('#loopBtn').disabled = $('#batchBtn').disabled = cfg.src === 'live' || (cfg.src === 'song' && !song);
    $('#frameCtl').hidden = !media;
  }
};
bind('batchPool', 'batch'); bind('loopBars', 'loopBars'); bind('loopFmt', 'loopFmt');

/* section rail: one section at a time, so nothing needs a long scroll */
const RAIL = [...document.querySelectorAll('#rail button')];
function showTab(id, sub){
  if (!RAIL.some(b => b.dataset.tab === id)) id = 'looks';
  const secs = [...document.querySelectorAll('#pbody > section')];
  const subs = secs.filter(x => x.dataset.tab === id && x.dataset.sub).map(x => x.dataset.sub);
  let cur = sub || cfg.subs[id];
  if (subs.length && !subs.includes(cur)) cur = subs[0];
  if (subs.length) cfg.subs[id] = cur;
  secs.forEach(x => x.classList.toggle('on', x.dataset.tab === id && (!x.dataset.sub || x.dataset.sub === cur)));
  RAIL.forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === id));
  const ss = $('#subSeg');
  ss.hidden = subs.length < 2;
  ss.innerHTML = subs.length < 2 ? '' : subs.map(n => `<button type="button" data-sub="${esc(n)}" aria-pressed="${n === cur}">${esc(n)}</button>`).join('');
  if (cfg.tab !== id) { $('#pbody').scrollTop = 0; const r = RAIL.find(b => b.dataset.tab === id); if (r && r.scrollIntoView && matchMedia('(max-width:980px)').matches) r.scrollIntoView({block:'nearest', inline:'nearest'}); }
  cfg.tab = id; persist();
}
RAIL.forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
$('#subSeg').addEventListener('click', e => { const b = e.target.closest('button[data-sub]'); if (b) showTab(cfg.tab, b.dataset.sub); });
/* one stroke at a time in Lines */
function renderLinePick(){
  $('#linePick').innerHTML = LINE_NAMES.map((n, i) => `<button type="button" data-i="${i}" aria-pressed="${i === cfg.lineTab}"><span class="sw" id="lp${i}" style="--c:${esc(cfg.lines[i].col)}"></span>${esc(n.split(' ')[0])}</button>`).join('');
  document.querySelectorAll('#lines .ln').forEach(el => el.classList.toggle('cur', +el.dataset.i === cfg.lineTab));
}
$('#linePick').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; cfg.lineTab = +b.dataset.i; renderLinePick(); persist(); });
/* top bar: autopilot, blackout and record are always one click away */
function syncHdr(){
  const on = !!(typeof auto !== 'undefined' && auto.on);
  $('#hAuto').setAttribute('aria-pressed', on); $('#hAutoDot').style.color = on ? '#5fd38d' : '#5b5b63'; $('#hAutoTxt').textContent = on ? 'Autopilot on' : 'Autopilot';
  const dark = fade.target === 0;
  $('#hBlack').setAttribute('aria-pressed', dark); $('#hBlack').textContent = dark ? 'Bring it back' : 'Blackout';
}
$('#hAuto').addEventListener('click', () => $('#autoBtn').click());
$('#hBlack').addEventListener('click', () => blackout());
$('#hRec').addEventListener('click', () => { showTab('export'); $('#recBtn').click(); });

/* hex code field next to every color picker: type #a8d8d6, a8d8d6 or #abc */
const normHex = v => { const m = String(v).trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i); if (!m) return null; const h = m[1].toLowerCase(); return '#' + (h.length === 3 ? h.replace(/./g, c => c + c) : h); };
const VALUE = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function addHex(inp){
  if (inp.dataset.hex) return; inp.dataset.hex = '1';
  const wrap = document.createElement('span'); wrap.className = 'hexpair';
  inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
  const t = document.createElement('input');
  Object.assign(t, {type:'text', className:'hex', maxLength:7, spellcheck:false, autocomplete:'off', placeholder:'#ffffff'});
  t.setAttribute('autocapitalize', 'off'); t.setAttribute('inputmode', 'text');
  const ln = inp.closest('.ln'), lb = inp.closest('label');
  const own = inp.getAttribute('aria-label') || (lb ? lb.textContent.trim() : 'Color');
  const name = ln ? ln.querySelector('b').textContent + ' ' + own.toLowerCase() : own;
  t.setAttribute('aria-label', name + ' hex code'); t.title = 'Type a hex color code, then press Enter';
  wrap.appendChild(t);
  const cur = () => VALUE.get.call(inp);
  const show = () => { if (document.activeElement !== t) { t.value = cur(); t.classList.remove('bad'); } };
  /* code that sets the picker (looks, presets, autopilot, dice) updates the field too */
  Object.defineProperty(inp, 'value', {configurable:true, get(){ return VALUE.get.call(this); }, set(v){ VALUE.set.call(this, v); show(); }});
  inp.addEventListener('input', show);
  const apply = h => { if (h === cur()) return; VALUE.set.call(inp, h); inp.dispatchEvent(new Event('input', {bubbles:true})); inp.dispatchEvent(new Event('change', {bubbles:true})); };
  t.addEventListener('input', () => {
    const raw = t.value.trim().replace(/^#/, ''), h = normHex(t.value);
    t.classList.toggle('bad', raw.length > 0 && !/^[0-9a-f]*$/i.test(raw));
    if (h && raw.length === 6) apply(h); // full codes apply as you type; short ones on Enter
  });
  const commit = () => { const h = normHex(t.value); if (h) apply(h); t.value = cur(); t.classList.remove('bad'); };
  t.addEventListener('change', commit); t.addEventListener('blur', commit);
  t.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); t.select(); }
    else if (e.key === 'Escape') { e.stopPropagation(); t.value = cur(); t.classList.remove('bad'); t.blur(); }
  });
  t.addEventListener('focus', () => t.select());
  show();
}
document.querySelectorAll('input[type=color]').forEach(addHex);

renderLooks();
store.loadLocal(); renderPresets(); renderTrig(); renderSet();
ui.fill(); setSrc(cfg.src);
renderLinePick(); showTab(cfg.tab); syncHdr();
$('#mkCol').value = cfg.mk.col; if (!VIBES[cfg.mk.vibe]) cfg.mk.vibe = 'Chill'; $('#mkVibe').value = cfg.mk.vibe; makeLooks();
store.connect();

$('#file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) /^video\//.test(f.type) ? loadMedia(f) : loadSong(f); });
$('#play').addEventListener('click', () => playing ? pause() : play());
const seekEl = $('#seek');
let scrubbing = false;
seekEl.addEventListener('input', () => { scrubbing = true; if (song) $('#time').textContent = fmt(seekEl.value/1000*song.dur) + ' / ' + fmt(song.dur); });
seekEl.addEventListener('change', () => { scrubbing = false; if (song) seek(seekEl.value/1000*song.dur); });
$('#bpm').addEventListener('input', e => { const v = +e.target.value; if (v >= 40 && v <= 220) { const t = performance.now()/1000, B = (t - beatT0)*cfg.bpm/60; cfg.bpm = v; beatT0 = t - B*60/v; persist(); } });
let taps = [];
function tap(){
  const t = performance.now()/1000;
  if (taps.length && t - taps[taps.length - 1] > 2) taps = [];
  taps.push(t); if (taps.length > 6) taps.shift();
  if (taps.length >= 2) { const bpm = Math.round(60*(taps.length - 1)/(t - taps[0])); if (bpm >= 40 && bpm <= 220) { cfg.bpm = bpm; $('#bpm').value = bpm; persist(); } }
  beatT0 = t;
}
$('#tap').addEventListener('click', tap);
$('#liveBtn').addEventListener('click', () => live ? stopLive() : startLive());

/* drop a song, image, video or presets file anywhere */
function routeFile(f){
  if (/^audio\//.test(f.type) || /\.(mp3|wav|m4a|aac|flac|ogg|opus)$/i.test(f.name)) loadSong(f);
  else if (f.type === 'application/json' || /\.json$/i.test(f.name)) importPresets(f);
  else loadMedia(f);
}
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) routeFile(f); });

/* perform */
async function enterPerf(){
  perf = true; document.body.classList.add('perf');
  try { await stagebox.requestFullscreen?.(); } catch(e) {}
  layout(); pokeUi();
}
function exitPerf(){ perf = false; document.body.classList.remove('perf', 'ui'); if (document.fullscreenElement) document.exitFullscreen().catch(()=>{}); layout(); }
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && perf) exitPerf(); else layout(); });
$('#perfBtn').addEventListener('click', enterPerf); $('#exitBtn').addEventListener('click', exitPerf);
let uiT = 0;
function pokeUi(){ if (!perf) return; document.body.classList.add('ui'); clearTimeout(uiT); uiT = setTimeout(() => document.body.classList.remove('ui'), 2200); }
addEventListener('pointermove', pokeUi);
const normKey = e => e.key.length === 1 ? e.key.toLowerCase() : e.key;
function onKey(e){
  if (learn) {
    if (e.key === 'Escape') { e.preventDefault(); return endLearn(); }
    if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); return assign(learn.id, learn.kind, null); }
    if (learn.kind === 'key') {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = normKey(e);
      if (RESERVED.has(k)) { $('#midiMsg').textContent = 'Space, F, Esc, Tab, Enter and Backspace are kept for the player. Pick another key.'; return; }
      return assign(learn.id, 'key', k);
    }
  }
  if (e.target && e.target.closest && e.target.closest('input,select,textarea') && e.key !== 'Escape') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = normKey(e);
  if (k === ' ') { e.preventDefault(); if (cfg.src === 'song' && song) playing ? pause() : play(); }
  else if (k === 'f') perf ? exitPerf() : enterPerf();
  else if (k === 'Escape') { if (perf) exitPerf(); }
  else {
    const id = findTrig('key', k) || {PageDown:'act:next', PageUp:'act:prev', '.':'act:blackout'}[k];
    if (id) { e.preventDefault(); fire(id); }
  }
}
addEventListener('keydown', onKey);
