"""Builds the visualizer from the parts in this folder.
   python3 build.py   ->  dist/index.html (the GitHub Pages site), dist/Logo Visualizer offline.html, dist/claude-page.html
   Copy dist/index.html to the repo root to publish it."""
import base64, json, os, re, subprocess, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
V = os.path.join(HERE, 'parts') + os.sep
DIST = os.path.join(HERE, 'dist'); os.makedirs(DIST, exist_ok=True)
r = lambda f: open(V + f).read()
order = ['config.js', 'webgl.js', 'analysis.js', 'playback.js', 'sizing.js', 'ui.js', 'phonecam.js', 'loop.js', 'export.js', 'tail.js']
script = '<script>\nif (!window.__PHONE) {\n' + '\n'.join(r(f) for f in order) + '\n}\n</script>\n'
b64 = base64.b64encode(open(os.path.join(HERE, 'logo', 'atlas.png'),'rb').read()).decode()
meta = json.load(open(os.path.join(HERE, 'logo', 'meta.json')))
for l in meta['lines']:
    l['c'] = [round(v,5) for v in l['c']]; l['ax'] = [round(v,5) for v in l['ax']]; l['t0'] = round(l['t0'],1); l['t1'] = round(l['t1'],1)
    l.pop('bbox', None); l.pop('area', None)
def page(with_font, site=False):
    head = r('head.html')
    if site:
        a = '<link rel="artifact-thumbnail" href="thumb.png">\n'
        head = head.replace(a, '<meta name="description" content="An audio-reactive logo visualizer: four strokes that move to the music, with 52 looks, autopilot, MIDI and DAW sync, text and video exports.">\n'
            '<meta property="og:title" content="Logo beat visualizer">\n<meta property="og:description" content="Four strokes that move to the music. Looks, autopilot, MIDI and DAW sync, text and exports.">\n'
            '<meta property="og:type" content="website">\n<meta property="og:url" content="https://dans314.github.io/logo-visualizer/">\n'
            '<meta property="og:image" content="https://dans314.github.io/logo-visualizer/thumb.png">\n<meta name="twitter:card" content="summary_large_image">\n<link rel="icon" href="thumb.png">\n')
    p = head + '\n' + r('phone.html') + (r('font.html') if with_font else '') + r('libs.html') + script
    return p.replace('__ATLAS__', 'data:image/png;base64,' + b64).replace('__META__', json.dumps(meta, separators=(',',':')))
wrap = lambda s: '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>' + s + '</body></html>'
art = page(True)
open(os.path.join(DIST, 'claude-page.html'), 'w').write(art)
open(os.path.join(DIST, 'Logo Visualizer offline.html'), 'w').write(wrap(art))
open(os.path.join(DIST, 'index.html'), 'w').write(wrap(page(True, site=True)))
m = re.search(r'<script>\nif \(!window\.__PHONE\) \{(.*)\}\n</script>\n$', art, re.S)
open(os.path.join(tempfile.gettempdir(), 'lv-chk.js'), 'w').write('{' + m.group(1).replace('__META__', '{}') + '}')
res = subprocess.run(['node', '--check', os.path.join(tempfile.gettempdir(), 'lv-chk.js')], capture_output=True, text=True)
print(len(art), 'syntax ok' if res.returncode == 0 else res.stderr[:2000])
ph = re.search(r'<script>(.*?)</script>', r('phone.html'), re.S).group(1)
open(os.path.join(tempfile.gettempdir(), 'lv-chk2.js'), 'w').write(ph)
res2 = subprocess.run(['node', '--check', os.path.join(tempfile.gettempdir(), 'lv-chk2.js')], capture_output=True, text=True)
print('phone page', 'syntax ok' if res2.returncode == 0 else res2.stderr[:2000])
