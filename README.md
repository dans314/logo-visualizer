# Logo beat visualizer

An audio-reactive version of the logo. Each of the four strokes reacts to its own part of the music.

**Open it:** https://dans314.github.io/logo-visualizer/

## What it does

- Controls grouped on a side rail (Looks, Lines, Warp, Background, Text, Autopilot, Keys and MIDI, Export, Perform), one section at a time, with Autopilot, Blackout and Record always in the top bar
- 52 looks across six palette families, plus your own saved presets
- Song, beat clock, live input (mic or audio interface), or a video's own sound
- Per-line beat clock rates, whole-logo "Mangle" warps, and a text layer
- Autopilot that changes looks on bar lines and drops while keeping one color palette
- Key and MIDI triggers, and DAW sync over MIDI clock (for example from Bitwig)
- Exports: video with audio, transparent video (Chrome), PNG frames, stills, batches and seamless loops
- Live camera or captured screen/tab as the background, and a look maker that builds looks from one color and a vibe
- Two stacked Mangle warps that can bend the background too
- Live-show tools: set list with clicker support (Page Up/Page Down), blackout, a second output window for a projector, MIDI knob mapping, and autopilot that starts and stops with your DAW
- Per-part reactions to separate DAW tracks: over MIDI (one MIDI channel per track) or over audio (each stereo pair of a multichannel loopback device such as BlackHole 16ch is its own bus)
- A loop library export: your presets at several tempos, as seamless MP4 loops in one zip
- Your phone as a wireless camera: scan the QR code under Style, tap Start camera, and the phone's camera becomes the background. The video goes straight from phone to computer over WebRTC; the free PeerJS service only introduces the two devices.

## Good to know

- Use Chrome or Edge for live input, MIDI, DAW sync and the output window. The browser asks for permission the first time.
- The **Get offline copy** button saves the whole tool as one HTML file that works without internet (except the Google fonts).
- Presets are saved in the browser you use. Use Export presets and Import presets to move them.
- Everything runs in the browser. Songs and videos you load stay on your computer.

## Updating

Replace `index.html` with a newer version. The link stays the same.

The text layer includes Neue Haas Display Light by Commercial Type, used under the owner's license.

Loads [PeerJS](https://github.com/peers/peerjs) (MIT) and [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) from jsDelivr when you use the phone camera.

Includes [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) and [webm-muxer](https://github.com/Vanilagy/webm-muxer) by Vanilagy (MIT License).
