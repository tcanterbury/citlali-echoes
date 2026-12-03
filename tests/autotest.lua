-- AUTOTEST: scripted playtest, compiled into a TEST build only (tools/playtest.ps1
-- copies this over source/debug/hook.lua). It replaces the buttons and the crank with
-- a script, plays the tutorial, writes screenshots and a log, then quits the Simulator.
-- AUTOTEST_OUT (a folder path ending in "/") is prepended by the build script.
local gfx = playdate.graphics

AutoTest = {}
AutoTest.intro = true -- main.lua starts the intro; the script plays it first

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

-- ---- driver -----------------------------------------------------------------------
function AutoTest.install()
  local f = playdate.file.open(LOG, playdate.file.kFileWrite)
  if f then f:write("AUTOTEST log\n"); f:close() end
  installInput()
  playdate.display.setRefreshRate(0) -- as fast as possible
  co = coroutine.create(script)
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
