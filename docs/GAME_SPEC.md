# Citlali — Game Spec (draft v0.2)

> Source of truth for agents and the repo. The visual companion for Tyler is `GAME_SPEC.html` next to this file. **Update both together.**
> Status: DRAFT. Items marked **TBD** or **(tuning)** are placeholders to be decided or playtested.

*Working title:* **Citlali** ("star" in Nahuatl).
*Platform:* Playdate (400 x 240, 1-bit, d-pad, A, B, crank). *Code:* Lua, SDK 3.1.2. *Levels:* LDtk.

---

## 1. Pitch and pillars

A top-down adventure in the spirit of *The Legend of Zelda: A Link to the Past*, set in a world drawn from Mexican and Mexican-American culture, with the folklore of **Princess Citlali** woven through its carvings and stories.

1. **ALttP feel.** Top-down 3/4 view, tight d-pad movement, sword, items on buttons, hearts, chests, bosses, caves, an overworld that keeps opening up.
2. **Gear-gated backtracking.** You always see something you cannot reach yet. New gear sends you back through old places.
3. **The crank matters.** The flashlight is powered by the crank. Dark caves are readable only while you keep it charged.
4. **A celebration, never a joke.** Food, music, crafts, language, history, family. Warm, proud, and respectful. See section 14.

---

## 2. Playdate constraints that shape the design

| Constraint | Design consequence |
|---|---|
| 400 x 240, 1-bit | Dither for shading and light. Strong silhouettes. |
| **16 x 16 tiles -> 25 x 15 tiles per screen** | One screen = 25 x 15 tiles exactly. |
| 30 FPS default (up to 50) | Cap active sprites (~40), unload rooms on exit, test on hardware. |
| Simulator is faster than hardware | Performance checks happen on the device. |
| Only d-pad, A, B, crank, Menu | See controls, section 3. |

### Room sizes

Rooms are **LDtk levels** of variable size, always a multiple of one screen:

| Size | Tiles | Pixels | Camera |
|---|---|---|---|
| **1 x 1** (single screen) | 25 x 15 | 400 x 240 | Fixed |
| **2 x 1 / 1 x 2** | 50 x 15 / 25 x 30 | 800 x 240 / 400 x 480 | Scrolls on one axis |
| **2 x 2** ("big room", 4 screens) | 50 x 30 | 800 x 480 | Scrolls on both axes, follows the player, clamped to room bounds |

**Doors:** each time the player walks through a door, a **new room loads** (short iris or dither wipe; the previous room is unloaded). Doors are entities in LDtk with a `target_room` and `target_door`, so exits are paired by name, not by coordinates. Big rooms keep their puzzle/combat state while you are inside them.

---

## 3. Controls

| Input | Action |
|---|---|
| **D-pad** | Move (8-way feel, 4-way facing) |
| **A** | Sword |
| **B** | Use the assigned item. **Roll** is the first B item. At a hook post, B throws the **Lazo** instead (5.2). |
| **A + B together** | Quick-item strip (time slows; d-pad picks, release to confirm) |
| **Crank** | Charges the flashlight, and raises **winch gates** in caves (built, 5.2). Later: water wheels, music boxes. |
| **Dock the crank** | Fold the crank into its dock: opens the **Equipment** screen. Pull it out: closes it. |
| **Menu button** | System menu. We add **Equipment** (same screen) and later **Save** entries there. The Equipment screen is ours (section 10). |

Crank notes: only charge while the crank actually turns (use `playdate.getCrankChange()`); a gentle visual and sound loop shows charging. Simulator crank is a poor stand-in. Tune with the **Playdate as controller** (see Dev Quickstart).

*(Optional later: crank-charged spin attack. Needs a decision, since the crank is already busy with the flashlight.)*

---

## 4. Structure of the world

- **Overworld ("outside")**: valley and regions with enemies, pedestal items, shops, secrets, signposts, carvings.
- **Caves**: indoor/dungeon-like spaces. Two flavors:
  - **Puzzle caves**: blocks, switches, light puzzles, crank puzzles, gated by items. Few enemies.
  - **Combat caves**: rooms of enemies, mini-bosses, a boss.
- **The rhythm**: cave, then back outside (new region, enemies, a pedestal item, a shop), then cave. The player is regularly returned to the open air.
- **Chests** in caves and some outside nooks. **Bosses** at the end of major caves, each tied to the cave's item.

### Region sketch (all names TBD; draft v0.2 adds enemies, music and finds)

| Region | Feel | Gate to enter or finish | Enemies | Music | Signature find |
|---|---|---|---|---|---|
| **Valle** (start) | Warm valley, fields, a village edge | Open; a few teasers (vines, crumbling bridge, dark cave mouth) | Snakes, crows | Marimba | Roll, machete, flashlight; first copper ore |
| **Barranca** | Canyon with chasms and ledges | Lazo | Coyotes, crows | Guitarrón and wind | The Lazo cave; ledge heart pieces |
| **Nopalera** | Cactus and desert flats, scorpions | Cuetes (cracked walls) | Alacranes, coyotes | Huapango-style guitar and jarana | Bronze / iron ore |
| **Tianguis / pueblo hub** | Market town, shops, NPCs | Open (grows over time) | None (a safe place) | Marimba and mariachi trumpet | Xipe Tótec's forge, shops, Loteria draw game |
| **Cenote / agua** | Water caves | TBD (boat or water item) | Bats, cave crawlers | Harp and water-drop percussion | TBD |
| **Panteon / marigold fields** | Day-of-the-Dead-inspired, gentle spirits | Codex Lens + obsidian mirror | Gentle spirits, night mischief | Violin, son-jarocho-inspired | Monarch jars, the heart of Citlali's story |
| **Campo de obsidiana / volcan** | Black glass fields, endgame | Obsidian arc | Stone guardians, light-shy enemies | Sparse drums and ocarina | Obsidian shards -> macuahuitl |

### Cave design rules (draft)

Every major cave follows the same shape so the "cave, outside, cave" rhythm stays readable:

1. **Teaser first.** The player has already seen the cave mouth from outside, and something they cannot reach in it.
2. **The item sits at the midpoint**, in a large chest guarded by a mini-boss.
3. **The second half uses the item** in new ways, and the **boss needs it**.
4. **One dark room per cave** (after the flashlight), never the whole cave, so the crank stays a rhythm and not a chore.
5. **A shortcut door** back to the open air opens once you pass the midpoint.
6. **It ends outside**: a new region, a new teaser, and a reason to go back to an older place.

---

## 5. Opening sequence (tutorial)

