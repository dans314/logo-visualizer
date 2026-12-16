# Logo beat visualizer

An audio-reactive version of the logo. Each of the four strokes reacts to its own part of the music.

**Open it:** https://dans314.github.io/logo-visualizer/

## What it does

- 52 looks across six palette families, plus your own saved presets
- Song, beat clock, live input (mic or audio interface), or a video's own sound
- Per-line beat clock rates, whole-logo "Mangle" warps, and a text layer
- Autopilot that changes looks on bar lines and drops while keeping one color palette
- Key and MIDI triggers, and DAW sync over MIDI clock (for example from Bitwig)
- Exports: video with audio, transparent video (Chrome), PNG frames, stills, batches and seamless loops
- Live camera or captured screen/tab as the background, and a look maker that builds looks from one color and a vibe
- Two stacked Mangle warps that can bend the background too

## Good to know

- Use Chrome or Edge for live input, MIDI and DAW sync. The browser asks for permission the first time.
- Presets are saved in the browser you use. Use Export presets and Import presets to move them.
- Everything runs in the browser. Songs and videos you load stay on your computer.

## Updating

Replace `index.html` with a newer version. The link stays the same.

Includes [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) by Vanilagy (MIT License).
