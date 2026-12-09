# NEKOSTAGE

A cartoon 5-piece band on a 3D stage that plays along to your song. Load a mix or separate stems, and the band, camera, lights and crowd follow the music. Edit everything on a video-editor-style timeline and export to MP4 (16:9 or 9:16 Shorts).

by **nekonotpoi** · free and open source (MIT)

![NEKOSTAGE](docs/screenshot.jpg)

## Download (Windows)

Grab `NEKOSTAGE-windows.zip` from the [Releases](../../releases) page, extract it, and double-click `nekostage.exe`. Your browser opens the app. ffmpeg is already included for video export.

## Features

- **Band:** RIKU (drums), KAI (guitar), MIRA (bass), SORA (keys), NEKO (vocals). Each member only moves while their instrument is playing.
- **Two input modes:** AUTO (one mixed file) or STEMS (one file per member, more accurate).
- **Automatic beat detection:** kick, snare, hi-hat, crash, tempo, and each member's playing sections.
- **Timeline editor:** drum hits, member regions, camera clips with per-clip transitions, light colours, confetti, strobe, smoke, crowd energy curve. Snap, zoom, undo.
- **MIDI import:** drag in a .mid from FL Studio or any DAW. General MIDI drums map to RIKU, other tracks become playing sections.
- **Stages:** Festival, Club, Idol Arena, each with its own crowd and light palette.
- **Customisation:** 7 outfits per member, several instrument styles, and an importer that cuts your own green-screen sheets (faces, outfits, guitars, crowd) into assets.
- **Export:** MP4 via ffmpeg, full song or a time range, 16:9 or 9:16.
- **Projects screen:** every project autosaves to `projects/` with a stage thumbnail. Start from the demo band (already synced to the beat), one song, or stems matched to members by file name. Drop audio or a project `.json` onto the window to start. Rename, duplicate or delete (deleted projects move to `projects/trash`).

## How it is built

| Part | What it is | Edit without compiling? |
|---|---|---|
| `backend/` | Rust engine (`nekostage.exe`): local web server, file uploads, project library (save, list, rename, duplicate, trash), ffmpeg export | No, run `BUILD.bat` |
| `web/` | The whole app UI: Three.js stage, timeline, analyzer, importer, MIDI | Yes, edit and refresh the browser |
| `web/assets/` | Character, instrument, crowd and stage images | Yes, swap PNGs |
| `tools/` | Python scripts that slice green-screen sheets into assets and build the template | Optional |

## Build from source

1. Install Rust from https://rustup.rs (accept the Visual Studio Build Tools prompt).
2. Run `BUILD.bat`. It produces `nekostage.exe` next to it.
3. Put `ffmpeg.exe` next to `nekostage.exe` (or have it on PATH) for video export.

Every push to `main` also builds on GitHub Actions. It also publishes a release zip named after the version in `backend/Cargo.toml`.

## Contributing

Issues and pull requests are welcome. Most changes only touch `web/`, so you can try them by running the exe and refreshing the browser.

## Credits

- Code and character art: nekonotpoi
- Demo song in `web/demo/`: nekonotpoi, included for the default template only
- [three.js](https://threejs.org) (MIT), [ffmpeg](https://ffmpeg.org) (GPL, bundled as a separate program in releases)

---

## Bahasa Indonesia

Band kartun 5 orang di panggung 3D yang gerak ngikutin lagu kamu. Download `NEKOSTAGE-windows.zip` dari halaman **Releases**, extract, lalu double-click `nekostage.exe`. Panduan lengkap ada di [README.txt](README.txt).
