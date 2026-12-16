/* ---------- canvas sizing ---------- */
const stage = $('#stage'), stagebox = $('#stagebox');
let fixedSize = null;
let outSize = null;   // size of the separate output window, when it is open
function layout(){
  const [aw, ah] = outSize || ASPECT[cfg.ar];
  if (perf) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    stage.style.width = stage.style.height = '';
    if (!fixedSize) { cv.width = Math.round(innerWidth*dpr); cv.height = Math.round(innerHeight*dpr); }
    return;
  }
  const desk = matchMedia('(min-width:981px)').matches;
  const bw = stagebox.clientWidth, bh = desk ? Math.max(200, stagebox.clientHeight) : Math.max(340, innerHeight*.72);
  const s = Math.min(bw/aw, bh/ah);
  const w = Math.floor(aw*s), h = Math.floor(ah*s);
  stage.style.width = w + 'px'; stage.style.height = h + 'px';
  if (!fixedSize) {
    if (outSize) { cv.width = outSize[0]; cv.height = outSize[1]; }
    else { const dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.min(aw, Math.round(w*dpr)); cv.height = Math.min(ah, Math.round(h*dpr)); }
  }
}
const ro = new ResizeObserver(layout); ro.observe(stagebox);
addEventListener('resize', layout);
function setFixed(sz){ fixedSize = sz; if (sz) { cv.width = sz[0]; cv.height = sz[1]; } layout(); }

