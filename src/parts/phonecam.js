/* ---------- phone camera over Wi-Fi ----------
   The phone opens a link from a QR code and streams its camera here over WebRTC.
   PeerJS's free service only introduces the two devices; the video goes phone -> computer. */
const PEER_URLS = ['https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', 'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'];
const QR_URLS = ['https://cdn.jsdelivr.net/npm/qrcode-generator@2.0.4/dist/qrcode.js', 'https://unpkg.com/qrcode-generator@2.0.4/dist/qrcode.js'];
const SITE_URL = 'https://dans314.github.io/logo-visualizer/';
const PH_ID = /^logoviz-[a-z0-9]{8,24}$/;
const loadJs = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => { s.remove(); rej(new Error(src)); }; document.head.appendChild(s); });
async function needLib(ok, urls){ if (ok()) return true; for (const u of urls) { try { await loadJs(u); if (ok()) return true; } catch(e) {} } return false; }
const isHosted = () => !!window.claude || /claude/i.test(location.hostname);
const phone = {peer:null, call:null, id:'', link:''};
function phoneId(fresh){
  let id = '';
  if (!fresh) try { id = localStorage.getItem('logoviz.phoneId') || ''; } catch(e) {}
  if (!PH_ID.test(id)) {
    const a = new Uint8Array(12); crypto.getRandomValues(a);
    id = 'logoviz-' + Array.from(a, b => (b % 36).toString(36)).join('');
    try { localStorage.setItem('logoviz.phoneId', id); } catch(e) {}
  }
  return id;
}
/* the phone page is this same tool; from the offline copy or the Claude page, use the GitHub site */
const phoneBase = () => /^https?:$/.test(location.protocol) && !isHosted() ? location.origin + location.pathname : SITE_URL;
const phoneSay = t => { $('#phoneMsg').textContent = t; };
const blockedPhone = () => 'The phone link is blocked on this hosted page. Open your GitHub link or the offline copy in Chrome.';
function drawQr(text){
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(), m = 3, sc = Math.max(2, Math.floor(300 / (n + m*2))), cv = document.createElement('canvas');
  cv.width = cv.height = (n + m*2) * sc;
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + m)*sc, (r + m)*sc, sc, sc);
  $('#phoneQr').replaceChildren(cv);
}
function stopPhone(){
  if (phone.call) { const c = phone.call; phone.call = null; try { c.close(); } catch(e) {} }
  if (phone.peer) { const p = phone.peer; phone.peer = null; try { p.destroy(); } catch(e) {} }
}
async function startPhone(fresh){
  $('#phoneBox').hidden = false;
  if (!fresh && phone.peer && !phone.peer.destroyed) return;
  phoneSay('Getting a link ready…');
  $('#phoneQr').replaceChildren(); $('#phoneLink').value = ''; phone.link = '';
  const ok = await needLib(() => typeof window.Peer === 'function', PEER_URLS) && await needLib(() => typeof window.qrcode === 'function', QR_URLS);
  if (!ok) { phoneSay(isHosted() ? blockedPhone() : 'Could not load the phone link. Check your internet connection and try again.'); return; }
  stopPhone();
  let peer;
  try { peer = new window.Peer(phoneId(fresh), Object.assign({debug:0}, window.__PEER_OPTS || {})); }
  catch(e) { phoneSay(isHosted() ? blockedPhone() : 'This browser cannot receive a phone camera. Use Chrome or Edge.'); return; }
  phone.peer = peer; phone.id = peer.id || phoneId(false);
  const link = phoneBase() + '?phone=' + phone.id;
  /* show the code only once this page can really receive the phone */
  const slow = setTimeout(() => { if (phone.peer === peer && !peer.open) phoneSay(isHosted() ? blockedPhone() : 'Cannot reach the link service yet. Check your internet connection; it keeps trying.'); }, 10000);
  peer.on('open', () => {
    if (phone.peer !== peer) return;
    clearTimeout(slow);
    if (!phone.link) { phone.link = link; $('#phoneLink').value = link; drawQr(link); }
    if (!phone.call) phoneSay('Scan the code with your phone camera, then tap Start camera on the phone.');
  });
  peer.on('call', call => {
    if (phone.peer !== peer) { call.close(); return; }
    if (phone.call) { const old = phone.call; phone.call = null; old.close(); }
    phone.call = call; phoneSay('Phone found. Connecting the video…');
    call.answer(); // receive only: nothing is sent back to the phone
    call.on('stream', s => {
      if (phone.call !== call || (media && media.stream === s)) return;
      useLiveStream(s, 'Phone camera', {keep:true}).then(() => {
        if (!media || media.stream !== s) return;
        media.close = () => { if (phone.call === call) { phone.call = null; call.close(); phoneSay('Phone camera removed. Tap Reconnect on the phone to bring it back.'); } };
        phoneSay('Your phone camera is live behind the logo.');
      });
    });
    call.on('close', () => { if (phone.call === call) { phone.call = null; phoneSay('Phone disconnected. Tap Reconnect on the phone, or scan the code again.'); } });
    /* notice a phone that walked away or locked: the connection drops, then fails */
    let was = '';
    const watch = setInterval(() => {
      if (phone.call !== call) return clearInterval(watch);
      const pc = call.peerConnection, st = pc ? pc.connectionState || pc.iceConnectionState : '';
      if (st === was) return; was = st;
      if (st === 'disconnected') phoneSay('Phone connection dropped. Waiting for it to come back…');
      else if (st === 'connected' && media && media.name === 'Phone camera') phoneSay('Your phone camera is live behind the logo.');
      else if (st === 'failed' || st === 'closed') { clearInterval(watch); phone.call = null; try { call.close(); } catch(e) {} phoneSay('Phone disconnected. Tap Reconnect on the phone, or scan the code again.'); }
    }, 500);
    call.on('error', () => {});
  });
  /* keep the link alive if the introduction service drops; a running video is not affected */
  peer.on('disconnected', () => setTimeout(() => { if (phone.peer === peer && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch(e) {} }, 1500));
  peer.on('error', e => {
    if (phone.peer !== peer) return;
    const t = e && e.type;
    if (t === 'unavailable-id') phoneSay('This link is already open in another tab or window. Close that one, or click New link.');
    else if (t === 'browser-incompatible') phoneSay('This browser cannot receive a phone camera. Use Chrome or Edge.');
    else if (/network|server-error|socket/.test(t || '')) phoneSay(isHosted() ? blockedPhone() : 'Cannot reach the link service right now. Check your internet connection; it keeps trying.');
  });
}
$('#phoneBtn').addEventListener('click', () => startPhone(false));
$('#phoneNew').addEventListener('click', () => startPhone(true));
$('#phoneStop').addEventListener('click', () => {
  stopPhone(); $('#phoneBox').hidden = true;
  if (media && media.name === 'Phone camera') clearMedia(false);
});
$('#phoneCopy').addEventListener('click', async () => {
  if (!phone.link) return;
  try { await navigator.clipboard.writeText(phone.link); toast('Link copied'); }
  catch(e) { const i = $('#phoneLink'); i.focus(); i.select(); toast('Press Ctrl+C or Cmd+C to copy'); }
});
