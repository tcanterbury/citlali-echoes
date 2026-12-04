-- Room changes (docs/GAME_SPEC.md section 2): doors, falling, being knocked out.
-- Every change is a dither wipe to black, then the change, then a wipe back in.
--   door:  unload this room, load the paired room, put the player at the paired
--          door's landing spot. Doors are paired by name (targetRoom + targetDoor).
--   other: RoomManager.transition(fn) runs fn() while the screen is black.
-- RoomManager.arrival remembers where the player last entered a room, so falling into
-- a gap or being knocked out puts them back there.
local gfx = playdate.graphics

RoomManager = {
  state = "idle",   -- "idle" | "out" (wiping to black) | "in" (wiping back)
  t = 0,            -- frames spent in the current wipe state
  action = nil,     -- what to do when the screen is black
  arrival = nil,    -- { room, door | spawn, x, y, dx, dy }
}

local WIPE_FRAMES = 10 -- each way, at 30 fps
local overlay, overlayImg

-- unit vector pointing from the wall into the room, for each door edge
local INWARD = { n = { 0, 1 }, s = { 0, -1 }, e = { -1, 0 }, w = { 1, 0 } }

local function ensureOverlay()
  if overlay then return end
  overlayImg = gfx.image.new(Config.SCREEN_W, Config.SCREEN_H, gfx.kColorClear)
  overlay = gfx.sprite.new(overlayImg)
  overlay:setCenter(0, 0)
  overlay:moveTo(0, 0)
  overlay:setIgnoresDrawOffset(true)
  overlay:setZIndex(30000) -- above everything
  overlay:add()
  overlay:setVisible(false)
end

-- Draw the wipe: black, dithered by amount (0 = clear, 1 = solid black).
local function drawOverlay(amount)
  if amount <= 0 then
    overlay:setVisible(false)
    return
  end
  overlayImg:clear(gfx.kColorClear)
  gfx.pushContext(overlayImg)
  gfx.setColor(gfx.kColorBlack)
  gfx.setDitherPattern(amount, gfx.image.kDitherTypeBayer8x8) -- black: alpha 1 = opaque
  gfx.fillRect(0, 0, Config.SCREEN_W, Config.SCREEN_H)
  gfx.popContext()
  overlay:setImage(overlayImg)
  overlay:setVisible(true)
end

-- Load a room and put the player in it. `spawn` is a spawn name; `door` (a door
-- table of the loaded room) takes precedence and uses that door's landing spot.
local function enterRoom(roomName, spawn, door)
  local def = Rooms[roomName]
  assert(def, "unknown room " .. tostring(roomName))
  Room.load(def)
  local x, y, dx, dy
  if door then
    x, y = door.lx, door.ly
    dx, dy = INWARD[door.edge][1], INWARD[door.edge][2]
  else
    local sp = def.spawns[spawn]
    assert(sp, "room " .. roomName .. " has no spawn '" .. tostring(spawn) .. "'")
    x, y, dx, dy = sp.x, sp.y, 0, 1
  end
  Player.place(x, y, dx, dy)
  RoomManager.arrival = { room = roomName, door = door and door.name or nil, spawn = spawn,
                          x = x, y = y, dx = dx, dy = dy }
  Camera.reset()
  Camera.follow(Player.sprite.x, Player.sprite.y - 8)
  if Save then Save.dirty = true end -- every room entry is an autosave point
end

local function findDoor(def, name)
  for _, d in ipairs(def.doors) do
    if d.name == name then return d end
  end
  return nil
end

-- First room of the game (no wipe). Call after Player.create.
function RoomManager.startGame()
  enterRoom(RoomStart.room, RoomStart.spawn)
end

-- Continue a saved game (systems/save.lua): load the saved room and stand where the
-- player entered it. d = { room, door, spawn, x, y, dx, dy }. Call at a black screen.
function RoomManager.resume(d)
  local def = Rooms[d.room]
  assert(def, "saved room " .. tostring(d.room) .. " no longer exists")
  Room.load(def)
  Player.place(d.x, d.y, d.dx, d.dy)
  RoomManager.arrival = { room = d.room, door = d.door, spawn = d.spawn,
                          x = d.x, y = d.y, dx = d.dx, dy = d.dy }
  Camera.reset()
  Camera.follow(Player.sprite.x, Player.sprite.y - 8)
end

-- Direct jump to a room by name (debug / tests). Uses a spawn name.
function RoomManager.jump(roomName, spawn)
  enterRoom(roomName, spawn or "start")
end

-- Reload the current room fresh at the place the player entered it (after being
-- knocked out: enemies come back, hearts are restored by the caller).
function RoomManager.reloadArrival()
  local a = RoomManager.arrival
  local def = Rooms[a.room]
  enterRoom(a.room, a.spawn, a.door and findDoor(def, a.door) or nil)
end

-- Tests: jump to a room and stand at the landing spot of one of its doors.
function RoomManager.jumpDoor(roomName, doorName)
  local def = Rooms[roomName]
  enterRoom(roomName, nil, findDoor(def, doorName))
end

-- Start with a black screen and wipe in (after the intro fades out).
function RoomManager.wipeIn()
  ensureOverlay()
  drawOverlay(1)
  RoomManager.state = "in"
  RoomManager.t = 0
end

function RoomManager.busy()
  return RoomManager.state ~= "idle"
end

-- Wipe to black, run fn() there, wipe back in.
function RoomManager.transition(fn)
  if RoomManager.state ~= "idle" then return end
  ensureOverlay()
  RoomManager.action = fn
  RoomManager.state = "out"
  RoomManager.t = 0
end

local function throughDoor(from)
  return function()
    if from.flag then Flags.give(from.flag) end -- a door can open a shortcut behind it
    local target = Rooms[from.targetRoom]
    assert(target, "door " .. from.name .. " leads to unknown room " .. from.targetRoom)
    local arrival = findDoor(target, from.targetDoor)
    assert(arrival, "room " .. from.targetRoom .. " has no door " .. from.targetDoor)
    enterRoom(from.targetRoom, nil, arrival)
  end
end

-- Call once a frame after the player has moved.
function RoomManager.update()
  ensureOverlay()
  local s = RoomManager.state
  if s == "idle" then
    if not Dialog.active() then
      local d = Room.doorAt(Player.sprite.x, Player.sprite.y)
      if d then RoomManager.transition(throughDoor(d)) end
    end
  elseif s == "out" then
    RoomManager.t = RoomManager.t + 1
    drawOverlay(RoomManager.t / WIPE_FRAMES)
    if RoomManager.t >= WIPE_FRAMES then
      local fn = RoomManager.action
      RoomManager.action = nil
      fn()
      RoomManager.state = "in"
      RoomManager.t = 0
    end
  elseif s == "in" then
    RoomManager.t = RoomManager.t + 1
    drawOverlay(1 - RoomManager.t / WIPE_FRAMES)
    if RoomManager.t >= WIPE_FRAMES then
      RoomManager.state = "idle"
    end
  end
end
