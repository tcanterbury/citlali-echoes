-- AUTOTEST: scripted playtest, compiled into a TEST build only (tools/playtest.ps1
-- copies this over source/debug/hook.lua). It replaces the buttons and the crank with
-- a script, plays the tutorial, writes screenshots and a log, then quits the Simulator.
-- AUTOTEST_OUT (a folder path ending in "/") is prepended by the build script.
local gfx = playdate.graphics

AutoTest = {}
-- AUTOTEST_SCRIPT (set by tools/playtest.ps1 -Script) picks the script: nil = the tutorial
-- playtest (plays the intro first), "m4" = the first cave, saving and the title menu.
AutoTest.intro = (AUTOTEST_SCRIPT == nil) -- main.lua starts the intro; the tutorial script plays it first

local held, lastHeld, justNow = {}, {}, {}
local crankDeg = 0
local frameNo = 0
local co
local fails, passes = 0, 0
local LOG = "autotest.log"
local BTN = { [playdate.kButtonA] = "a", [playdate.kButtonB] = "b", [playdate.kButtonUp] = "up",
              [playdate.kButtonDown] = "down", [playdate.kButtonLeft] = "left", [playdate.kButtonRight] = "right" }

local function log(...)
  local line = string.format(...)
  print(line)
  local f = playdate.file.open(LOG, playdate.file.kFileAppend)
  if f then f:write(line .. "\n"); f:close() end
end

local function name(b) return BTN[b] or b end

-- ---- fake input ---------------------------------------------------------------
local function installInput()
  playdate.buttonIsPressed = function(b) return held[name(b)] == true end
  playdate.buttonJustPressed = function(b) return justNow[name(b)] == true end
  playdate.getCrankChange = function() return crankDeg, crankDeg end
end

-- ---- script helpers (run inside the coroutine; each yield = one game frame) -------
local function frames(n, keys)
  for _ = 1, n do
    held = keys or {}
    coroutine.yield()
  end
end
local function tap(k) frames(1, { [k] = true }); frames(2, {}) end
local function wait(n) frames(n, {}) end
local function crank(deg, n) crankDeg = deg; frames(n, {}); crankDeg = 0 end

local function shot(nm)
  wait(2) -- let the frame finish
  local img = gfx.getDisplayImage()
  playdate.simulator.writeToFile(img, AUTOTEST_OUT .. nm .. ".png")
  log("  [shot] %s", nm)
end

local function check(cond, msg)
  if cond then passes = passes + 1; log("PASS  %s", msg)
  else fails = fails + 1; log("FAIL  %s", msg) end
end

local function room() return Room.current and Room.current.name or "?" end
local function pos() return Player.sprite.x, Player.sprite.y end
local function status(tag)
  local x, y = pos()
  log("  [%s] room=%s pos=%.0f,%.0f hp=%d battery=%.1f level=%.2f dialog=%s busy=%s",
    tag, room(), x, y, Player.hp, Light.battery, Light.level, tostring(Dialog.active()), tostring(RoomManager.busy()))
end

-- walk (greedy) to x,y; gives up after `limit` frames or when stuck.
local function walkTo(x, y, limit, tol)
  limit, tol = limit or 400, tol or 2
  local best, since = 1e9, 0
  for _ = 1, limit do
    local px, py = pos()
    local dx, dy = x - px, y - py
    if math.abs(dx) <= tol and math.abs(dy) <= tol then return true end
    local d = math.abs(dx) + math.abs(dy)
    if d < best - 0.5 then best, since = d, 0 else since = since + 1 end
    if since > 60 then log("  walkTo(%d,%d) STUCK at %.0f,%.0f", x, y, px, py); return false end
    local k = {}
    if math.abs(dx) > tol then k[dx > 0 and "right" or "left"] = true end
    if math.abs(dy) > tol then k[dy > 0 and "down" or "up"] = true end
    frames(1, k)
    if RoomManager.busy() then return false end -- a door/fall happened
  end
  log("  walkTo(%d,%d) TIMEOUT", x, y)
  return false
end
local function path(pts) for _, p in ipairs(pts) do if not walkTo(p[1], p[2]) then return false end end return true end
local function face(dir) frames(2, { [dir] = true }) end
local function untilIdle(n) for _ = 1, n or 120 do if not RoomManager.busy() then return end wait(1) end end
local function closeDialog()
  for _ = 1, 40 do if not Dialog.active() then return end tap("a"); wait(3) end
end

local function nearestEnemy()
  local px, py = pos()
  local best, bd
  for _, e in ipairs(Room.enemies) do
    local d = math.abs(e.sprite.x - px) + math.abs(e.sprite.y - py)
    if not bd or d < bd then best, bd = e, d end
  end
  return best, bd
