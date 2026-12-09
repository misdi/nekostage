NEKOSTAGE 0.5 - cartoon band visualizer
by nekonotpoi

WHAT IT IS
  A 5-piece cartoon band (RIKU drums, KAI guitar, MIRA bass, SORA keyboard, NEKO vocals)
  plays on a 3D stage and moves along to your song. You can export the result as an MP4.

WHAT'S IN THE FOLDER
  nekostage.exe   the app engine (built with BUILD.bat, see below)
  web\           the app itself. You can edit it without recompiling: change a file, then refresh the browser.
  web\assets\   pictures of the characters, instruments, crowd and stages
  backend\       Rust source code for nekostage.exe
  tools\         Python scripts that cut green-screen sheets into assets
  media\         songs you add (created automatically)
  projects\      your projects, saved automatically (1 .json file + 1 .jpg picture per project)
  projects\trash deleted projects. Move them back into projects\ to restore them.
  exports\       finished videos (created automatically)

FIRST TIME (only once)
  1. Install Rust: go to https://rustup.rs , download rustup-init.exe, run it, choose option 1.
     If it offers Visual Studio Build Tools, accept (it needs a few GB, only once).
  2. Double-click BUILD.bat. Wait until it says "Done". nekostage.exe appears.
  3. For video export: download ffmpeg (https://www.gyan.dev/ffmpeg/builds/ ,
     choose ffmpeg-release-essentials.zip), take bin\ffmpeg.exe and put it next to nekostage.exe.
  Easiest: download NEKOSTAGE-windows.zip from the Releases page on GitHub.
  It already contains nekostage.exe and ffmpeg.exe. Just extract it and double-click.

PROJECTS SCREEN
  When the app opens you see the Projects screen: ways to start at the top, all your projects below
  (stage picture, length, when it was last edited). There are 3 ways to make a new project:
    Demo band        a sample song in 5 stems, 160 BPM, camera already directed bar by bar
                     (intro SORA-KAI-MIRA, NEKO comes in with the vocals, RIKU when the drums start,
                     chorus wide + crash + confetti, a cappella close-up on NEKO, outro orbit).
    One song         1 mixed file (AUTO mode). Beats, playing sections and camera are detected for you.
    Stems per player a file per player (STEMS mode). Files are matched to players by their names
                     (drum, bass, guitar, keys/synth, vocal), and you can change that before creating.
  Enter a name, pick a stage and a format (16:9 or 9:16), then "Create project". The song can come later.
  You can also drop files onto the window: 1 song starts One song, several start Stems,
  and a project .json (for example from another computer) is imported straight away.
  Project cards: click to open, the ... button to rename, duplicate or delete.
  Demo template file: web\templates\template_band.json (rebuilt by tools\make_template.py).

AUTOSAVE
  Every change saves itself to projects\ (watch the "Saved" label at the top). Ctrl+S = save now.
  Click the project name at the top to rename it. The menu next to it: save as a copy,
  new project, back to all projects, open the projects folder.

HOW TO USE IT
  1. Double-click nekostage.exe. A black window appears and your browser opens by itself.
     Keep the black window open while you use the app.
  2. Make a new project on the Projects screen, or open one you already have.
  3. AUTO: click "Choose file..." in the Audio panel and pick a song (mp3, wav, flac, ogg, m4a).
     Drum beats, tempo, each player's sections, camera and effects fill the timeline straight away.
  4. STEMS: click the STEMS button at the top, then add a file per player (drums, guitar, bass,
     keyboard, vocals). Each player moves to their own track, which is more accurate than AUTO.
  5. Set the players' outfits (left panel), crowd, stage effects and camera (auto or manual).
  6. Export video makes an MP4 (16:9 or 9:16 Shorts). The Projects button = back to all projects.

TIMELINE (at the bottom, like a video editor)
  Lanes     : Audio · RIKU Drums (kick, snare, hi-hat, crash) · KAI Guitar · MIRA Bass · SORA Keyboard
              · NEKO Vocals · Camera · Effects (confetti)
  Rule      : players only move where their lane has a "playing"/"singing" box.
              RIKU moves when there are drum hits nearby.
  Auto-detect beats : refills the whole timeline from the song (beats, playing sections, camera, effects).
  Click on the drum/effect lanes    add a hit / confetti
  Drag on a player lane             make a new playing section
  Drag a box / a box's edge         move / resize
  Right-click (or Alt+click)        delete
  Double-click the camera lane      split a camera clip in two, then pick the shot & player in the toolbar
  Auto camera                       refill only the camera lane
  Scroll = move, Ctrl+scroll = zoom, Whole song = see everything, Ctrl+Z = undo, Delete = delete selection
  Snap to beats                     everything you drag snaps to a 1/16 grid

EFFECT LANES (below the camera)
  Light colour   : colour clips per part of the song. Click a clip and pick a colour in the toolbar,
                   or click a colour in the right panel (changes the clip under the playhead). Double-click = split.
  Confetti       : click = add a confetti burst
  Strobe / Smoke : drag = the parts where the strobe (on the snare) / smoke is on
  Crowd energy   : click = add a point, drag a point up/down = crowd goes wilder/calmer, right-click = delete
  Camera clips   : the toolbar has a transition choice per clip (cut / smooth)

IMPORT
  Import your own art (left panel): a green-background sheet from the prompt doc -> cut automatically.
    Types: 3x3 face expressions, one outfit, three outfits in columns, guitar/bass, 2x4 crowd.
    Saved in web\assets\custom (with nekostage.exe running) and shown in the lists with a star.
  Import MIDI (timeline toolbar): a .mid file from FL Studio or any DAW. Each track can become RIKU's drums
    (General MIDI map) or another player's sections. It lands exactly on the notes in your DAW.

STAGES & INSTRUMENTS
  Stages: FESTIVAL, CLUB, IDOL ARENA (the crowd & light colours follow along).
  Crowd: FESTIVAL, IDOL FANS, METAL. Each player can change outfit (7 choices) and instrument:
  drums 4 styles, guitar 5, bass 4, keyboard 4 (including keytar & grand piano), mic 4.

EXPORT
  Resolution 720p / 1080p / Shorts 1080x1920 / 1440p / 4K, 30 or 60 fps.
  Fill in "From" and "To" to export part of the song (e.g. 0:51 to 1:18 for Shorts).
  9:16 mode keeps the players in the middle automatically.

KEYS
  Space              play / pause
  Ctrl+S             save now (usually not needed, it saves automatically)
  Click timeline     jump to that moment
  Click a player     camera focuses on that player (manual mode)

IF SOMETHING GOES WRONG
  - The browser doesn't open: open the address shown in the black window yourself (http://127.0.0.1:7777/).
  - Export fails: check that ffmpeg.exe is next to nekostage.exe.
  - Beats are off in AUTO: use STEMS mode with a separate drum track.
