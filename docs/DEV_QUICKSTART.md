# Citlali — Playdate Dev Quickstart

> Source of truth for agents and the repo. A visual companion lives next to this file: `DEV_QUICKSTART.html`. Keep both in sync.

Verified on this machine: Playdate SDK **3.1.2** in `C:\PlaydateSDK`, env var `PLAYDATE_SDK_PATH=C:\PlaydateSDK`, `pdc.exe` and `PlaydateSimulator.exe` in `C:\PlaydateSDK\bin` (on PATH), VS Code with the sumneko Lua extension.
Device steps are from `C:\PlaydateSDK\Inside Playdate.html` (section 3.4).

## 1. The 30-second loop

```
edit .lua  ->  pdc  ->  Simulator  ->  (Upload to Playdate)
```

| Step | Command / action |
|------|------------------|
| Compile | `pdc source Citlali.pdx` (run from the project root) |
| Run in Simulator | `PlaydateSimulator Citlali.pdx` (or double-click / drag the `.pdx` folder onto the Simulator) |
| Reload after edits | Re-run `pdc`, then reload in the Simulator (it normally picks up a rebuilt `.pdx` itself; if not, reopen it) |
| Run on the Playdate | see section 2 |

Useful `pdc` flags (checked against the installed 3.1.2): `-s` strip debug symbols (release builds), `-u` don't compress, `-v` verbose, `-q` quiet, `-k` skip unrecognized files instead of copying them into the `.pdx` (handy so stray `.ldtk` files don't ship), `-I <path>` extra import path. Note `pdc --help` isn't a flag; running `pdc` with no valid args prints the usage.

## 2. Connect the real Playdate and play your build

1. Plug the Playdate into the PC with the USB-C cable.
2. Press the metal **Lock / Unlock** button on the top edge so the device is **powered and unlocked**.
3. Run your game in the **Simulator**.
4. Simulator menu **Device > Upload Game to Device**. The game uploads and starts running on the Playdate automatically.

**No Device menu?** The Playdate is probably locked, asleep, or not connected. Unlock it, check the cable (some USB-C cables are charge-only), and reopen the Simulator.

### Use the Playdate as the Simulator's controller (great for crank tuning)

1. Cable attached, device unlocked.
2. Click the small **Playdate icon** at the lower-right of the Simulator window.
3. Choose **Use Device as Controller**. Your real d-pad, A/B buttons and **crank** now drive the Simulator.

This matters for *Citlali*: the flashlight is charged by the crank, and the Simulator's on-screen crank does not feel like the real thing.

> Performance warning from the SDK docs: the Simulator is **considerably faster** than the hardware. Test on the device early and often, especially rooms with many sprites and the flashlight darkness effect.

## 3. Project layout (scaffolded)