```
VALLE (outside, start)
   |
   +--> ROOM A  : pedestal, item floating above it   -> ROLL   (teaches B, roll, gaps)
          |
          +--> ROOM B : rusty sword in a stone/vine nook -> SWORD (weak; teaches A, enemies)
                 |
                 +--> ROOM C : FLASHLIGHT (the gimmick) -> teaches CRANK, dark room, low battery
```

| Beat | Teaches | Notes |
|---|---|---|
| Valle | Movement, camera, signs, a first carving the player cannot read | The unreadable carving is a deliberate hook. |
| Room A | Pickup, **roll** | Item floats over the pedestal and hums. Roll is needed right away to cross a short collapsing floor to the exit. |
| Room B | Sword, damage | The sword is a **rusty machete** (low damage). A weak enemy or two. Vines now cuttable. |
| Room C | Flashlight, crank, darkness | **Battery capacity starts low** (tuning: 20 s). Room is dark; cranking refills. First taste of "keep it charged." A safe place to learn. |

After Room C the player returns to the valley, and the first teasers (dark cave mouth, vine-blocked path, crumbling bridge) now make sense.

---

## 6. Items and gear gating

### 6.1 Gating table (draft)

| Item | Where | Opens |
|---|---|---|
| **Roll** (*Huaraches del Viento*) | Room A, pedestal | Narrow crawl gaps, collapsing floors, dodging, short hops over small gaps |
| **Rusty machete** | Room B | Vines and thick brush, first combat |
| **Flashlight** (*linterna*) | Room C | Dark caves, glyphs and murals visible only in light, light-sensitive switches |
| **Lazo** | Cave 1 or 2 | Hook points across chasms, pulling levers and small enemies |
| **Cuetes** (firecrackers) | Cave 2 or 3 | Cracked walls, switches out of reach, some enemies |
| **Codex Lens** (translation) | Mid game | **Readable carvings**, sealed doors with glyph clues, Citlali's story |
| **Obsidian mirror** | Mid-late | Reflect light beams, reveal hidden things, boss mechanic |
| **Papalote** (kite) | Late-mid | Glide across wide gaps (needs wind tiles) |
| **Resortera** (slingshot) | Any time | Ranged switches and enemies |
| **Obsidian weapon** | Late | Best weapon; opens the endgame region. Forged by Xipe Tótec from obsidian shards (6.6) |
| **Ore / materials** | Caves, outside nooks, rewards | Each new material is carried to Xipe Tótec to forge the next sword tier (6.4, 6.6) |

### 6.2 Rules for gating

1. Every gated area is **visible before it is reachable** (a teaser): a ledge, a chest across a gap, a sealed door with glyphs.
2. Every new item **immediately** has a nearby use (a cave room built for it) and **later** has at least two backtrack uses.
3. Backtrack rewards are always worth the trip: a chest, a heart-piece equivalent, a Loteria card, a shop stock change, a story reveal.
4. A **Gate** is data, not code: a room/door/entity lists `requires = { "lazo" }`. A flag table (`playdate.datastore`) says what you own.

### 6.3 The flashlight (the gimmick)

- **Dark rooms** are drawn dark; the flashlight reveals a **cone/circle** of the room in a dithered gradient.
- **Battery** drains while the light is on in a dark room. **Cranking** refills it.
- **Starting values (tuning):** capacity 20 s, 1 crank revolution adds ~1.5 s. **Built** in `source/core/config.lua` (`BATTERY_CAPACITY`, `CRANK_SECONDS_PER_REV`, `HUD_FLOOR`) and `source/systems/light.lua`; measured in the scripted playtest: 1 s of battery per second in a dark room, +5.4 s for 5 crank turns (30 degrees x 60 frames = 5 turns, 1.5 s each, less the drain). Upgrades (found in chests, bought in shops): capacity (3 tiers), refill speed, beam range/width.
- **Light level:** one value, `light = battery / capacity` (0 to 1; always 1 in lit rooms and outside). It drives both the beam in the world **and the HUD's brightness** (section 10.1), so the whole screen dims together as the battery runs down.
- **Out of battery:** the room goes fully dark except a faint outline right around the player and a **dim HUD floor**, so the player can still read the battery meter and crank their way out. Never a soft-lock.
- Auto-on in dark rooms while charge remains; can be toggled off from the quick-item strip to save battery.

### 6.4 The sword ladder

| Tier | Material (found in the world) | Damage (tuning) | Arc | Forged by |
|---|---|---|---|---|
| 0 | Rusty machete | 1 | Short | Found in Room B |
| 1 | **Copper ore** | 2 | Short | Xipe Tótec |
| 2 | **Bronze / iron ore** | 3 | Medium | Xipe Tótec |
| 3 | **Steel ingot** (rare find) | 4 | Medium | Xipe Tótec |
| 4 | **Obsidian shards** -> ***macuahuitl*** | 6 | **Wide** | Xipe Tótec (final forging, quest) |

Metals are intermediate; **obsidian is the best**, a nod to Aztec craft (the macuahuitl, a wooden club set with obsidian blades). Wording and look to be reviewed (section 14).

### 6.6 The weapon maker: **Xipe Tótec**

- **Role:** the smith who upgrades the player's sword. Nobody else can. He forges a new tier only when the player **brings him the material** for it.
- **He appears after the first material is found.** At the start there is no smith and the forge in the hub (tianguis) is cold and shuttered. Picking up the **first ore** (copper, found in an early cave) sets the flag `found_copper_ore`. The next time the player visits the hub, the forge is lit and Xipe Tótec is there, and an NPC or carving earlier on can hint that "someone who works metal" is needed. This makes finding materials feel like a quest, not a menu.
- **Per-tier flow:** talk to him with a material in the bag -> he names the **price in cacao beans** -> **crank the bellows** (the crank is the heat gauge; keep the gauge in the green band) -> he hands back the new weapon. A short, skippable minigame that reuses the crank, in line with the flashlight.
- **Quality hook (optional, tuning):** a well-cranked forging can add a small bonus (for example a slightly longer arc). Never punishing: a bad result just takes a bit longer.
- **Material sources (draft):** copper in an early cave; bronze/iron behind the lazo/cuetes gates; steel as a rare reward; **obsidian shards** only in the obsidian/volcano region, where a short quest ends with the macuahuitl.
- **Backtrack value:** each new material is a reason to revisit the hub; a returning player sees the forge change (brighter fire, more tools, a display of past weapons).
- **Codex Lens tie-in (optional):** translated carvings can reveal where materials are, and what Xipe Tótec says about each metal.
- **Cultural note:** Xipe Tótec is a **deity in Aztec/Mexica tradition** (traditionally associated with spring renewal and with goldsmiths and metalworkers). Using the name for the smith is a deliberate nod to that role, and falls under the sacred-imagery guideline (section 14): his look, dialogue and exact framing need consultation before release. Keep him dignified, never comic. Avoid graphic depictions; design TBD.

