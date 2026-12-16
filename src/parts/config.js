const ATLAS_SRC = "__ATLAS__";
const META = __META__;
const $ = s => document.querySelector(s);
const TILE = [META.W, META.H];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const DICE = '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><rect x="2.5" y="2.5" width="15" height="15" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="6.8" cy="6.8" r="1.35" fill="currentColor"/><circle cx="13.2" cy="6.8" r="1.35" fill="currentColor"/><circle cx="10" cy="10" r="1.35" fill="currentColor"/><circle cx="6.8" cy="13.2" r="1.35" fill="currentColor"/><circle cx="13.2" cy="13.2" r="1.35" fill="currentColor"/></svg>';

/* ---------- config ---------- */
const BANDS = [
  {id:'kick', name:'Kick', lo:35, hi:120, ref:.14, dec:.20},
  {id:'bass', name:'Bass', lo:120, hi:400, ref:.12, dec:.22},
  {id:'mids', name:'Mids / vocals', lo:400, hi:2000, ref:.12, dec:.18},
  {id:'snare', name:'Snare / claps', lo:1800, hi:5000, ref:.10, dec:.16},
  {id:'hats', name:'Hi-hats / air', lo:6000, hi:16000, ref:.07, dec:.10},
  {id:'mix', name:'Whole mix', lo:35, hi:16000, ref:.12, dec:.18}
];
const BI = Object.fromEntries(BANDS.map((b,i)=>[b.id,i]));
/* DAW tracks: notes and CC on MIDI channel n drive anything set to "chn" */
const TRACKS = Array.from({length:16}, (_, i) => ({id:'ch' + (i + 1), name:'DAW track ' + (i + 1) + ' (MIDI ch ' + (i + 1) + ')'}));
/* live input channel pairs: one Bitwig bus each, through a multichannel loopback device */
const INPAIRS = Array.from({length:8}, (_, i) => ({id:'in' + (i + 1), name:`Live input ch ${i*2 + 1}–${i*2 + 2}`}));
const validBand = id => typeof id === 'string' && (id in BI || /^ch([1-9]|1[0-6])$/.test(id) || /^in[1-8]$/.test(id));
const bandOptions = () => BANDS.map(b => `<option value="${b.id}">${b.name}</option>`).join('') +
  '<optgroup label="Audio buses (live input channels)">' + INPAIRS.map(t => `<option value="${t.id}">${t.name}</option>`).join('') + '</optgroup>' +
  '<optgroup label="DAW tracks over MIDI">' + TRACKS.map(t => `<option value="${t.id}">${t.name}</option>`).join('') + '</optgroup>';
const FX = ['Pulse','Wave','Glitch','Shimmer','Liquid','Echo','Shatter','Neon','Ripple','Pixel','Halftone','Strobe','Dissolve','Hologram','Still'];
const LINE_NAMES = ['Long stroke','Left stroke','Right stroke','Small stroke'];
const PRESETS = [
  {name:'Signature', tip:'Kick pulse, bass wave, snare glitch, hat sparkle', l:[['kick','Pulse',1],['bass','Wave',1],['snare','Glitch',1],['hats','Shimmer',1]]},
  {name:'Liquid', tip:'Melting, warping strokes', l:[['bass','Liquid',1],['kick','Liquid',.9],['mids','Wave',1.1],['hats','Liquid',1.2]]},
  {name:'Glitch', tip:'Sliced, colour-split strokes', l:[['kick','Glitch',1],['snare','Glitch',1.2],['hats','Glitch',.9],['bass','Shatter',1]]},
  {name:'Neon', tip:'Glowing outlines', l:[['kick','Neon',1],['bass','Neon',1],['snare','Neon',1.1],['hats','Neon',1.2]], glow:.6},
  {name:'Shatter', tip:'Strokes crack into flying pieces', l:[['kick','Shatter',1],['snare','Shatter',1.1],['bass','Echo',1],['hats','Shimmer',1.2]]},
  {name:'Echo', tip:'Outline trails', l:[['kick','Echo',1],['bass','Echo',.8],['snare','Echo',1.1],['hats','Echo',1.3]]},
  {name:'Shockwave', tip:'Rings burst outward on hits', l:[['kick','Ripple',1],['bass','Wave',.8],['snare','Ripple',1.1],['hats','Dissolve',.9]]},
  {name:'8-bit', tip:'Pixel mosaic on the beat', l:[['kick','Pixel',1],['bass','Pixel',.8],['snare','Pixel',1.2],['hats','Pixel',1]], glow:.2},
  {name:'Print', tip:'Halftone dots, like a screen print', l:[['kick','Halftone',1],['bass','Halftone',.8],['snare','Halftone',1.1],['hats','Halftone',1.2]], glow:.15, grain:.14},
  {name:'Strobe', tip:'Flashes bright on kicks and snares', l:[['kick','Strobe',1],['bass','Pulse',.8],['snare','Strobe',1.2],['hats','Shimmer',1]], glow:.5},
  {name:'Hologram', tip:'Scanlines and jitter', l:[['kick','Hologram',1],['bass','Hologram',.8],['snare','Glitch',.6],['hats','Hologram',1.2]], glow:.45},
  {name:'Dust', tip:'Strokes crumble into grains', l:[['kick','Dissolve',1],['bass','Dissolve',.8],['snare','Dissolve',1.2],['hats','Shimmer',1.2]]}
].map(p => ({...p, cat:'Classic'}));

