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
    main.lua              <- entry point (M1: move + roll in a 2x2 room)
    pdxinfo               <- name, bundleID (placeholder com.example.citlali), version
    core/config.lua       <- constants (tile size, speeds)
    world/room.lua        <- loads a room: tilemap, wall sprites, props
    world/camera.lua      <- follows the player, clamps to room size
    entities/player.lua   <- d-pad move, B to roll
    ui/hud.lua            <- debug panel + minimap
    rooms/valle_2x2.lua   <- GENERATED room data (50 x 30 tiles)
    images/               <- tiles-table-16-16.png, props/, sprites/, items/ (GENERATED from the art packs)
  tools/
    slice_art.py          <- cuts the 1-bit Oracles sheet into tiles + trees
    slice_kenney.py       <- cuts named Kenney 1-Bit sprites (hero, creatures, chest...)
    gen_room.py           <- builds rooms/valle_2x2.lua + docs/valle_2x2_preview.png
    run.ps1               <- pdc build (+ open the Simulator)
  art/third_party/1-bit-oracles/   <- terrain tiles (license unknown, personal project)
  art/third_party/kenney-1-bit/    <- Kenney 1-Bit Pack (CC0): characters, props, items
  docs/                   <- these docs
  .vscode/                <- tasks.json, launch.json (Run + Debug), settings, extensions
  build/Citlali.pdx       <- build output (git-ignored)
```

Regenerate art + room after changing the tools: `python tools/slice_art.py; python tools/slice_kenney.py; python tools/gen_room.py` (run in that order).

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

- **Done (M0 + M1 scaffold):** project skeleton, Run/Debug configs, a 2x2-screen room (50 x 30 tiles, 800 x 480 px) using the 1-bit Oracles tiles, a scrolling camera, player movement and **roll (B)**, wall and tree collisions, a status panel and a minimap. Two doors exist as data (south, east); walking into one just shows its name in the panel.
- **To check on your machine:** press F5 on "Citlali: Run (Simulator)", walk around all four screens, roll with B. Use "Use Device as Controller" to try it with the real d-pad.
- **Next:** M2 door transitions + LDtk import, then M3 (tutorial rooms + flashlight).
