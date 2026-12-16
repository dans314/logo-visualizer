# Source

The published `index.html` is built from these files. Edit here, then build.

```
python3 build.py          # writes dist/index.html, dist/Logo Visualizer offline.html, dist/claude-page.html
cp dist/index.html ../index.html
```

`build.py` joins the parts in this order and checks the JavaScript with `node --check` (if Node is installed).

| File | What it holds |
| --- | --- |
| `parts/head.html` | Page head, all CSS, and the markup (top bar, stage, side rail, every section) |
| `parts/phone.html` | The phone camera page (opened from the QR code as `?phone=<id>`) |
| `parts/font.html` | Neue Haas Display Light, embedded (licensed by the owner for this use) |
| `parts/libs.html` | mp4-muxer 5.2.2 and webm-muxer 5.1.4 (both MIT), for MP4 loops and for MP4 / MKV recording in browsers whose recorder can't make them |
| `parts/config.js` | Looks, palettes, effects, warps, fonts, default settings and saving |
| `parts/webgl.js` | WebGL2 setup and the fragment shader that draws the four strokes |
| `parts/analysis.js` | FFT, the six sound bands, beat clock, DAW tracks, per-line state |
| `parts/playback.js` | Song player, song tempo analysis, backgrounds, live input and audio buses |
| `parts/sizing.js` | Stage size and frame ratios |
| `parts/ui.js` | Every control, presets, triggers, MIDI, autopilot, section rail, output window |
| `parts/phonecam.js` | Phone camera over Wi-Fi (PeerJS handshake, QR code) |
| `parts/loop.js` | The animation loop |
| `parts/export.js` | Recording, PNG frames, batch, seamless loops, loop library |
| `parts/tail.js` | `window.__viz`, a handle used by tests |

## The logo

`logo/logo.png` is the original logo. `logo/sdf.py` turns it into `logo/atlas.png` (a 2 × 2 grid of signed distance fields, one per stroke) and `logo/meta.json` (each stroke's centre, direction and length). `build.py` embeds both. The shader decodes a stroke's distance as `(value - 0.5) * 2 * R`, with `R` from `meta.json`.

The way `sdf.py` sorts the logo's shapes into four strokes is written for this logo. Another logo needs its own grouping.