```
PD_Citlalli/
  source/                 <- everything the game ships (pdc compiles this)
    main.lua              <- entry point (M2: rooms from LDtk, door transitions)
    pdxinfo               <- name, bundleID (placeholder com.example.citlali), version
    core/config.lua       <- constants (tile size, speeds)
    world/room.lua        <- loads a room: tilemap, wall sprites, props
    world/room_manager.lua <- doors: dither wipe, unload/load, place player at the paired door
    world/camera.lua      <- follows the player, clamps to room size
    core/flags.lua        <- what the player owns (Flags.has("roll")); not saved yet
    data/strings.lua      <- every player-facing string (one table, for review)
    data/items.lua        <- roll / machete / flashlight definitions
    entities/player.lua   <- move, roll (B), sword/interact (A), hearts, falling
    entities/enemy.lua    <- wandering enemy: chase, contact damage, dies to the sword
    systems/light.lua     <- battery, crank, darkness mask and the beam
    ui/dialog.lua         <- typewriter text box (A advances)
    ui/equipment.lua      <- Equipment/pause screen (dock the crank or Menu; B or undock closes)
    ui/intro.lua          <- animated intro / title screen (Press A)
    ui/hud.lua            <- hearts, battery, A/B boxes (dims with the light); debug panel via the Menu
    debug/hook.lua        <- empty; the test build swaps in tests/autotest.lua
    rooms/*.lua           <- GENERATED from levels/citlali.ldtk (one per level) + index.lua
    data/loteria.lua      <- GENERATED: the 54 cards (number, id, name, image)
    images/               <- tiles-table-16-16.png, props/, sprites/, items/, loteria/, hero/ (GENERATED from the art packs and tools)
  tools/
    slice_art.py          <- cuts the 1-bit Oracles sheet into tiles + trees
    slice_kenney.py       <- cuts named Kenney 1-Bit sprites (hero, creatures, chest...)
    gen_hero.py           <- draws the animated princess (pixel maps -> images/hero/hero-table-16-16.png)
    slice_loteria.py      <- converts the colour Loteria cards to 1-bit (art dithered, caption crisp)
    gen_room.py           <- SEEDS levels/citlali.ldtk (the tutorial rooms) once; never overwrites without --force
    gen_icons.py          <- boots, flashlight, pedestal, carved stone icons
    slice_buttons.py      <- Playdate button icons (A, B, crank...) -> images/ui/buttons-table-16-16.png
    export_intro.py       <- packs the approved intro previews (output/art) into images/intro/
    intro_timing.py       <- art/intro/timing.json -> source/data/intro_timing.lua (tune in output/intro-demo)
    playtest.ps1          <- scripted playtest in the Simulator (see below)
    ldtk_lib.py           <- tiny LDtk project writer used by gen_room.py
    ldtk_to_lua.py        <- levels/citlali.ldtk -> source/rooms/*.lua (validates doors and images)
    run.ps1               <- pdc build (+ open the Simulator)
  art/third_party/1-bit-oracles/   <- terrain tiles (license unknown, personal project)
  art/third_party/kenney-1-bit/    <- Kenney 1-Bit Pack (CC0): characters, props, items
  art/third_party/mexican-loteria-sprites/ <- 55 colour Loteria cards (64 x 86) + card back
  levels/citlali.ldtk     <- the LDtk project: edit rooms here
  tests/autotest.lua      <- the scripted playtest (copied into a TEST build only)
  docs/                   <- these docs
  .vscode/                <- tasks.json, launch.json (Run + Debug), settings, extensions
  build/Citlali.pdx       <- build output (git-ignored)
```

Regenerate art after changing the tools: `python tools/slice_art.py; python tools/slice_kenney.py; python tools/slice_loteria.py; python tools/gen_hero.py; python tools/gen_icons.py`.

**Scripted playtest (M3):** `powershell -NoProfile -File tools/playtest.ps1` (or the VS Code task "Citlali: Playtest (scripted)") builds a test copy where `tests/autotest.lua` presses the buttons and turns the crank, plays the intro (stills, skip, Press A) and then Valle -> A -> B -> C, checks 50 things, writes screenshots and a log to `build/playtest/`, then closes the Simulator. A Simulator window opens for about a minute: leave it alone. **M4:** add `-Script m4` to play the first cave instead (push blocks, glyphs, the crank winch, chests, the Lazo, saving and the title menu; 50 more checks, output in `build/playtest_m4/` if you pass `-OutDir`). It plays the real game engine, but a person still needs to judge feel (speeds, wipe, the crank on the real device).

**Level entities (LDtk):** `Door`, `Spawn`, `Prop`, `Creature`, `Sign` (field `text` = key in `data/strings.lua`), `Pedestal` (`item` = id in `data/items.lua`), `Pit` (rect), `Vine` (rect), `Enemy` (`img`, `hp`); level field `dark`. The converter validates all of them.

**Level workflow (M2):** edit rooms in LDtk (`levels/citlali.ldtk`), then run `python tools/ldtk_to_lua.py` and rebuild. The converter checks that every door's `target_room` / `target_door` exists, that doors sit on a room edge, that landing spots are not inside walls, and that prop/creature images exist; it writes nothing if anything is wrong. `python tools/gen_room.py` only *seeds* the project the first time (add `--force` to reseed and lose your edits). LDtk itself is not installed on this machine yet (get it from ldtk.io); the seed file was written from the LDtk JSON docs and has not been opened in the editor.

## 4. VS Code setup

