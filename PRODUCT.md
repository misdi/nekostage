# Product

## Register

product

## Users

Musicians, bedroom producers and content creators (many of them Indonesian; the UI copy is English) who want a music video for a song they made: a YouTube upload or a 9:16 Short. They run `nekostage.exe` on a Windows PC, the app opens in their browser, and they work in sessions of a few minutes to an hour: load a song or stems, let the beat detection fill the timeline, adjust camera, lights and outfits, then export an MP4. Many are not video editors and have never used a timeline before.

## Product Purpose

NEKOSTAGE turns a song into a video of a cartoon 5-piece band playing it on a 3D stage. The engine does the hard part (beat detection, camera direction), the timeline lets people fix what it got wrong. Success is a finished MP4 the creator is proud to post, made without reading a manual, and coming back to the same project later to make another cut.

## Brand Personality

Studio + playful. The working surfaces are calm and precise like a video editor (dark, dense, nothing shouting while you edit). The band's cartoon energy shows up where it helps: project thumbnails, starters, empty states, the moment a project is created. Voice is casual, plain English, short and direct ("Add a song first", not "Please select an audio file to continue").

## Anti-references

- Generic SaaS dashboards: hero metrics, identical icon-card grids, gradient text.
- Game launchers that bury the work under artwork and animation.
- Browser `prompt()` / `alert()` boxes for anything a user does more than once.
- Losing work: any flow where closing the tab or switching project silently discards changes.

## Design Principles

1. **The work is always safe.** Projects save themselves; status is visible; deleting goes to a trash folder first.
2. **Start in one step.** A new project is one choice away (demo band, one song, stems, or just drop a file), with sensible defaults for everything else.
3. **Show the stage, not settings.** Thumbnails, stage previews and the band itself explain options better than labels.
4. **Editor stays quiet.** Color and motion are for state and feedback in the editor; personality lives at the edges (home, starters, empty states).
5. **Plain English.** Every label says what happens, in the words a musician uses. Keep sentences short and avoid idioms, since many users read English as a second language.

## Accessibility & Inclusion

WCAG 2.2 AA contrast for text and controls on the dark theme. Full keyboard use for the projects screen and dialogs (Tab, Enter, Esc). Respect `prefers-reduced-motion`. Never use color alone for state (save status pairs a dot with text).