/* palettes: four line colours, outline ink, background */
const PALETTES = {
  haint:{name:'Haint blue', c:['#a8d8d6','#cdeeee','#8ec7cb','#e8f6f5'], ink:'#1e3a42', bg:'#11252b'},
  ice:{name:'Ice', c:['#dff4ff','#a9dcf7','#7cc3ee','#ffffff'], ink:'#16324a', bg:'#0b1a2a'},
  ocean:{name:'Ocean', c:['#3fb6d8','#7fd8e8','#2a8fc4','#c8f1f7'], ink:'#0b2638', bg:'#06151f'},
  mint:{name:'Mint', c:['#8ff0c8','#c6f7e2','#5fd6a8','#effff8'], ink:'#11382b', bg:'#0a1f19'},
  denim:{name:'Denim', c:['#7d9ad6','#a9bdea','#5a78bd','#e1e9fb'], ink:'#141f3a', bg:'#0a1022'},
  sunset:{name:'Sunset', c:['#ff8a5b','#ffc46b','#ff5e7e','#ffe3c2'], ink:'#3a1420', bg:'#1f0c14'},
  ember:{name:'Ember', c:['#ff5a1f','#ff9a3c','#ffd36b','#ff3b2e'], ink:'#2a0b06', bg:'#140604'},
  peach:{name:'Peach', c:['#ffc2a8','#ffd9c7','#ffab8f','#fff1e8'], ink:'#4a2a22', bg:'#24140f'},
  gold:{name:'Gold', c:['#ffd166','#f6b94a','#ffe6a6','#fff6dc'], ink:'#3b2a08', bg:'#191104'},
  blossom:{name:'Magnolia', c:['#ffb7d0','#ffd6e5','#f48fb1','#fff4f8'], ink:'#3d1526', bg:'#1f0b14'},
  neonpop:{name:'Neon pop', c:['#ff2bd6','#2bf0ff','#fff02b','#ffffff'], ink:'#1a0420', bg:'#0a0210'},
  acid:{name:'Acid', c:['#c6ff1a','#7dff4d','#f0ff7a','#ffffff'], ink:'#1b2604', bg:'#0b1002'},
  vapor:{name:'Vapor', c:['#ff7ad9','#9a8dff','#7af3ff','#ffd1f3'], ink:'#24123d', bg:'#140b24'},
  cyber:{name:'Cyber', c:['#00f0ff','#ff2a6d','#d1f7ff','#05d9e8'], ink:'#0b0f2a', bg:'#05071a'},
  clay:{name:'Clay', c:['#d9825b','#e8a77f','#c26a46','#f4d3bd'], ink:'#3a1d12', bg:'#1c0f0a'},
  sage:{name:'Sage', c:['#b7cfa4','#d7e6c8','#94b27e','#eef5e6'], ink:'#26331d', bg:'#141b10'},
  desert:{name:'Desert', c:['#e9c46a','#f4a261','#e76f51','#f8e3b5'], ink:'#3a2414', bg:'#1d130b'},
  mono:{name:'Mono', c:['#ffffff','#e6e6e6','#ffffff','#cfcfcf'], ink:'#151515', bg:'#0e0e0e'},
  paper:{name:'Paper', c:['#f3ead7','#e8dcc2','#fbf5e8','#d9cbb0'], ink:'#2a2118', bg:'#16120d'},
  ghost:{name:'Ghost', c:['#e8ecf5','#c9d1e3','#ffffff','#aeb8cf'], ink:'#2a2f3d', bg:'#0f1117'},
  noir:{name:'Noir', c:['#ffffff','#ff3030','#ffffff','#d9d9d9'], ink:'#111111', bg:'#080808'}
};
const CATS = ['Classic','Cool','Warm','Neon','Earth','Mono'];
[
  ['Cool','Haint Blue','haint',[['kick','Liquid',.7],['bass','Wave',.8],['snare','Ripple',.9],['hats','Shimmer',1]],.45],
  ['Cool','Porch Light','haint',[['kick','Pulse',.9],['bass','Echo',.7],['snare','Shimmer',1],['hats','Dissolve',.7]],.55],
  ['Cool','Glacier','ice',[['kick','Shatter',.9],['bass','Pulse',.8],['snare','Glitch',.7],['hats','Shimmer',1.1]],.4],
  ['Cool','Deep Sea','ocean',[['kick','Liquid',1.2],['bass','Liquid',.8],['snare','Ripple',1],['hats','Dissolve',.8]],.4],
  ['Cool','Mint Static','mint',[['kick','Hologram',1],['bass','Wave',.9],['snare','Pixel',1],['hats','Shimmer',1]],.35],
  ['Cool','Night Swim','ocean',[['kick','Ripple',1],['bass','Echo',.9],['snare','Neon',1],['hats','Shimmer',1.2]],.6],
  ['Cool','Frostbite','ice',[['kick','Strobe',.9],['bass','Halftone',.8],['snare','Shatter',1],['hats','Dissolve',1]],.45],
  ['Cool','Tidepool','mint',[['kick','Wave',1],['bass','Liquid',1],['snare','Echo',.8],['hats','Ripple',.9]],.35],
  ['Warm','Sunset Strip','sunset',[['kick','Pulse',1],['bass','Wave',.9],['snare','Echo',1],['hats','Shimmer',1]],.5],
  ['Warm','Ember','ember',[['kick','Dissolve',1],['bass','Pulse',.8],['snare','Shatter',1],['hats','Shimmer',1.3]],.6],
  ['Warm','Peach Fuzz','peach',[['kick','Halftone',1],['bass','Liquid',.7],['snare','Pixel',.8],['hats','Shimmer',.9]],.3],
  ['Warm','Golden Hour','gold',[['kick','Neon',.9],['bass','Wave',.8],['snare','Ripple',1],['hats','Shimmer',1.1]],.7],
  ['Warm','Heatwave','ember',[['kick','Liquid',1.3],['bass','Wave',1.2],['snare','Glitch',.8],['hats','Dissolve',1]],.5],
  ['Warm','Brass Section','gold',[['kick','Pulse',1.1],['bass','Echo',1],['snare','Strobe',.9],['hats','Pixel',.8]],.5],
  ['Warm','Rust Belt','clay',[['kick','Shatter',1],['bass','Halftone',.9],['snare','Glitch',1],['hats','Dissolve',.8]],.3],
  ['Warm','Candlelight','peach',[['kick','Pulse',.6],['bass','Liquid',.6],['snare','Shimmer',.8],['hats','Shimmer',1]],.65],
  ['Neon','Club Kid','neonpop',[['kick','Neon',1],['bass','Pulse',1],['snare','Glitch',1],['hats','Shimmer',1]],.7],
  ['Neon','Acid House','acid',[['kick','Liquid',1.4],['bass','Wave',1.3],['snare','Pixel',1],['hats','Shimmer',1.2]],.5],
  ['Neon','Vaporwave','vapor',[['kick','Hologram',1],['bass','Wave',.9],['snare','Pixel',.9],['hats','Echo',1]],.55],
  ['Neon','Cyberpunk','cyber',[['kick','Glitch',1.2],['bass','Hologram',1],['snare','Shatter',1],['hats','Pixel',1.1]],.5],
  ['Neon','Laser Show','neonpop',[['kick','Neon',1.2],['bass','Echo',1],['snare','Ripple',1.2],['hats','Shimmer',1.2]],.9],
  ['Neon','Rave Tape','acid',[['kick','Strobe',1],['bass','Glitch',1],['snare','Echo',1.1],['hats','Dissolve',1.2]],.6],
  ['Neon','Arcade','cyber',[['kick','Pixel',1.2],['bass','Pixel',1],['snare','Glitch',.8],['hats','Shimmer',1]],.4],
  ['Neon','Synth Pop','vapor',[['kick','Pulse',1],['bass','Ripple',.8],['snare','Neon',1],['hats','Shimmer',1.1]],.6],
  ['Earth','Clay','clay',[['kick','Pulse',.9],['bass','Halftone',1],['snare','Shatter',.8],['hats','Dissolve',.9]],.3],
  ['Earth','Sage','sage',[['kick','Liquid',.8],['bass','Wave',.7],['snare','Echo',.8],['hats','Shimmer',.9]],.35],
  ['Earth','Desert Mirage','desert',[['kick','Wave',1.2],['bass','Liquid',1],['snare','Hologram',.7],['hats','Dissolve',.9]],.4],
  ['Earth','Moss','sage',[['kick','Dissolve',.9],['bass','Pulse',.7],['snare','Halftone',1],['hats','Shimmer',.8]],.3],
  ['Earth','Terracotta','clay',[['kick','Shatter',1],['bass','Echo',.8],['snare','Pulse',1],['hats','Pixel',.7]],.35],
  ['Earth','Dust Bowl','desert',[['kick','Dissolve',1.2],['bass','Dissolve',1],['snare','Glitch',.7],['hats','Shimmer',1.1]],.4],
  ['Earth','Delta Blues','denim',[['kick','Wave',.9],['bass','Echo',1],['snare','Halftone',.9],['hats','Shimmer',.8]],.4],
  ['Earth','Magnolia','blossom',[['kick','Liquid',.7],['bass','Pulse',.7],['snare','Ripple',.8],['hats','Shimmer',1]],.5],
  ['Mono','Chalk','mono',[['kick','Halftone',1],['bass','Dissolve',.7],['snare','Pulse',.8],['hats','Shimmer',.7]],.25,.18],
  ['Mono','Ink Wash','paper',[['kick','Liquid',1],['bass','Echo',.7],['snare','Dissolve',.9],['hats','Halftone',.8]],.2,.16],
  ['Mono','Xerox','mono',[['kick','Halftone',1.2],['bass','Glitch',.8],['snare','Pixel',1],['hats','Dissolve',1]],.15,.2],
  ['Mono','Ghost','ghost',[['kick','Echo',1.2],['bass','Liquid',.8],['snare','Hologram',.8],['hats','Dissolve',1.1]],.55],
  ['Mono','Silver Screen','mono',[['kick','Strobe',.8],['bass','Hologram',.9],['snare','Shatter',.9],['hats','Shimmer',1]],.5],
  ['Mono','Newsprint','paper',[['kick','Halftone',1],['bass','Halftone',.7],['snare','Glitch',.7],['hats','Pixel',.8]],.15,.22],
  ['Mono','Blackout','noir',[['kick','Strobe',1],['bass','Shatter',.9],['snare','Glitch',1],['hats','Shimmer',1]],.45],
  ['Mono','Minimal','mono',[['kick','Pulse',.6],['bass','Wave',.5],['snare','Echo',.6],['hats','Shimmer',.6]],.25]
].forEach(([cat, name, pal, l, glow, grain]) => PRESETS.push({name, cat, pal, l, glow, grain,
  tip:PALETTES[pal].name + ' palette · ' + [...new Set(l.map(x => x[1]))].join(', ')}));
