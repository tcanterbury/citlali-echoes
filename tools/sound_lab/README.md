# Citlali Sound Lab

Makes Playdate-style sound effects and chiptune music, then saves them straight into the game.
No install step: it only needs Node 22+ (already on this machine).

## Start it

- VS Code: **Run and Debug -> "Sound Lab: Run"**, or Terminal -> Run Task -> "Citlali: Sound Lab".
- Or double-click **`tools/sound_lab/Sound Lab.cmd`** (make a desktop shortcut to it if you like).
- Or: `powershell -NoProfile -File tools/sound_lab/start.ps1`

It opens in its own app-style window (Edge or Chrome, no tabs) at `http://127.0.0.1:4700/` (next free port if busy).
Close the terminal window or press Ctrl+C to stop it. No Electron: it would add a ~100 MB install for no real gain.

## Use it

**Sound effects tab:** click a sound (Sword swing, Coin, Door...), press **B / Another** until you like it,
nudge Pitch / Length / Crunch if you want, press **Save to game**. Advanced has every synth knob.

**Music tab:** click a style (Valle, Cueva, Combate, Title screen, jingles...), press **New take** for another
tune in the same mood. Change Key, Tempo and Length. **Save to game** writes the .wav; **+ .mid** also writes a MIDI file.

Keys: `A` / Space = play, `B` / `R` = another, Ctrl+S = save.

**Make the starter pack** (bottom right) renders one of every sound and song in one click. It never overwrites a file
that already exists.

## Where files go

| Kind | Folder | Lua |
|---|---|---|
| Sound effect | `source/audio/sfx/<name>.wav` | `playdate.sound.sampleplayer.new("audio/sfx/<name>")` then `:play()` |
| Music (loops) | `source/audio/music/<name>.wav` | `playdate.sound.fileplayer.new("audio/music/<name>")` then `:play(0)` |
| Jingle (once) | `source/audio/music/<name>.wav` | same, `:play()` |

pdc compiles the .wav files to Playdate's own format when you build, so just run the game as usual.
The page shows the exact Lua for whatever you are looking at. Default quality is 22 kHz / 16-bit mono;
use the Quality boxes at the bottom for smaller or lo-fi files.

## How it works

- `public/engine/sfx.js` is an sfxr-style synth (pulse/saw/triangle/sine/noise, pitch slide, arpeggio, filters, bit-crush).
- `public/engine/sfx-presets.js` holds the recipes for each kind of sound. A seed gives a repeatable variation.
- `public/engine/music.js` composes songs from a style + seed (chords, bass, melody with repeated motifs, drums),
  renders them with chip-style voices, and writes MIDI. Loops are rendered to an exact bar length so they loop with no click.
- `server.mjs` serves the page and saves files. It only listens on 127.0.0.1 and rejects other hosts/origins.

Same style + same take number always gives the same song.

## Tests

`node --test tools/sound_lab/test.mjs` checks every sound and style renders cleanly, loop lengths, WAV/MIDI
structure, and the save endpoint (in a temp folder, not the game).