end

local function fight(limit)
  for _ = 1, limit do
    local e = nearestEnemy()
    if not e then return true end
    if Player.dead or RoomManager.busy() then wait(1) else
      local px, py = pos()
      local dx, dy = e.sprite.x - px, e.sprite.y - py
      if math.abs(dx) + math.abs(dy) > 22 then
        frames(1, { [dx > 0 and "right" or "left"] = math.abs(dx) > 4 or nil, [dy > 0 and "down" or "up"] = math.abs(dy) > 4 or nil })
      else
        face(math.abs(dx) > math.abs(dy) and (dx > 0 and "right" or "left") or (dy > 0 and "down" or "up"))
        tap("a"); wait(6)
      end
    end
  end
  return #Room.enemies == 0
end

-- ---- the playtest ----------------------------------------------------------------
local function script()
  wait(5)

  -- the intro: stills at the key moments (manual clock), skip, then A to start
  log("== intro")
  check(Intro.active, "the game opens on the intro")
  local stills = { { 700, "i1_hold" }, { 1750, "i2_twinkle" }, { 2350, "i3_flash_windup" },
                   { 2950, "i4_swing" }, { 3300, "i5_slash" }, { 4500, "i6_title_in" },
                   { 5600, "i7_subtitle_in" }, { 7000, "i8_prompt_off" }, { 7300, "i8_prompt" } }
  for _, s in ipairs(stills) do
    Intro.setTime(s[1]); shot(s[2])
  end
  Intro.setTime(900)
  tap("a"); wait(3)
  check(Intro.active and Intro.clock >= 6000, "A during the animation skips to the title")
  shot("i9_after_skip")
  tap("a"); wait(4)
  check(Intro.leaving > 0, "A on the title starts the fade out")
  wait(14)
  check(not Intro.active, "the intro hands over to the game")
  untilIdle(); wait(3)
  check(RoomManager.state == "idle", "the game wipes in from black")

  log("== START: valley")
  status("start"); check(room() == "valle_2x2", "game starts in the valley")
  shot("01_valle_start")
  check(Player.hp == 6, "starts with 3 hearts")

  -- hurt pose: a hit from the right (the pose shows, solid, for a few frames)
  local hx, hy = pos()
  Player.hurt(1, hx + 10, hy)
  check(Player.hp == 5 and Player.hurtFrames > 0, "a hit costs a half-heart and starts the hurt pose")
  wait(1); shot("01b_hurt")
  wait(60)
  check(Player.hurtFrames == 0, "the hurt pose ends")
  Player.hp = Player.maxHp; Player.invuln = 0

  -- B before getting the roll does nothing
  tap("b"); wait(2)
  check(Player.rollFrames == 0, "B does nothing before the Huaraches")

  -- the sign and the carving
  log("== read the sign")
  walkTo(224, 362); face("up"); tap("a"); wait(30)
  check(Dialog.active(), "A near the sign opens a dialog")
  shot("02_valle_sign"); closeDialog()
  check(not Dialog.active(), "dialog closes with A")

  -- to the south door
  log("== south door -> room A")
  path({ { 330, 420 }, { 400, 420 } })
  walkTo(400, 470, 120)
  untilIdle(); wait(5)
  status("after door"); check(room() == "room_a", "south door leads to room A")
  shot("03_room_a")

  -- the gap without roll: you fall back
  log("== gap without the roll")
  path({ { 170, 50 }, { 170, 130 }, { 270, 130 } })
  walkTo(302, 130, 60); untilIdle(); wait(5)
  status("after fall")
  local x = pos()
  check(x < 288, "walking into the gap drops you back before it")

  -- pedestal: take the huaraches
  log("== pedestal: roll")
  path({ { 170, 50 }, { 170, 126 }, { 208, 126 } })
  face("up"); tap("a"); wait(30)
  check(Flags.has("roll"), "pedestal gives the Huaraches (roll flag)")
  check(Player.itemGet, "she holds the item up while the pickup box is open")
  shot("04_a_item"); closeDialog()
  check(not Player.itemGet, "she lowers it when the box closes")
  wait(4); shot("05_a_after")

  -- cross the gap with a roll
  log("== roll across the gap")
  path({ { 170, 126 }, { 284, 126 } })
  frames(1, { right = true, b = true })
  frames(3, { right = true })
  shot("06_a_rolling")
  frames(12, {})
  status("after roll")
  local rx = pos()
  check(rx > 312, "a roll carries you across the gap")
  walkTo(392, 112, 120); untilIdle(); wait(5)
  status("room B"); check(room() == "room_b", "east door leads to room B")
  shot("07_room_b")

  -- machete
  log("== machete")
  path({ { 70, 112 }, { 96, 100 } })
  face("up"); tap("a"); wait(30)
  check(Flags.has("machete"), "pedestal gives the machete")
  shot("08_b_item"); closeDialog()

  -- the swing poses
  log("== swing poses")
  walkTo(140, 112) -- open floor, away from the pedestal and the vines
  for _, dir in ipairs({ "down", "left", "right" }) do
    face(dir); tap("a")
    check(Player.swing > 0, "A swings the machete facing " .. dir)
    shot("08c_swing_" .. dir)
    wait(14)
  end

  -- fight
  log("== fight the snakes")
  local hp0 = Player.hp
  local won = fight(1500)
  status("after fight")
  check(won, "both snakes are defeated with the sword")
  shot("09_b_after_fight")
  if Player.dead or RoomManager.busy() then untilIdle(); closeDialog() end

  -- vines
  log("== vines")
  path({ { 272, 112 } })
  shot("10_b_vines")
  face("right")
  check(#Room.vines == 1, "vines block the gap before cutting")
  for _ = 1, 6 do tap("a"); wait(8) end
  check(#Room.vines == 0, "the sword cuts the vines")
  shot("11_b_cut")
  walkTo(392, 112, 200); untilIdle(); wait(5)
  status("room C"); check(room() == "room_c", "east door leads to room C")
  check(Light.level == 0, "dark room without the flashlight: light level 0")
  shot("12_c_dark")

  -- flashlight
  log("== flashlight")
  path({ { 150, 112 }, { 150, 125 }, { 200, 125 } })
  face("up"); tap("a"); wait(30)
  check(Flags.has("flashlight"), "pedestal gives the flashlight")
  shot("13_c_item"); closeDialog()
  wait(6); status("lit"); shot("14_c_beam")
  check(Light.level > 0.9, "full battery after pickup")
  wait(150)
  status("5 s later")
  check(Light.battery < 16 and Light.battery > 14, "battery drains about 1 s per second in a dark room")
  shot("15_c_half")
  Light.battery = 4; wait(10); status("low"); shot("16_c_low")
  crank(30, 60)  -- 5 revolutions
  status("cranked")
  check(Light.battery > 8, "cranking recharges the battery")
  shot("17_c_cranked")
  Light.battery = 0; wait(10); shot("18_c_empty")
  check(Light.level == 0, "empty battery: light level 0")

  -- back to the valley nook via C's east door
  log("== east door -> valley nook")
  Light.battery = 10
  path({ { 198, 132 }, { 330, 132 }, { 330, 112 } })
  walkTo(392, 112, 200); untilIdle(); wait(5)
  status("nook"); check(room() == "valle_east", "room C's east door leads to the valley nook")
  shot("19_valle_east")

  -- knocked out: lose the last half-heart, wake at the entrance with full hearts
  log("== knocked out")
  local ax, ay = pos()
  Player.hp = 1
  Player.hurt(1, ax + 5, ay)
  wait(2)
  check(Player.hp == 0 and Player.dead, "taking the last half-heart knocks you out")
  untilIdle(); wait(5)
  status("woke")
  check(Player.hp == 6 and not Player.dead, "hearts are restored after being knocked out")
  check(room() == "valle_east", "you wake in the room you were in")
  local wx, wy = pos()
  check(math.abs(wx - ax) < 1 and math.abs(wy - ay) < 1, "you wake at the room entrance")
  check(Dialog.active(), "the knock-out message shows")
  shot("20_knocked_out"); closeDialog()
  untilIdle(); wait(3)

  -- the Equipment screen (the system Menu entry calls Equipment.open)
  log("== equipment screen")
  Flags.give("card_1"); Flags.give("card_7"); Flags.give("card_30")
  local roomBefore = room()
  playdate.crankDocked()          -- folding the crank in opens it
  wait(2)
  check(Equipment.active, "docking the crank opens the pause screen")
  shot("21_equip_items")
  tap("down"); wait(1)
  check(Equipment.cursor == 2, "down selects the next item")
  shot("22_equip_item2")
  tap("right"); wait(1); shot("23_equip_status")
  check(Equipment.page == 2, "right goes to the status page")
  tap("right"); wait(1); shot("24_equip_loteria")
  tap("right"); wait(1); shot("25_equip_journal")
  check(Equipment.page == 4, "right reaches the journal")
  tap("right"); wait(1)
  check(Equipment.page == 1, "the pages wrap around")
  local px0, py0 = pos()
  frames(10, { left = true })   -- walking input is ignored while paused
  check(Equipment.active and select(1, pos()) == px0, "the game is frozen under the pause screen")
  tap("b"); wait(3)
  check(not Equipment.active, "B closes the pause screen")
  check(room() == roomBefore, "the game carries on in the same room")
  shot("26_after_equip")
  playdate.crankDocked(); wait(2)
  check(Equipment.active, "docking again reopens it")
  playdate.crankUndocked(); wait(2)
  check(not Equipment.active, "pulling the crank out closes it")
  Equipment.open(); wait(2)         -- the system Menu entry calls this
  check(Equipment.active, "Menu > Equipment opens it too")
  tap("b"); wait(2)

  log("== DONE: %d passed, %d failed", passes, fails)
end

-- ---- the M4 playtest: first cave, chests, lazo, saving ---------------------------------------
-- Hold `key` until the block sits on tile (tx, ty) (top-left px) or `limit` frames pass.
local function pushTo(b, key, tx, ty, limit)
  for _ = 1, limit or 220 do
    if b.tx == tx and b.ty == ty and b.moving == 0 then return true end
    frames(1, { [key] = true })
  end
  log("  pushTo(%d,%d) gave up: block at %d,%d", tx, ty, b.x, b.y)
  return false
end

local function openChestAt(x, y, dir)
  walkTo(x, y, 200); face(dir); tap("a"); wait(30)
end

local function scriptM4()
  wait(5)
  Flags.give("roll"); Flags.give("machete"); Flags.give("flashlight")
  Light.battery = Config.BATTERY_CAPACITY

  log("== cave1_a: first block and plate")
  RoomManager.jumpDoor("cave1_a", "west"); wait(3)
  check(room() == "cave1_a", "the cave entrance room loads")
  check(#Cave.blocks == 1 and #Cave.switches == 1 and #Cave.gates == 2, "room A has a block, a plate and two gates")
  shot("m4_01_cave_a")
  local blk = Cave.blocks[1]
  walkTo(66, 76); check(pushTo(blk, "right", 144, 64), "the block pushes right four tiles")
  path({ { 136, 50 }, { 152, 50 }, { 152, 62 } })
  check(pushTo(blk, "down", 144, 128), "the block pushes down onto the plate")
  wait(2)
  check(Cave.switches[1].on and Flags.has("cave1_a"), "the plate presses and the puzzle is solved")
  wait(40)
  check(#Cave.gates == 1, "the divider gate opens, the shortcut gate stays sealed")
  shot("m4_02_a_solved")
  path({ { 152, 112 }, { 300, 112 } })
  walkTo(392, 112, 120); untilIdle(); wait(5)
  check(room() == "cave1_b", "the east door leads to room B")

  log("== cave1_b: two blocks, two plates")
  shot("m4_03_cave_b")
  local A, B = Cave.blocks[1], Cave.blocks[2]
  if A.y > B.y then A, B = B, A end -- A = the northern one
  path({ { 104, 50 } }); walkTo(104, 62)
  check(pushTo(A, "down", 96, 96), "block A pushes down two tiles")
  path({ { 86, 92 } }); walkTo(86, 106)
  check(pushTo(A, "right", 224, 96), "block A pushes through the gap onto plate 1")
  path({ { 216, 120 }, { 140, 120 }, { 140, 190 }, { 104, 190 } }); walkTo(104, 184)
  check(pushTo(B, "up", 96, 128), "block B pushes up two tiles")
  path({ { 80, 152 } }); walkTo(86, 138)
  check(pushTo(B, "right", 224, 128), "block B pushes through the gap onto plate 2")
  wait(2)
  check(Flags.has("cave1_b"), "both plates down: puzzle B solved")
  shot("m4_04_b_solved")
  wait(40)
  check(#Cave.gates == 0, "room B's gate opens")
  path({ { 216, 124 }, { 330, 124 } })
  walkTo(392, 112, 120); untilIdle(); wait(5)
  check(room() == "cave1_c", "the east door leads to the dark room")

  log("== cave1_c: glyphs in the dark")
  check(Dialog.active(), "the first time in the dark room a hint says the flashlight wakes the glyphs")
  shot("m4_05a_glyph_hint"); closeDialog(); wait(3)
  check(Room.current.dark and Light.level > 0.9, "the dark room is lit by the flashlight")
  walkTo(56, 60); face("up"); wait(5); shot("m4_05_glyph_beam")
  check(not Cave.glyphs[1].lit, "a glyph does not wake instantly")
  wait(20); check(Cave.glyphs[1].flick ~= nil and Cave.glyphs[1].charge > 0, "a glyph flickers while the beam charges it")
  wait(70)
  check(Cave.glyphs[1].lit, "holding the beam on a glyph wakes it")
  check(Light.battery < Config.BATTERY_CAPACITY, "the beam costs battery")
  path({ { 56, 56 }, { 280, 56 } }); face("up"); wait(70)
  check(Cave.glyphs[2].lit, "the second glyph wakes")
  path({ { 280, 170 }, { 216, 170 } }); walkTo(216, 176); face("down"); wait(70)
  check(Cave.glyphs[3].lit and Flags.has("cave1_c"), "the third glyph wakes and solves the room")
  shot("m4_06_c_solved")
  wait(40)
  check(#Cave.gates == 0, "room C's gate opens")
  path({ { 300, 170 }, { 300, 120 } })
  walkTo(392, 120, 120); untilIdle(); wait(5)
  check(room() == "cave1_d", "the east door leads to the chest room")

  log("== cave1_d: the big chest")
  shot("m4_07_cave_d")
  fight(1500); if Player.dead or RoomManager.busy() then untilIdle(); closeDialog() end
  check(not Flags.has("lazo"), "no Lazo yet")
  check(#Cave.gates == 1 and #Cave.winches == 1, "the chest is fenced by a gate with a winch")
  path({ { 60, 176 }, { 192, 176 }, { 192, 160 } }); face("up"); tap("a"); wait(10)
  check(not Dialog.active(), "the chest cannot be reached through the gate")
  log("== cave1_d: the crank winch")
  path({ { 120, 170 }, { 104, 150 } }); walkTo(104, 140)
  crank(30, 12) -- one revolution of three
  check(Cave.winches[1].angle > 300 and Cave.gates[1].shown < 16, "turning the crank beside the winch raises the gate")
  shot("m4_07b_gate_rising")
  wait(40)
  check(Cave.winches[1].angle < 340, "the weight drags the winch back when you stop")
  crank(30, 50)
  wait(2)
  check(Flags.has("cave1_d"), "three turns open the gate for good")
  wait(40)
  check(#Cave.gates == 0, "the gate is gone")
  shot("m4_07c_gate_open")
  path({ { 192, 170 }, { 192, 132 } }); face("up"); tap("a"); wait(30)
  check(Flags.has("lazo") and Flags.has("cave1_d_chest1"), "the big chest gives the Lazo")
  check(Dialog.active() and Player.itemGet, "she holds the Lazo up")
  shot("m4_08_lazo"); closeDialog()
  tap("a"); wait(10)
  check(Dialog.active(), "an opened chest is empty")
  closeDialog()
  path({ { 192, 170 }, { 300, 170 }, { 300, 118 } })
  walkTo(392, 112, 200); untilIdle(); wait(5)
  check(room() == "cave1_e", "the east door leads to the chasm")

  log("== cave1_e: the lazo across the chasm")
  shot("m4_09_cave_e")
  walkTo(120, 126)
  tap("b"); wait(2)
  check(Player.lazo ~= nil, "B facing a hook post throws the lazo")
  wait(8); shot("m4_10_lazo_rope")
  wait(30)
  local lx = pos()
  check(room() == "cave1_e" and lx > 240 and Player.lazo == nil, "the lazo pulls her over the chasm")
  shot("m4_11_east_ledge")
  path({ { 246, 190 }, { 328, 192 } }); face("up"); tap("a"); wait(30)
  check(Flags.has("card_21"), "the small chest gives a Loteria card (La Mano)")
  shot("m4_12_card"); closeDialog()
  path({ { 260, 190 }, { 260, 174 } }); face("left"); tap("b"); wait(40)
  lx = pos()
  check(room() == "cave1_e" and lx < 144, "the lazo pulls her back over to the west ledge")
  walkTo(120, 190) -- a row with no hook post: B is a plain roll here
  frames(1, { right = true, b = true }); frames(3, { right = true }); frames(40, {})
  untilIdle(); wait(5)
  check(RoomManager.arrival and room() == "cave1_e" and select(1, pos()) < 144, "rolling into the chasm drops her back")
  -- back over, then out through the exit door
  walkTo(120, 126); tap("b"); wait(45)
  path({ { 246, 150 }, { 336, 150 }, { 336, 60 } })
  walkTo(336, 20, 120); untilIdle(); wait(5)
  check(room() == "cave1_a" and Flags.has("cave1_shortcut"), "the exit door opens the shortcut into room A")
  check(#Cave.gates == 0, "room A's sealed door is open from this side")
  shot("m4_13_shortcut")

  log("== saving")
  wait(3)
  local d = playdate.datastore.read("save")
  check(d ~= nil and d.flags and d.flags.lazo and d.flags.card_21 and d.room == "cave1_a", "the game saved by itself")
  check(Save.exists(), "Save.exists is true")
  Flags.set = {}; Player.hp = 1
  check(Save.apply(), "Save.apply loads the save")
  check(Flags.has("lazo") and Flags.has("cave1_e_chest1") and Player.hp >= 1, "the flags come back")
  check(room() == "cave1_a", "she is back in the saved room")
  untilIdle()
  -- the title menu: Continue / New game
  Intro.start(); Intro.setTime(7300); wait(3); shot("m4_14_title_continue")
  check(Intro.hasSave and Intro.choice == 1, "the title offers Continue when a save exists")
  tap("down"); wait(2); check(Intro.choice == 2, "down picks New game"); shot("m4_15_title_newgame")
  tap("up"); wait(2); check(Intro.choice == 1, "up picks Continue again")
  Flags.set = {}
  tap("a"); wait(16)
  check(not Intro.active and Flags.has("lazo"), "Continue restores the saved game")
  untilIdle()
  Intro.start(); Intro.setTime(7300); wait(3)
  tap("down"); wait(2); tap("a"); wait(16)
  check(not Intro.active and not Save.exists(), "New game wipes the save")
  log("== DONE: %d passed, %d failed", passes, fails)
end

-- ---- the M5 playtest: combat cave 2, the boss, the copper ore ---------------------------------
-- Fight with the sword, never hurt. Coyotes and bats come to you (stand and swing when one is close);
-- scorpions are walked up to.
local function godFight(limit)
  for _ = 1, limit do
    Player.invuln = 1000; Player.hp = Player.maxHp
    if #Room.enemies == 0 then return true end
    local e, d = nearestEnemy()
    local px, py = pos()
    local dx, dy = e.sprite.x - px, (e.sprite.y - 4) - py
    if d < 36 then
      face(math.abs(dx) > math.abs(dy) and (dx > 0 and "right" or "left") or (dy > 0 and "down" or "up"))
      tap("a"); wait(4)
    elseif e.kind == "alacran" or d > 120 then
      frames(1, { [dx > 0 and "right" or "left"] = math.abs(dx) > 4 or nil, [dy > 0 and "down" or "up"] = math.abs(dy) > 4 or nil })
    else
      wait(2)
    end
  end
  for _, e in ipairs(Room.enemies) do log("  left: %s hp=%d at %.0f,%.0f mode=%s player %.0f,%.0f", e.kind, e.hp, e.sprite.x, e.sprite.y, tostring(e.mode), pos()) end
  return #Room.enemies == 0
end

local function scriptM5()
  wait(5)
  Flags.give("roll"); Flags.give("machete"); Flags.give("flashlight"); Flags.give("lazo")
  Light.battery = Config.BATTERY_CAPACITY
  check(Player.damage() == 1, "the machete does 1 damage")
  Flags.give("sword_t1"); check(Player.damage() == 2, "sword tier 1 does 2 damage"); Flags.set.sword_t1 = nil

  log("== the Valle door")
  RoomManager.jumpDoor("valle_2x2", "cave2"); wait(3)
  check(room() == "valle_2x2", "the Valle has the new west door")
  shot("m5_00_valle_door")

  log("== cave2_a: coyotes")
  RoomManager.jumpDoor("cave2_a", "west"); wait(3)
  check(#Room.enemies == 2 and Room.enemies[1].kind == "coyote", "two coyotes")
  check(#Cave.gates == 2, "the east gate and the sealed alcove door")
  shot("m5_01_coyotes")
  local sawDash = false
  walkTo(110, 112, 100)
  for _ = 1, 200 do
    Player.invuln = 1000
    wait(1)
    for _, e in ipairs(Room.enemies) do if e.mode == "dash" then sawDash = true end end
  end
  shot("m5_02_coyote_fight")
  check(sawDash, "a coyote winds up and dashes")
  check(godFight(3000), "both coyotes are beaten with the sword")
  wait(2)
  check(Flags.has("clear_cave2_a"), "clearing the room is remembered")
  wait(40)
  check(#Cave.gates == 1, "the east gate opens, the alcove door stays sealed")
  path({ { 200, 112 }, { 200, 165 }, { 300, 165 }, { 300, 112 } }); walkTo(392, 112, 200); untilIdle(); wait(5)
  check(room() == "cave2_b", "the east door leads to room B")

  log("== cave2_b: bats and scorpions")
  check(#Room.enemies == 5, "three bats and two scorpions")
  shot("m5_03_bats")
  check(godFight(4000), "they are all beaten")
  wait(2); check(Flags.has("clear_cave2_b"), "room B is cleared")
  wait(40)
  path({ { 150, 112 }, { 200, 165 }, { 300, 165 }, { 300, 112 } }); walkTo(392, 112, 200); untilIdle(); wait(5)
  check(room() == "cave2_c", "the east door leads to the arena")

  log("== cave2_c: Piedra Grande")
  check(Boss.active ~= nil, "the boss is here")
  shot("m5_04_boss")
  -- the sword clangs while it is upright
  local b = Boss.active
  Player.invuln = 1000
  walkTo(math.floor(b.sprite.x - 24), math.floor(b.sprite.y - 2), 300); face("right")
  b.state = "walk"
  for _ = 1, 3 do tap("a"); wait(16) end
  check(b.hp == 8, "the sword only clangs off it while it is upright")
  -- the fight: lazo its glowing arm, then hit it while it is off balance
  local fought = 0
  for _ = 1, 4000 do
    Player.invuln = 1000; Player.hp = Player.maxHp
    if not Boss.active then break end
    b = Boss.active
    local bx, by = b.sprite.x, b.sprite.y
    if b.state == "stagger" then
      if fought == 0 then shot("m5_05_stagger"); fought = 1 end
      local px, py = pos()
      if math.abs(px - (bx - 22)) > 3 or math.abs(py - (by - 2)) > 3 then
        walkTo(math.floor(bx - 22), math.floor(by - 2), 40)
      else
        face("right"); tap("a"); wait(8)
      end
    else
      local px, py = pos()
      if math.abs(py - (by - 8)) > 3 or math.abs(px - (bx - 60)) > 6 then
        walkTo(math.floor(bx - 60), math.floor(by - 8), 20)
      else
        face("right")
        if Boss.hookFor(px, py, 1, 0) then tap("b"); wait(14); if b.state == "stagger" then fought = fought end end
        wait(1)
      end
    end
  end
  check(Boss.active == nil and Flags.has("cave2_boss"), "the boss falls after being yanked off balance and hit")
  shot("m5_06_boss_down")
  closeDialog(); wait(40)
  check(Wallet.cacao >= 5, "kills and the boss drop cacao")
  check(#Cave.gates == 0, "the east gate opens")
  path({ { 300, 120 } }); walkTo(392, 112, 200); untilIdle(); wait(5)
  check(room() == "cave2_d", "the east door leads to the treasure room")

  log("== cave2_d: the copper ore")
  shot("m5_07_ore_room")
  path({ { 200, 150 } }); face("up"); tap("a"); wait(30)
  check(Flags.has("found_copper_ore"), "the pedestal gives the copper ore")
  shot("m5_08_ore"); closeDialog()
  path({ { 240, 150 }, { 240, 60 } }); walkTo(200, 20, 200); untilIdle(); wait(5)
  check(room() == "cave2_a" and #Cave.gates == 0, "the exit door leads to the unsealed alcove in room A")
  check(#Room.enemies == 0, "a cleared room stays clear")
  local d = playdate.datastore.read("save")
  check(d and d.flags.found_copper_ore and d.flags.cave2_boss, "the game saved the victory")
  log("== DONE: %d passed, %d failed", passes, fails)
end

local function scriptM6()
  wait(5)
  Flags.give("roll"); Flags.give("machete"); Flags.give("flashlight")
  log("== the Valle north door")
  RoomManager.jumpDoor("valle_2x2", "north"); wait(3)
  check(room() == "valle_2x2", "the Valle has the new north door")
  shot("m6_00_valle_door")
  walkTo(400, 6, 200); untilIdle(); wait(5)
  check(room() == "tianguis", "the north door leads to the tianguis")

  log("== a cold forge")
  shot("m6_01_shuttered")
  path({ { 210, 126 } }); face("up"); tap("a"); wait(3)
  check(Dialog.active(), "A on the shuttered forge reads the note")
  closeDialog()

  log("== the forge burns once the ore is found")
  Flags.give("found_copper_ore")
  RoomManager.jumpDoor("tianguis", "south"); wait(3)
  shot("m6_02_forge")
  path({ { 186, 126 } }); face("up"); tap("a"); wait(3)
  check(Dialog.active(), "A on the smith speaks")
  closeDialog()
  check(not Bellows.active and Player.damage() == 1, "no cacao: no forging yet")
  Wallet.cacao = Config.FORGE_PRICE[1]
  tap("a"); wait(3)
  check(Dialog.active(), "the smith names his price")
  shot("m6_03_offer")
  closeDialog(); wait(2)
  check(Bellows.active, "paying opens the bellows")
  crank(9, 45)
  check(Bellows.heat >= 0.45 and Bellows.heat <= 0.8, "a steady crank holds the heat in the band")
  shot("m6_04_bellows")
  crankDeg = 9
  for _ = 1, 400 do if not Bellows.active then break end wait(1) end
  crankDeg = 0
  check(not Bellows.active, "the work finishes while the heat is held")
  wait(3)
  check(Flags.has("sword_t1") and Player.damage() == 2, "the sword is now tier 1 (2 damage)")
  check(Flags.has("ore_spent") and Wallet.cacao == 0, "the ore and the cacao are spent")
  check(Dialog.active(), "the smith says it is done")
  shot("m6_05_done")
  closeDialog(); wait(3)
  tap("a"); wait(3)
  check(Dialog.active(), "he has nothing more to forge yet")
  closeDialog()
  local d = playdate.datastore.read("save")
  check(d and d.flags.sword_t1 and d.cacao == 0, "the game saved the new sword")
  log("== DONE: %d passed, %d failed", passes, fails)
end

local function scriptDark()
  wait(5)
  Flags.give("roll"); Flags.give("machete"); Flags.give("flashlight"); Flags.give("lazo")
  Light.battery = Config.BATTERY_CAPACITY
  log("== the dark branch")
  RoomManager.jumpDoor("cave1_b", "south"); wait(3)
  check(room() == "cave1_b", "cave1_b has the new south door")
  walkTo(Player.sprite.x, 224, 200); untilIdle(); wait(5)
  check(room() == "cave3_a" and Room.current.dark, "the south door leads to the dark cave3_a")
  for _, n in ipairs({ "a", "b", "c", "d" }) do
    RoomManager.jumpDoor("cave3_" .. n, n == "a" and "north" or "west"); wait(10)
    check(room() == "cave3_" .. n and Room.current.dark, "cave3_" .. n .. " is dark")
    log("  gates=%d glyphs=%d blocks=%d", #Cave.gates, #Cave.glyphs, #Cave.blocks)
    shot("dark_" .. n)
  end
  RoomManager.jumpDoor("cave3_c", "west"); wait(3)
  check(#Cave.glyphs == 3 and #Cave.gates == 1 and #Room.enemies == 3, "cave3_c: 3 glyphs, a gate, 3 enemies")
  closeDialog(); Player.invuln = 100000; Flags.give("cave3_c"); wait(120); status("c")
  check(#Cave.gates == 0, "waking the glyphs opens the gate")
  RoomManager.jumpDoor("cave3_d", "west"); wait(3)
  check(#Cave.chests == 1, "cave3_d has the chest")
  log("== DONE: %d passed, %d failed", passes, fails)
end

-- ---- driver -----------------------------------------------------------------------
function AutoTest.install()
  local f = playdate.file.open(LOG, playdate.file.kFileWrite)
  if f then f:write("AUTOTEST log\n"); f:close() end
  installInput()
  playdate.display.setRefreshRate(0) -- as fast as possible
  co = coroutine.create(AUTOTEST_SCRIPT == "m4" and scriptM4 or AUTOTEST_SCRIPT == "m5" and scriptM5 or AUTOTEST_SCRIPT == "m6" and scriptM6 or AUTOTEST_SCRIPT == "dark" and scriptDark or script)
  local realUpdate = playdate.update
  local finished = false
  playdate.update = function()
    frameNo = frameNo + 1
    if not finished then
      lastHeld = {}
      for k in pairs(held) do lastHeld[k] = true end
      local ok, err = coroutine.resume(co)
      if not ok then log("SCRIPT ERROR: %s", tostring(err)); finished = true; fails = fails + 1 end
      if coroutine.status(co) == "dead" then finished = true end
      justNow = {}
      for k in pairs(held) do if not lastHeld[k] then justNow[k] = true end end
      if finished then
        log("== finished after %d frames: %d passed, %d failed", frameNo, passes, fails)
        local f2 = playdate.file.open("autotest.done", playdate.file.kFileWrite)
        if f2 then f2:write("done\n"); f2:close() end
      end
    end
    local ok, err = pcall(realUpdate)
    if not ok then
      log("GAME ERROR frame %d: %s", frameNo, tostring(err))
      finished = true; fails = fails + 1
      local f2 = playdate.file.open("autotest.done", playdate.file.kFileWrite)
      if f2 then f2:write("error\n"); f2:close() end
    end
    if finished then playdate.update = function() end end
  end
end