const ASPECT = {'9:16':[1080,1920],'1:1':[1080,1080],'4:5':[1080,1350],'16:9':[1920,1080]};
const BGS = {transparent:[0,0,0,0], black:[0,0,0,1], white:[1,1,1,1], green:[0,177/255,64/255,1]};
/* beat clock rates per line, in beats (d) with optional offset (o, fraction of the division) */
const RATES = [
  {id:'pattern', name:'Pattern (kick, snare, hats)'},
  {id:'8', name:'2 bars', d:8}, {id:'4', name:'1 bar', d:4}, {id:'2', name:'1/2', d:2},
  {id:'1', name:'1/4 (every beat)', d:1}, {id:'1o', name:'1/4 off-beat', d:1, o:.5},
  {id:'.5', name:'1/8', d:.5}, {id:'.5o', name:'1/8 off-beat', d:.5, o:.5}, {id:'.25', name:'1/16', d:.25},
  {id:'t4', name:'1/4 triplet', d:2/3}, {id:'t8', name:'1/8 triplet', d:1/3}, {id:'d8', name:'Dotted 1/8', d:.75}
];
const RI = Object.fromEntries(RATES.map(r => [r.id, r]));
const MANGLES = ['Off','Twist','Kaleidoscope','Melt','Mirror','Squash','Flag wave','Explode','Tile','Liquify','Fuse','Displace'];
const FONTS = [
  ...(window.__HAS_NHD ? [{name:'Neue Haas Display', w:300}] : []),
  {name:'Bebas Neue', w:400}, {name:'Anton', w:400}, {name:'Archivo', w:800}, {name:'Space Grotesk', w:700},
  {name:'Playfair Display', w:700}, {name:'Permanent Marker', w:400}, {name:'Monoton', w:400}, {name:'Rubik Mono One', w:400}
];
const LOOK_KEYS = ['lines','bg','bgCol','outline','ink','glow','size','grain','sens','bgDim','mangle','mangle2','bgWarp','bgReact'];
const MG_DEFAULT = {mode:'Off', amt:.7, band:'bass', speed:1, size:1, angle:0, cx:0, cy:0, pieces:0, punch:.5, rate:'pattern'};
const cleanMg = (m, d) => ({mode:MANGLES.includes(m.mode) ? m.mode : d.mode, amt:num(m.amt, 0, 1.5, d.amt), band:validBand(m.band) ? m.band : d.band,
  speed:num(m.speed, 0, 3, 1), size:num(m.size, .25, 4, 1), angle:num(m.angle, -180, 180, 0), cx:num(m.cx, -.5, .5, 0), cy:num(m.cy, -.5, .5, 0),
  pieces:Math.round(num(m.pieces, 0, 12, 0)), punch:num(m.punch, 0, 1, .5), rate:m.rate in RI ? m.rate : 'pattern'});