### 6.5 The translation item: **Codex Lens** (*Lente del Codice*)

- From the first valley carving, the player finds **carvings and murals** with dialog they cannot read. The dialog box shows **glyph-like symbols** instead of text, plus a small hint ("You cannot read this yet").
- After the **Codex Lens**, those carvings **resolve into readable text** when you read them (a short lens-focus effect on the dialog).
- It is **retroactive**: earlier carvings become readable, which is a backtracking reward (hints, lore, Citlali's story, sealed-door clues, secret rooms).
- A **Journal** tab in the Equipment screen logs every translated carving.
- Gating use: some doors show a glyph puzzle that only the lens turns into a solvable clue.
- Authoring: each carving entity has an `id`, `glyph_text` (display) and `text_key` (translated). Text lives in one table so it can be reviewed by a reader of the language (section 14).

---

### 5.1 As built (M3)

- **Valle:** a readable sign near the start, a carved stone you cannot read (`valle_carving`), the south door into Room A. East nook (`valle_east`) is reached from Valle's east door and from Room C's far door (the return trip after the flashlight).
- **Room A:** a pedestal gives the Huaraches (roll). A wall-to-wall **gap** (24 px) splits the room; walking into it drops you back at the entrance (no damage, wipe). A roll carries 36 px, so you must start within about 12 px of the edge. The exit door is beyond the gap.
- **Room B:** a pedestal with the rusty machete, two snakes (2 hits each, 1 half-heart contact damage), a wall with a 2-tile gap closed by **vines** that only the sword cuts (cut vines stay cut).
- **Room C (dark):** you arrive with no light (HUD at its floor), the pedestal glows faintly; the flashlight starts a full battery. Its east door leads to the valley nook.
- **Gates are data:** `Flags.has("roll" | "machete" | "flashlight")`; B and A do nothing before their item.
- **Health:** 3 hearts (6 half-hearts); a hit is 1 half-heart with a short knockback and blinking invulnerability. Knocked out: wipe, full hearts, back at the room entrance (enemies return).
- **Not yet:** a way to toggle the light off, health pickups, sound. (Saving arrived with M4, see 5.2.)

### 5.2 The first cave (M4, as built)

Working name **Cueva 1** (final name TBD). It is entered through a new door in the east wall of the Valle nook (`valle_east`, with a sign), and it follows the cave rules in section 4. Five one-screen rooms, `cave1_a` to `cave1_e`, seeded into `levels/citlali.ldtk` by `tools/gen_cave.py` (edit them in LDtk afterwards; the script never overwrites existing cave rooms unless `--force`). The tiles are the Valle's placeholders; the new props are our own art (`tools/gen_cave_art.py`).

| Room | Lit? | What you do | New piece |
|---|---|---|---|
| **A** (entrance) | lit | Push a block onto a plate to open the gap in the divider. A sealed door in the south alcove waits for later. | Push block, plate, gate |
| **B** | lit | Two blocks, two plates, and a divider with a 3-tile gap: route each block through it. | (same pieces, harder) |
| **C** | **dark** | Hold the flashlight beam on three carved glyphs (about 2 s each) to wake them. The crank refills the battery if it runs low. | Glyph |
| **D** (midpoint) | lit | The **big chest** is fenced by a gate. **Turn the crank** beside the winch to raise it (3 turns; it sinks back if you stop). Two snakes roam the room. | **Crank winch**, big chest |
| **E** | lit | A 96 px chasm only the **Lazo** crosses (hook post on each side), a small chest with a Loteria card, and the exit door that opens the shortcut into A. | **Lazo**, hook posts, small chest |

How the pieces work (all data in LDtk, no per-room code; a puzzle is a **flag**):

- **Push block:** lean on it for about a third of a second and it slides one tile (never into a wall, a gap, a door or another block). Leaving and re-entering the room resets the blocks, so nothing can soft-lock.
- **Plate:** pressed while a block rests on it (a stone plate: standing on it does nothing).
- **Glyph:** wakes after 2 s of the beam resting on it; a woken glyph keeps glowing in the dark. So the player knows: the first time they enter a room with glyphs, a message explains that the flashlight wakes them (flag `hint_glyph`), and a glyph **flickers** (faster and faster) while the beam charges it.
- **Winch:** stand within about 26 px and turn the crank; the gate rises as you wind (`Config.WINCH_TURNS`, tuning). The crank is read once a frame (`Crank.change`), so the flashlight and the winch can share it.
- **Gate:** a stone slab that blocks a gap until its flag is given; when it opens it blinks and vanishes for good.
- **Flag:** every plate, glyph or winch names a flag. When all of them in the room are on, the flag is given (and saved), and every gate with that flag opens. A solved room loads already solved.
- **Chest:** A opens it once. The big chest (24 x 16) gives the **Lazo**; the small one (16 x 16) gives the Loteria card **La Mano** (the card for a hand that grabs). A door can also carry a flag it gives when used: that is how the exit from E opens room A's sealed door.
- **Lazo:** face a hook post in line and in range (170 px) and press **B**: the rope flies out and pulls you to the post, over gaps. **Decision:** until the quick-item strip exists, B at a hook post throws the Lazo and anywhere else it rolls. Falling into the chasm (or rolling into it) sends you back to the room entrance, as always.

**Saving (built):** one slot in the Playdate datastore (`systems/save.lua`). It **saves by itself** on every room change and every flag (items, cards, cut vines, opened chests, solved puzzles), and stores hearts, flashlight battery and the room entrance you last used. The title screen offers **Continue** or **New game** when a save exists (up/down, A); otherwise it still says "Press A to start". Continue puts you back at the last room entrance (like being knocked out does).

**Tests:** `tools/playtest.ps1 -Script m4` plays the whole cave (push, glyphs, winch, chest, Lazo, saving, the title menu): **50 checks pass** in the Simulator. The tutorial script still passes too. Screens: `docs/m4/`. The browser build does not have the cave yet (its door shows "the cave is only in the Playdate version for now").

### 5.3 The first combat cave (M5, as built)

Working name **Cueva 2**. A new west door in the Valle (with a sign). Four rooms, `cave2_a` to `cave2_d`, seeded by `tools/gen_cave2.py`.

| Room | What happens |
|---|---|
| **A** | Two **coyotes**: they circle, wind up (they stop), dash in a straight line, then trot away. Roll out of the dash and hit them as they turn. Clear the room and the east gate opens. A sealed alcove door in the south waits for later. |
| **B** | Three **bats** (fast, erratic, 1 hit) and two **scorpions** (slow, line up sideways first, 3 hits). Clear them to open the gate. |
| **C** | The boss, **Piedra Grande** (below). Beating it opens the east gate. |
| **D** | The prize: **copper ore** on a pedestal (sets `found_copper_ore`, the flag spec 6.6 wants), and an exit that leads into room A's alcove (now unsealed): a shortcut back out. |

- **Cleared rooms stay cleared:** when the last enemy of a room falls, `clear_<room>` is given (and saved); gates with that flag open, and the enemies do not come back. A beaten boss stays beaten (`cave2_boss`).
- **Piedra Grande** (stone giant, `entities/boss.lua`): it walks slowly after you and, now and then, **slams** (a dithered circle shows where, for about 1.3 s: step out or roll). Its sword-proof body just clangs. Every few seconds **one arm glows** (a hook ring floats there): face it and press **B**: the **Lazo** catches the arm and drags it off balance for 5 s, on its knees. **Only now do sword hits hurt it** (8 hit points). Touching its feet costs a heart. This is the Lazo's first combat use (spec section 11).
- **Sword tiers:** damage now comes from `Config.SWORD_DAMAGE` = 1, 2, 3, 4, 6 by tier (spec 6.4). The tier comes from flags `sword_t1` to `sword_t4`, which the forge sets (5.4).
- **Enemy behaviour** lives in `entities/enemy.lua` (`AI.coyote`, `AI.bat`, `AI.alacran`); other species still use the plain wander and chase.
- **Tests:** `tools/playtest.ps1 -Script m5`: **23 checks pass** (the dash, clearing rooms, the clang, the lazo yank, the kill, the ore, saving the win). Screens in `docs/m5/`. The browser build does not have the cave.

### 5.4 The forge and the dark caves (M5 slice 2, as built)

**The forge (hub `tianguis`).** A new north door in the Valle (sign beside it) leads to the market, one lit room. Before the copper ore is found (`found_copper_ore`) the forge is **shuttered and cold**; reading it says the smith wants ore. After, the forge burns and the **smith** stands at its left (placeholder art and words: Xipe Tótec's real look and voice need the cultural consultation in section 14). Talking to him:

- not enough cacao: he names the price (**8 cacao** for tier 1, `Config.FORGE_PRICE`) and how many you carry;
- enough: the **bellows minigame** opens: **turn the crank** to pump the fire. Turning heats it, it cools by itself, so a steady turn (about 9° a frame) holds the heat in the bright band; about 5 s in the band finishes the blade. Too cold or too hot only pauses the work, and **B skips** it. Then the ore and the cacao are spent and `sword_t1` is given: **sword damage 1 to 2**;
- after that he has nothing more to forge until a rarer ore exists.

**Cacao.** `Wallet.cacao` (saved) goes up by 1 for every enemy killed and 5 for the boss. The HUD shows a pod icon and the count once you own any.

**More dark caves.** A south door in `cave1_b` leads to `cave3_a` to `cave3_d` (`tools/gen_cave3.py`): four **unlit** rooms with no torches, so the flashlight (and the crank) is all you have. A: three glyphs. B: two blocks and two plates in the dark. C: bats and a snake while you wake three glyphs. D: a chest with the card **La Luna**.

**Tests:** `-Script m6` (14 checks: the door, the cold forge, the price, the bellows, the new sword, the save) and `-Script dark` (9 checks). Screens in `docs/m6/`.

## 7. Health, consumables, currency

| Role | Our version | Notes |
|---|---|---|
| Heart / health | **Aztec-style hearts**: two diamond lobes and a diamond point (45-degree facets) with a nested diamond (ring round a core) in the middle, after Mesoamerican geometric ornament. **Built** (`tools/make_heart.py`) | Shown as a row of hearts in the HUD (not food). Food refills hearts: tuna (prickly pear) = small, tamal = medium, pozole = large. Food names are drafts. |
| Heart container pieces | **Elote / tortilla pieces**, four make one extra | Hidden around the world |
| Fairy | **Monarch butterfly** in a jar | Auto-revives you. Ties to the Dia de Muertos belief about monarchs and returning souls. |
| Potions | **Remedios** from a *botanica* / curandera | Manzanilla tea (health), agua de jamaica (battery), and more TBD |
| Rupees | **Cacao beans** | Historic Mesoamerican currency |
| Keys | **Llaves** (small keys), plus a boss key | Per cave |

---

## 8. Interactables, shops, NPCs

- **Shops:** tianguis (market) stalls, panaderia (pan dulce = health), botanica (remedios), **Xipe Tótec the weapon maker** (sword upgrades, appears after the first ore is found; see 6.6), a bottle/jar seller (monarch jars).
- **NPCs:** abuela hint-givers, a musician (mariachi / marimba) who plays a tune when you are near, kids with side quests, a *curandera*, an old guide who knows the carvings.
- **Little interactables:** signposts, clay *ollas* and pots to break, bushes, tall grass, marigold (*cempasuchil*) patches, push blocks, floor switches, lever (lazo), torches, crank winches, cracked walls, hidden holes, chests (small/large).
- **Mini-games (later):** Loteria draw game for cacao, crank-the-music-box.

## 9. Collectibles

- **Loteria cards (54):** the main completion set (the classic deck has 54). Hidden in rooms, behind gates, as quest rewards. Cards are shown as small framed illustrations in the Equipment screen. Prizes at 10 / 25 / 54 cards.
- **Alebrije figurines:** small hidden critters; collect them for a display shelf (home/hub).
- **Heart pieces:** 4 per extra heart.
- **Papel picado banners:** decorate the hub as you find them.

## 10. UI and screens

### 10.1 Layer order (and the HUD that follows the flashlight)

```
 world tiles  ->  entities/enemies/player  ->  DARKNESS + flashlight mask  ->  HUD (dimmed by light level)  ->  dialog / menus
```

- **In a cave the HUD brightness matches the flashlight level.** The HUD is drawn on its own layer and run through the **same ordered (Bayer) dither** as the world, with density = `light` (section 6.3). Full battery = full-brightness HUD; half battery = visibly half-dithered HUD; near empty = sparse, faint HUD. The world and the UI fade together, so the UI feels lit by the same light.
- **Floor (tuning, 25%):** the HUD never dims below a minimum density, so the battery meter stays readable and the player can always crank. The floor is a design choice, to confirm.
- **Outside and in lit rooms:** `light = 1`, so the HUD is always full brightness.
- **Menus are not "in the cave":** title, Equipment screen and dialog boxes draw at full brightness for readability (confirm).
- HUD elements still get a **solid or outlined backing** so they stay legible over any tile at any dither level.
- **Low-battery cue:** the battery icon blinks and a thin ring shows around the player.
- HUD contents: health row, **battery meter**, cacao count, **B-item** icon (and A sword icon), small-key count, optional Loteria counter on pickup.

### 10.2 Title / start screen

Logo with a **star (citlali) motif**, then: **Continue / New Game / Options**. Save slot preview shows hearts, sword tier, battery tier, location. Papel-picado-style border, a little music, a slow star-field dither.

### 10.3 Equipment screen (pause)

**Built (M3.5)** in `source/ui/equipment.lua` (screenshots: `docs/equipment_preview.png`). Opened by **docking the crank** or from the system **Menu** entry "Equipment" (A+B opens the quick strip only, later). Left/right changes page, up/down picks an item, **B or pulling the crank out closes it**. The game is frozen underneath and the screen is drawn at full brightness (white page, black ink). Built pages: **Items** (gear you own with what A/B do, and a description), **Status** (hearts, flashlight charge), **Loteria** (54 slots; a card fills in when `Flags.give("card_<n>")` is called, the first cave's small chest gives La Mano), **Journal** (empty until the Codex Lens). Still to do: B-item assignment (only Roll exists), Options and Save and quit. Pages:

1. **Items:** grid to assign the **B** item; sword tier and flashlight upgrade stats
2. **Hearts and pieces** progress
3. **Loteria** collection
4. **Journal:** translated carvings (needs the Codex Lens) and Citlali's story so far
5. **Options:** sound, crank sensitivity, text size, **Save and quit**

**Planned (Tyler): selectable Loteria cards with a little history.** On the Loteria page the d-pad moves a cursor over the 54 slots; A on a card you own opens a detail view: the full 64 x 86 card on the left, its name and number, and a short note on its history or meaning on the right (left/right flips to the next card, B goes back). A slot you do not own yet shows "?". The page can open with a short "what is Loteria" intro. The notes are drafted in `source/data/loteria_lore.lua` (one entry per card id, plus `_intro`); the wording is draft and needs the cultural review in section 14, especially the older 1800s-style figures. Not built yet.

### 10.4 Dialog

Nine-slice bordered box (CoreLibs `nineslice`). Typewriter text. A distinct style for carvings: glyph row on top; translated text appears below when the lens is owned.

---

## 11. Enemies and bosses (draft)

Every enemy should teach or test something the player already owns. Names, behaviours and drops are working drafts to be playtested (tuning).

**Animated art:** `tools/gen_enemies.py` generates original, binary black/white/transparent image tables for all ten creatures below, plus four proposed regional additions: **tarantula** (caves; short pounce), **horned lizard** (Nopalera; brace then dash), **beetle** (Valle; armored charge), and **owl** (Barranca; hover then swoop). These additions and mechanics are drafts. Each sheet has four locomotion cells and four action-study cells; coyote, owl and guardian are 24 x 24, the others 16 x 16. `output/bestiary/bestiary.gif` previews the set at native size and 4x. The tutorial snakes now use shared image tables at 7.5 animation frames/sec, with unchanged HP and feet collision. Other species' combat mechanics, drops and placements are not implemented; the gentle spirit remains a noncombat design. Hardware performance still needs testing.

| Enemy | Where | Behaviour | Counter | Drop |
|---|---|---|---|---|
| **Snake** (*vibora*) | Valle | Slow slither, bites on contact. **Built** (2 hits). | Machete | Cacao |
| **Crow** (*cuervo*) | Valle, Barranca | Circles, then dives. Vulnerable while it lands. | Sword timing, roll | Tuna |
| **Coyote** | Barranca, Nopalera | Charges, then retreats. | Roll aside, strike as it turns | Cacao |
| **Alacran** (scorpion) | Nopalera | Scuttles sideways. Tail strike has a short wind-up. | Cuetes stun it, or hit from the side | Tamal (rare) |
| **Bat** | Caves | Fast and erratic. Lives in dark rooms. | Keep the beam on it, then sword | Cacao |
| **Cave crawler** | Caves | Slow, armored on its back. | Hit from the front, or flip with the lazo | Llave (sometimes) |
| **Stone guardian** | Caves, obsidian fields | A statue that wakes when the room goes dark. | Stay lit; mirror light stuns it | Cacao, ore |
| **Light-shy shade** | Caves, obsidian fields | Flees your beam. Takes damage **only while lit**. | Flashlight plus sword | Battery refill |
| **Gentle spirit** | Panteon | Does not attack. Drifts, teases, can lead you to secrets. | Talk to it | A story line |
| **Night mischief** | Outside, at night | Appears only after dark, vanishes when hit. | Sword | Cacao |

### Bosses, one per major cave (working names)

Each boss is built around the item found in the middle of its cave. None of them is a deity or a sacred figure; those are handled with consultation (section 14).

| Cave | Item | Boss (working name) | Mechanic |
|---|---|---|---|
| 1 | Lazo | **Piedra Grande** (stone colossus) | Hook the glowing weak point on its arm to pull it off balance. |
| 2 | Cuetes | **El Gran Alacran** | Blast its armored shell open with cuetes, then strike. |
| 3 | Codex Lens | **El Muro Mudo** (the silent wall) | Its attack pattern is carved in glyphs; only the lens lets you read the next move. |
| 4 | Obsidian mirror | **La Sombra** (the shadow) | Reflect its light beam back into it. |
| 5 | Papalote | **La Tormenta** (storm cloud) | Glide between wind tiles over a wide arena. |
| Final | Obsidian weapon | TBD | Depends on the story (section 12). |

- **Mini-bosses** guard chests. They use the same rules as bosses at a smaller scale.
- All designs should be dignified, folklore-informed creatures, not caricatures. Boss lore TBD with the story.

---

## 12. Story (placeholder: needs Tyler's source)

- **Princess Citlali** is a figure of regional folklore. This spec **does not invent** the legend. The player encounters her through **carvings, murals, and NPC retellings**, and the **Codex Lens** reveals her story piece by piece.
- Working framing (to confirm): the player is a young adventurer from the valley; Citlali's story explains the caves, the glass (obsidian) fields, and the stars.
- **TBD:** which version of the legend; protagonist's name and role; what Citlali's relationship to the player is (guide, one to be found, ancestor); the final antagonist; ending.

---

## 13. Art and audio direction

- **Art:** 1-bit dithered pixel art. References: pre-Columbian codices (Borgia, Mendoza) for glyph and line style, **papel picado** cut-paper patterns for borders, **Talavera** tile patterns, **alebrijes**, **Loteria** card framing, marigold orange (rendered in dither).
- **Audio:** marimba, guitar and guitarron, huapango and son-inspired chiptune; different instrument per region (table below). Short sting when a carving becomes readable. Nothing from this section is built yet except what `tools/sound_lab/` is trying out.

| Region | Lead instruments (draft) | Mood |
|---|---|---|
| Valle | Marimba | Warm, open, a little curious |
| Barranca | Guitarron, wind | Wide and a bit lonely |
| Nopalera | Huapango-style guitar, jarana | Dry, driving |
| Tianguis | Marimba, mariachi trumpet | Busy and cheerful (the one place with full band energy) |
| Cenote | Harp, water-drop percussion | Echoing, calm |
| Panteon | Violin, son-jarocho-inspired | Gentle, never scary |
| Obsidian fields | Sparse drums, ocarina | Vast and tense |

- **Stings (draft):** item get (a rising marimba run), carving becomes readable (a short chime with the lens-focus effect), low battery (a slow heartbeat tick that speeds up), forge heat in the green band (a steady ring), door wipe (a soft shaker).
- **Crank cues:** the crank charge loop pitches up with the charge level, so you can hear a full battery without looking.
- **Light:** the flashlight is a dithered radial gradient (Bayer-style) revealing the dark room.

### 13.1 Starting tileset: *1-bit Oracles - Monochrome Tilesets* (placeholder art "for now")

- **Location in the repo:** `art/third_party/1-bit-oracles/` (`tilesets_transparent.png`, `tilesets_black_bg.png`, `scenes_example.png`, plus a `README.txt` of provenance). Originals stay in `C:\Loads\Claude\Assets\1-bit Oracles -Monochrome Tilesets`.
- **Format:** a 1200 x 768 sheet in pure 1-bit (white, black, and transparency in the `transparent` version; 82 stray near-black pixels `#071821` are treated as black). It matches the Playdate's 1-bit screen with no conversion of palette. The look is a Game Boy-era, Zelda: Oracle-style top-down set.
- **Grid:** content sits on a 16 px margin and reads as **8 x 8 sub-tiles forming 16 x 16 metatiles** (to confirm when slicing in LDtk). This lines up with our 16 x 16 tile plan (25 x 15 per screen).
- **What it already covers:** grass and flowers, trees, rocks, cave and brick walls, water and waterfalls, cliffs and stairs, houses and roofs, interiors (beds, shelves, tables, counters), doors, many small objects and icons (from a first look; the sheet is dense, so inventory it properly when slicing). Good for the valley, village hub, interiors and caves.
- **What we must draw ourselves:** everything that carries the culture: carvings and glyph panels, Aztec/Mesoamerican stonework and pyramids, tianguis stalls, papel picado, marigold fields, adobe and Talavera details, alebrijes, Lotería art, and **all** of: player, NPCs (including Xipe Tótec), enemies, bosses, items, HUD and title art, plus the monarch jar and food icons. The pack gives the *style* and the *terrain*; the cultural identity is ours to add.
- **License:** unknown (no readme in the folder). This is a personal project, so it is not a blocker. Revisit only if the game is ever shared or released.
- **Convex wall corners:** wherever a solid tile has open ground on two adjacent sides (boulder-ring corners, wall ends at door gaps, dividers), `source/world/room.lua` cuts that outer corner with a black 8 px quarter-circle at draw time, so walls end in rounded boulders instead of flat slabs. `tools/gen_room.py` applies the same rule to `docs/valle_2x2_preview.png`.
- **Pipeline:** slice the transparent sheet into an LDtk tileset (16 x 16), paint rooms in LDtk, export JSON; for sprites, cut image tables. `pdc` converts PNGs to the device format at build time.

### 13.2 Characters, props and items: *Kenney 1-Bit Pack* (v1.2, CC0, 16 x 16)

- **Location:** `art/third_party/kenney-1-bit/` (`monochrome_transparent.png`, `monochrome.png`; 49 x 22 cells of 16 x 16 with 1 px gaps). Original unpacked folder: `C:\Loads\Claude\Assets\kenney_1-bit-pack`.
- **Why:** it is on our 16 px grid and supplies what the Oracles tiles lack: people, animals, monsters, chests, signs, cacti, swords, keys, potions, hearts, food.
- **How it is used:** `tools/slice_kenney.py` cuts named cells (col, row) into `source/images/sprites|props|items/`. Picks so far: hero (25,0), coyote (31,7), alacran (31,8), bat (26,8), snake (28,8), ghost (27,8), chest (9,6), sign (0,7), cactus (6,1), torch (3,15), pot (12,9), plus items for the future HUD (sword, key, potion, cheese, apple; the hearts are our own Aztec-style art from `tools/make_heart.py`). `docs/kenney_picks.png` is the contact sheet.
- **In the room now:** the animated princess (section 13.4; the Kenney hero cell is no longer used), a chest, pots, a sign, torches at the south door, four cacti (a taste of the Nopalera), and five idle creatures (flip every half second; bat and ghost bob). No AI, damage or loot yet.
- **Bountiful Bits** (10 x 10) was considered and dropped: the 10 px size does not fit the 16 px grid.

### 13.3 Loteria cards: *mexican-loteria-sprites* (55 colour cards, 64 x 86)

- **Location:** `art/third_party/mexican-loteria-sprites/` (copied from `C:\Loads\Claude\Assets\mexican-loteria-sprites`). Licence unchecked; personal project.
- **Contents:** 55 cards named `el*.png` / `la*.png` (no accents), `reverso.png` (a card back branded "E-LOTE"), and `carta.png` (280 x 400 blue board with tiled text; **unused**). The 55 are the **classic 54 plus El Elote**, which is not in the classic deck: it is kept as `bonus_elote` and does not count toward the 54. `elcaso.png` is **El Cazo** (misspelled filename).
- **Fit:** every card has the same layout (1 px black outline, white margin, art, 5 px caption on rows 71-75), so one conversion rule fits all. 64 x 86 fits the screen: 6 per row at native size, and a **12 x 5 page of 32 x 43 thumbnails (384 x 215) would hold all 54** if thumbnails are re-dithered at that size rather than shrunk.
- **Problem found:** the cards are full colour (about 390 colours), not 1-bit. A plain threshold loses the busy cards (La Chalupa, La Sirena, El Borracho) and any dither turns the baked caption into noise.
- **Conversion** (`tools/slice_loteria.py`): the art is ordered-dithered (Bayer 4x4) with each card's background tone stretched to white and an S-curve for contrast; the caption band becomes a white strip with the text thresholded to crisp black. Output: `source/images/loteria/NN_id.png` (NN = classic deck number), `bonus_elote.png`, `back.png`, plus `source/data/loteria.lua` (number, id, correctly accented display name, file). In-game names come from that table, not from the baked caption. Preview: `docs/loteria_preview.png`.
- **Known weak cards:** pale subjects on pale backgrounds come out thin: **El Gallo, Las Jaras, El Apache, La Chalupa, El Elote** (El Elote's art also carries a small "CHEMA" mark). They are readable and countable as is, and are tuned by hand in the Loteria Lab (below).
- **Loteria Lab** (`tools/loteria_lab`, start it from VS Code "Loteria Lab: Run"): a browser tool for tuning one card at a time. Every card starts from the automatic conversion above (pixel-identical to `slice_loteria.py`); then per-card sliders (dither type: Bayer 2/4/8, Floyd-Steinberg, Atkinson, threshold; contrast, S-curve, brightness, mid-tones, sharpen, *colour vs light* for pale subjects, black point, background picker, caption text), a **pixel pencil** for hand touch-ups, a "done" tick per card, and a panel showing the file the game uses now. **Save card** writes `source/images/loteria/<NN_id>.png`; settings and touch-ups autosave to `tools/loteria_tuning.json`. `slice_loteria.py` skips any card the lab has saved, so re-running it never undoes hand tuning. Also: zoom to 16x (Ctrl+wheel, +/-, a *Focus on Result* mode and a pixel grid), **drawing on the Original** panel so strokes trace straight into the 1-bit result (a mirrored cursor shows the same pixel on both panels), and **Pin for later** (P) with a pinned filter and *Next pinned*. A **Pick black** eyedropper turns every pixel close to a clicked ink colour pure black (several picks, with a tolerance slider). A **Select & move** tool drags a box of Result pixels (or nudges it with the arrow keys) and stores the move as touch-ups. **Pick colour to dither** gives a clicked colour its own flat shade (a 0-100% black pattern, set per colour) and, optionally, a 1 px black outline just inside its edge.
- **Text note:** keep Spanish names in the single strings table for review (section 14).

### 13.4 The hero: animated princess (our own art, 16 x 16)

- **Source:** drawn by hand as ASCII pixel maps in `tools/gen_hero.py` (no asset pack has a 2D princess; the `anim` folder in the assets is 3D FBX motion). Output: `source/images/hero/hero-table-16-16.png` (an imagetable of 16 cells) and `docs/hero_preview.png`.
- **Look:** a white figure with black details (the world is black): tiara with a star (a nod to *citlali*), a long braid, a short dress with a **papel-picado** dotted hem.
- **Frames:** walk down, up and left, 4 poses each (stand, step, stand, step; the right-facing walk is the left one mirrored), the stand pose doubles as idle, plus a 4-frame **roll** (a spinning ball with a band and a crown dot). Walk pose changes every 6 frames; the body dips a pixel on the step poses; roll frames follow the 8-frame roll.
- **Imagetable cells (1-based):** down 1-4, up 5-8, left 9-12, roll 13-16. `source/entities/player.lua` picks the cell (`animate`).
- **Actions sheet (`tools/gen_citlali_actions.py`, `source/images/hero/actions-table-16-16.png`, preview `output/art/citlali-actions-preview.png`):** 16 rows x 4 frames built on the same hero (walk and roll rows are her shipped cells; swing, push, pull and reach redraw only the arms). **Swing is in the game:** four poses (ready, wind-up, strike, follow-through) timed to the 8-frame swing, with the strike on the frames where the blade can hit; the blade itself is still the separate effect sprite 14 px in front. **Hurt** (squinting, arms flung out, then a recoil; she stays solid while it shows) and **item-get** (both arms up, the item floating above her head until the pickup box closes) are in the game too. Push, pull and reach are drawn but have nothing to trigger them yet. **The machete** has its own art: a broad single-edge blade with a clipped tip (`tools/gen_icons.py`): a diagonal icon for the HUD and dialog, and a straight right/left/down/up blade for the swing effect.
- **First pass, not final:** the silhouette is deliberately simple. Not drawn yet: hurt, item-get, a lit-flashlight pose; push/pull/reach are drawn but unused. Her name and story role are still open (question 2).

### 13.5 Intro and title screen (built)

- **What it is:** the game opens on an animated intro (`source/ui/intro.lua`): the princess holds her obsidian sword on her shoulder, a twinkle runs along the blade, the screen flashes black/white while she winds up, a rising slash sweeps to the upper right, then **Citlali** slides in from the left and *Echoes of the Future* from the right, and finally a blinking **"Press (A) to start"** appears.
- **Controls:** A or B during the animation skips straight to the finished title; A on the title fades to black (dither) and the game wipes in. Nothing else runs while the intro is up.
- **Art:** `source/images/intro/` (opening picture, 3-pose strip, slash trail, title, subtitle, twinkle), packed by `tools/export_intro.py`. The button icon is cell 6 of `source/images/ui/buttons-table-16-16.png`, sliced from `art/ui/PlayDate Buttons.png` (your Playdate button sheet) by `tools/slice_buttons.py`.
- **Timing is data:** every start time, duration, position and easing lives in `art/intro/timing.json` and is converted to `source/data/intro_timing.lua` by `tools/intro_timing.py`. Tune it live in `output/intro-demo/index.html` (preview on the left, sliders on the right, a timeline bar per sprite), press "Copy settings", paste the JSON over `art/intro/timing.json` and run the converter.
- **How the flashes work:** the scene is composed as white ink on black in an offscreen image and shown normal or inverted; the twinkle uses the XOR draw mode so it is white on the black blade edge and black on white. The intro is a pure function of time, so the scripted playtest can capture exact stills.
- **Checked by the scripted playtest** (`docs/intro_preview.png`): the stills above, A-to-skip, A-to-start, and the wipe into the Valle.

---

## 14. Cultural care guidelines

1. **Celebrate, do not parody.** No stereotype jokes. Humor comes from affection and character.
2. **Language:** use correct Spanish (with accents and punctuation) and correct Nahuatl terms. Have Spanish and Nahuatl text and the carving language **reviewed by speakers/cultural readers** before release. Keep all strings in one table to make review easy.
3. **Sacred imagery** (deities, ritual items, the obsidian mirror, and **Xipe Tótec** as the weapon maker) is handled with consultation. If in doubt, design an original, respectful motif instead.
4. **Credit and context:** an in-game credits/acknowledgments page and an "About the culture" journal entry for real-world references (macuahuitl, lotería, tianguis, monarchs).
5. **Name accuracy:** "citlali" = "star" in Nahuatl. Other names in this doc are **working names** and need verification.

---

## 15. Technical architecture (Lua)

| Module | Responsibility |
|---|---|
| `main.lua` | Boot, `playdate.update`, system menu entries |
| `game/state` | State machine: title, play, equipment, dialog, transition |
| `world/room_manager` | Load/unload LDtk levels, doors, camera (1x1 fixed, bigger scroll and clamp) |
| `world/gates` | `requires` checks against owned-item flags |
| `entities/` | `player`, `enemy_*`, `npc`, `chest`, `pedestal`, `carving`, `door`, `switch`... on `playdate.graphics.sprite` |
| `systems/light` | Darkness layer, flashlight cone, battery drain, crank charge |
| `world/cave` | **Built (M4):** chests, push blocks, plates, gates, glyphs, winches, hook posts; puzzle flags (section 5.2) |
| `systems/save` | `playdate.datastore`: flags, items, chests opened, cards, current room |
| `ui/` | HUD (dithered by `light`, layered above the darkness), dialog (nineslice), equipment screens, title |
| `data/` | Items, enemies, strings (single table for review), gates |

**Website (browser build):** `python tools/build_site.py` (or VS Code "Citlali Web: Run") builds `site/` and serves it on localhost. It is a port of the game's Lua (rooms, player, enemies, light, HUD, dialog, intro) to a 400 x 240 canvas that reads the same art from `source/images` and the same room, item and string data, parsed from the Lua files into `data.json`, so it cannot drift from the real game. It plays the tutorial (Valle, A, B, C) with the keyboard, on-screen buttons, and a draggable crank. The first cave (M4) is not ported yet. The site also holds this spec and the Loteria deck. `site/` is generated and git-ignored; `.github/workflows/pages.yml` publishes it with GitHub Pages when run by hand (Actions tab, "Deploy site"); it is deliberately not automatic yet, because a Pages site is public to anyone with the link. The Playdate build is unaffected.

**Level pipeline:** LDtk project (16 x 16 tileset; layers: collision, decor, entities, doors; custom fields: `requires`, `dark`, `text_key`) -> exported JSON -> Lua tables loaded at runtime. **M2 decision:** we evaluated the community *PlaydateLDtkImporter* (Nic Magnier, a runtime Lua loader) and chose our own **build-time converter**, `tools/ldtk_to_lua.py`: it writes one compact Lua table per level (`source/rooms/<level>.lua`), so the game never parses JSON at runtime, and it validates door pairs, edges, landing spots and image names. Layers today are `Tiles` and `Entities` (`Door`, `Spawn`, `Prop`, `Creature`); the `requires` / `dark` / `text_key` fields come with M3-M4. Revisit the library if we need auto-layers or the world view. (The default `python` is 3.7; the tools are written to run on it.)

**Performance budget:** about 40 active sprites, small image tables, unload previous room, avoid per-frame allocations in `update`, profile on the device.

---

## 16. Milestones

| # | Milestone |
|---|---|
| M0 | Scaffold + Run/Debug configs, hello-world on Simulator and device. **Scaffold done** (see Dev Quickstart); device test pending |
| M1 | Player move, roll, camera in a **2 x 2 room**. **Built** (`source/rooms/valle_2x2.lua`, generated; preview in `docs/valle_2x2_preview.png`); Simulator playtest pending |
| M2 | Door transitions + **LDtk import**. **Built**: `levels/citlali.ldtk` (3 linked rooms), `tools/ldtk_to_lua.py`, `world/room_manager.lua` (dither wipe, paired doors); compiled and geometry-checked, Simulator playtest pending. LDtk editor not yet installed/tried |
| M3 | Tutorial (Valle -> A -> B -> C), flashlight + crank, **HUD brightness follows the flashlight level**. **Built and scripted-playtested** (27 checks pass in the Simulator: `tools/playtest.ps1`); a human playtest on the Simulator and the device is still pending. Rooms A/B/C are placeholders in look and layout; the crank is only tested with a simulated crank |
| M3.5 | Title screen (**built**: animated intro, Press A) + Equipment/pause screen (**built**: dock the crank or Menu; items, status, Loteria, journal) |
| M4 | First real cave (puzzle) + chest + save/load. **Built and scripted-playtested** (50 checks pass: `tools/playtest.ps1 -Script m4`): five rooms, push blocks and plates, glyphs, a crank winch, chests, the **Lazo**, a Loteria card, autosave with Continue / New game (section 5.2). Rooms are placeholder tiles; human playtest pending. The browser build does not have the cave yet |
| M5 | First combat cave + boss + sword tiers (copper ore pickup, Xipe Tótec's forge + bellows minigame). **Slice 1 built and scripted-playtested** (23 checks, `-Script m5`): combat cave with coyote / bat / scorpion behaviour, the **Piedra Grande** boss (Lazo yank, then sword), copper ore, sword damage tiers as data (section 5.3). **Slice 2 built and scripted-playtested** (`-Script m6`, 14 checks): the tianguis hub, the smith (placeholder Xipe Tótec), cacao drops and HUD count, the bellows crank minigame, forging tier 1 (section 5.4), plus four more dark cave rooms (`cave3_*`). **Still to do:** tiers 2 to 4 (more ores), shops, cultural review of Xipe Tótec |
| M6 | Codex Lens + retroactive carvings + Journal |
| M7 | Shops, potions, monarch jar, Loteria page |
| Later | Obsidian arc, endgame, polish, localization pass, cultural review |

---

## 17. Open questions

1. "Start/equipment screen": read as **title screen + pause/equipment screen**. Right?
2. Which **Citlali legend/version**, and who is the protagonist?
3. How many major caves (suggest 6) and how long a game?
4. Who reviews the Spanish/Nahuatl text and cultural details?
5. Control scheme: A = sword, B = item, A+B = quick strip. OK?
6. Any music/art you already have or want to commission?
7. HUD dimming: "flashlight level" is read as the **live battery charge** (not the upgrade tier). Should the HUD have a minimum brightness floor (suggested 25%), and should menus/dialogs stay full brightness?
8. Art: is *1-bit Oracles - Monochrome Tilesets* the long-term terrain style, or placeholder? Which pack should supply characters, enemies and items (Kenney 1-Bit Pack is a candidate: 16 x 16, same grid)?
9. Xipe Tótec: OK with the bellows-crank forging minigame? Should he stay in the hub, or travel to the obsidian region for the final forging? And who advises on depicting him respectfully?
10. Regions and bosses (sections 4 and 11): are the draft region table, the five bosses and the cave rules close to what you picture? Which region comes right after the Valle?
11. Music (section 13): are the draft instruments per region right? Any traditional tunes you want us to build from (public domain or arranged)?
12. Folklore creatures: keep enemies to animals, spirits and stone guardians for now, and bring named figures from folklore in only with your guidance?