Open the folder `c:\Loads\Claude\Games\PD_Citlalli` as the workspace (the `.vscode/` folder is at its root).

| Want | Do this |
|---|---|
| **Run** (build + open in Simulator) | Run and Debug view > **Citlali: Run (Simulator)** > F5. Or **Ctrl+Shift+B** (default build task, "Citlali: Build and Run (Simulator)"). Works with no extension. |
| **Debug** (Lua breakpoints) | Install the recommended extension **midouest.playdate-debug** (VS Code will offer it), then Run and Debug view > **Citlali: Debug (Lua)** > F5. It builds with the extension's own `pdc` task first. |
| Build only | Task "Citlali: Build (pdc)" or `powershell -File tools/run.ps1 -NoRun` |
| Lua autocomplete | sumneko Lua is installed; `.vscode/settings.json` points it at the SDK CoreLibs and declares our globals |

Notes: the Debug config follows the extension's README (type `playdate`, `preLaunchTask`), but I have **not** been able to run it from here. If breakpoints do not hit, check the extension's page and the Playdate forum threads about Windows debugger issues. `print()` goes to the Simulator console either way. The Simulator may show an "SDK Update" dialog on first launch; dismiss it before testing.

## 5. Hard facts that shape the game

| Fact | Consequence |
|------|-------------|
| Screen is **400 x 240**, **1-bit** | Dithering for shading and light |
| Default **30 FPS** (up to 50) | Keep sprite counts modest; test on device |
| 16 px tiles | Exactly **25 x 15 tiles** per screen |
| D-pad, **A**, **B**, **Crank**, Menu button | Crank = flashlight charge |
| `playdate.datastore` | Save game (flags, items, current room) |
| Menu button belongs to the system | Use `playdate.getSystemMenu()` for Save/Quit entries; build our own in-game Equipment screen on a different input |

## 6. Where the reference lives locally

- `C:\PlaydateSDK\Inside Playdate.html` — Lua API
- `C:\PlaydateSDK\Designing for Playdate.html` — design and device guidance
- `C:\PlaydateSDK\Examples\` — `Single File Examples\tilemaptest.lua`, `Level 1-1`, `Game Template`, `VSCode-PlaydateTemplate-master`, and more
- `C:\PlaydateSDK\CoreLibs\` — `sprites`, `timer`, `animation`, `crank`, `nineslice`, `ui`, `keyboard`, `easing`...

## 7. Status and next step

- **Done (M0 - M3):** (M3 summary below.) project skeleton, Run/Debug configs, a 2x2-screen room (50 x 30 tiles, 800 x 480 px) using the 1-bit Oracles tiles, a scrolling camera, player movement and **roll (B)**, wall and tree collisions, a status panel and a minimap. **M2:** three linked rooms (`valle_2x2` 2x2, `room_a` 1x1, `valle_east` 1x2) live in `levels/citlali.ldtk`; walking into a door does a dither wipe, loads the paired room and places the player at the matching door facing into the room. Doors are paired by name.
- **Hero:** an animated princess (own art, `tools/gen_hero.py`): 4-pose walk in 3 directions (right mirrored), idle, 4-frame roll. See GAME_SPEC 13.4 and `docs/hero_preview.png`.
- **Loteria cards:** converted to 1-bit and ready (`source/images/loteria/`, `source/data/loteria.lua`, `docs/loteria_preview.png`); not used in-game until the Equipment screen (M3.5/M7).
- **To check on your machine:** F5 on "Citlali: Run (Simulator)". Walk the south door (Valle -> room_a), the east door (Valle -> valle_east), then loop through the other doors. Check the wipe feels right and that you never re-trigger a door on arrival. This was compiled with `pdc` and the door geometry was checked by script, but not yet played.
- **M3 (built, scripted-playtested):** Valle -> Room A (roll + a gap only a roll crosses) -> Room B (machete, snakes, vines) -> Room C (dark; flashlight, crank, battery) -> back via the valley nook. Hearts, sword, dialog, item gates, and the HUD that dims with the flashlight. 27 scripted checks pass; **not yet played by a human**.
- **Next:** M3.5 (title screen + Equipment/pause screen), then M4 (first real cave, chest, save/load).