const HEX = /^#[0-9a-f]{6}$/i;
const num = (v, lo, hi, d) => { v = +v; return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
function cleanLook(c){
  const o = {};
  if (Array.isArray(c.lines) && c.lines.length === 4) o.lines = c.lines.map(l => ({
    band: l && validBand(l.band) ? l.band : 'kick', fx: l && FX.includes(l.fx) ? l.fx : 'Pulse',
    amt: num(l && l.amt, 0, 2, 1), col: l && HEX.test(l.col) ? l.col : '#ffffff', rate: l && l.rate in RI ? l.rate : 'pattern'}));
  if (c.mangle && typeof c.mangle === 'object') o.mangle = cleanMg(c.mangle, MG_DEFAULT);
  if (c.mangle2 && typeof c.mangle2 === 'object') o.mangle2 = cleanMg(c.mangle2, {...MG_DEFAULT, band:'kick'});
  if (c.bgWarp != null) o.bgWarp = num(c.bgWarp, 0, 1, 0);
  if (c.bgReact && typeof c.bgReact === 'object') o.bgReact = {mode:['none','pulse','flash','shake','both'].includes(c.bgReact.mode) ? c.bgReact.mode : 'none', band:validBand(c.bgReact.band) ? c.bgReact.band : 'kick', amt:num(c.bgReact.amt, 0, 1.5, .6)};
  if (['transparent','black','white','green','custom','media'].includes(c.bg)) o.bg = c.bg;
  if (HEX.test(c.bgCol)) o.bgCol = c.bgCol;
  if (HEX.test(c.ink)) o.ink = c.ink;
  if (typeof c.outline === 'boolean') o.outline = c.outline;
  if (c.glow != null) o.glow = num(c.glow, 0, 1.5, .35);
  if (c.size != null) o.size = num(c.size, .5, 1.4, 1);
  if (c.grain != null) o.grain = num(c.grain, 0, .3, .07);
  if (c.sens != null) o.sens = num(c.sens, 0, 1, .5);
  if (c.bgDim != null) o.bgDim = num(c.bgDim, 0, .85, .25);
  return o;
}

const DEFAULT = {src:'beat', look:'look:0', lines:PRESETS[0].l.map(([band,fx,amt])=>({band,fx,amt,col:'#ffffff',rate:'pattern'})),
  bg:'transparent', bgCol:'#1a1030', outline:true, ink:'#151515', glow:.35, size:1, grain:.07, sens:.5, bgDim:.25, keepCol:false,
  mangle:{...MG_DEFAULT}, mangle2:{...MG_DEFAULT, band:'kick'}, bgWarp:0, bgFlip:false, bgReact:{mode:'none', band:'kick', amt:.6},
  setlist:[], setIdx:-1, libTempos:'120, 124, 128',
  bgFit:'cover', bgZoom:1, bgX:0, bgY:0, crop:{l:0, r:0, t:0, b:0},
  txt:{title:'', sub:'', font:window.__HAS_NHD ? 'Neue Haas Display' : 'Bebas Neue', size:9, color:'#ffffff', y:86, align:'center', layer:'front', react:'pulse', band:'kick', amt:1, upper:true, spacing:4},
  auto:{every:'8', drops:true, pool:'all', colors:'current', mangle:true, vary:'steady', match:.7, lean:0, chFx:true, chCol:true, chWarp:false, chRate:false, chGlow:true, lock:[false,false,false,false], shuffle:true, trans:'cut', dropBars:'8', picks:[], withDaw:false},
  mk:{col:'#a8d8d6', vibe:'Chill'},
  sync:false, lookCat:'Classic', batch:'cat', loopBars:'4', loopFmt:'video',
  ar:'9:16', len:'15', fps:'30', bpm:124, tab:'looks', subs:{}, lineTab:0, recFmt:'mp4'};
let cfg = structuredClone(DEFAULT);
try {
  const s = JSON.parse(localStorage.getItem('logoviz.v1') || 'null');
  if (s && typeof s === 'object') {
    Object.assign(cfg, cleanLook(s));
    if (['song','beat'].includes(s.src)) cfg.src = s.src;
    if (typeof s.look === 'string' || s.look === null) cfg.look = s.look;
    else if (typeof s.preset === 'number') cfg.look = s.preset >= 0 ? 'look:' + s.preset : null;
    if (s.ar in ASPECT) cfg.ar = s.ar;
    if (['15','30','60','full'].includes(s.len)) cfg.len = s.len;
    if (['30','60'].includes(s.fps)) cfg.fps = s.fps;
    cfg.bpm = num(s.bpm, 40, 220, 124); cfg.keepCol = !!s.keepCol; cfg.sync = !!s.sync;
    if (['cover','contain'].includes(s.bgFit)) cfg.bgFit = s.bgFit;
    cfg.bgZoom = num(s.bgZoom, .25, 5, 1); cfg.bgX = num(s.bgX, -1.5, 1.5, 0); cfg.bgY = num(s.bgY, -1.5, 1.5, 0);
    if (s.crop && typeof s.crop === 'object') for (const k of ['l','r','t','b']) cfg.crop[k] = num(s.crop[k], 0, 45, 0);
    if (s.txt && typeof s.txt === 'object') {
      const t = s.txt, d = cfg.txt;
      if (typeof t.title === 'string') d.title = t.title.slice(0, 80);
      if (typeof t.sub === 'string') d.sub = t.sub.slice(0, 80);
      if (FONTS.some(f => f.name === t.font)) d.font = t.font;
      if (HEX.test(t.color)) d.color = t.color;
      d.size = num(t.size, 2, 20, 9); d.y = num(t.y, 3, 97, 86); d.amt = num(t.amt, 0, 2, 1); d.spacing = num(t.spacing, -5, 40, 4);
      if (['left','center','right'].includes(t.align)) d.align = t.align;
      if (['front','behind'].includes(t.layer)) d.layer = t.layer;
      if (['none','pulse','glow','shake','flicker'].includes(t.react)) d.react = t.react;
      if (validBand(t.band)) d.band = t.band;
      if (typeof t.upper === 'boolean') d.upper = t.upper;
    }
    if (s.auto && typeof s.auto === 'object') {
      const a = s.auto, d = cfg.auto;
      if (['4','8','16','32'].includes(a.every)) d.every = a.every;
      if (typeof a.drops === 'boolean') d.drops = a.drops;
      if (typeof a.mangle === 'boolean') d.mangle = a.mangle;
      if (['1','2','4','8','16','32'].includes(a.every)) d.every = a.every;
      if (['steady','loose'].includes(a.vary)) d.vary = a.vary;
      d.match = num(a.match, 0, 1, .7); d.lean = num(a.lean, -.5, .5, 0);
      for (const k of ['chFx','chCol','chWarp','chRate','chGlow','shuffle']) if (typeof a[k] === 'boolean') d[k] = a[k];
      if (Array.isArray(a.lock) && a.lock.length === 4) d.lock = a.lock.map(Boolean);
      if (['cut','beat','bar'].includes(a.trans)) d.trans = a.trans;
      if (['4','8','16'].includes(a.dropBars)) d.dropBars = a.dropBars;
      if (Array.isArray(a.picks)) d.picks = a.picks.filter(x => typeof x === 'string').slice(0, 200);
      if (typeof a.withDaw === 'boolean') d.withDaw = a.withDaw;
      if (typeof a.pool === 'string') d.pool = a.pool;
      if (typeof a.colors === 'string') d.colors = a.colors;
    }
    if (CATS.includes(s.lookCat)) cfg.lookCat = s.lookCat;
    cfg.bgFlip = !!s.bgFlip;
    if (Array.isArray(s.setlist)) cfg.setlist = s.setlist.filter(x => typeof x === 'string' && /^(look:\d+|preset:[\w-]+)$/.test(x)).slice(0, 100);
    cfg.setIdx = Math.round(num(s.setIdx, -1, 99, -1));
    if (typeof s.libTempos === 'string') cfg.libTempos = s.libTempos.slice(0, 60);
    if (s.mk && typeof s.mk === 'object') { if (HEX.test(s.mk.col)) cfg.mk.col = s.mk.col; if (typeof s.mk.vibe === 'string') cfg.mk.vibe = s.mk.vibe; }
    if (['cat','mine'].includes(s.batch)) cfg.batch = s.batch;
    if (['1','2','4','8'].includes(s.loopBars)) cfg.loopBars = s.loopBars;
    if (['video','png'].includes(s.loopFmt)) cfg.loopFmt = s.loopFmt;
    if (['mp4','mkv','both'].includes(s.recFmt)) cfg.recFmt = s.recFmt;
    if (typeof s.tab === 'string' && /^[a-z]{2,10}$/.test(s.tab)) cfg.tab = s.tab;
    if (s.subs && typeof s.subs === 'object') for (const [k, v] of Object.entries(s.subs)) if (/^[a-z]{2,10}$/.test(k) && typeof v === 'string' && v.length < 40) cfg.subs[k] = v;
    cfg.lineTab = Math.round(num(s.lineTab, 0, 3, 0));
  }
} catch(e) {}
if (cfg.bg === 'media') cfg.bg = 'transparent';
let saveT = 0;
const persist = () => { clearTimeout(saveT); saveT = setTimeout(()=>{ try{ localStorage.setItem('logoviz.v1', JSON.stringify(cfg)); }catch(e){} }, 300); };
