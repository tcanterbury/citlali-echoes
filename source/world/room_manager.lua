-- Door transitions between rooms (docs/GAME_SPEC.md section 2).
-- Walk into a door -> dither wipe to black -> unload this room, load the target
-- room, put the player at the paired door's landing spot -> wipe back in.
-- Doors are paired by name (targetRoom + targetDoor), never by coordinates.
local gfx = playdate.graphics

RoomManager = {
  state = "idle",   -- "idle" | "out" (wiping to black) | "in" (wiping back)
  t = 0,            -- frames spent in the current wipe state
  door = nil,       -- the door being walked through (while "out")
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
  overlay:setZIndex(30000) -- above the HUD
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
  Camera.reset()
  Camera.follow(Player.sprite.x, Player.sprite.y - 8)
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

-- Direct jump to a room by name, e.g. from a debug key. Uses a spawn name.
function RoomManager.jump(roomName, spawn)
  enterRoom(roomName, spawn or "start")
end

function RoomManager.busy()
  return RoomManager.state ~= "idle"
end

local function beginWipe(door)
  ensureOverlay()
  RoomManager.door = door
  RoomManager.state = "out"
  RoomManager.t = 0
end

-- Call once a frame after the player has moved.
function RoomManager.update()
  ensureOverlay()
  local s = RoomManager.state
  if s == "idle" then
    local d = Room.doorAt(Player.sprite.x, Player.sprite.y)
    if d then beginWipe(d) end
  elseif s == "out" then
    RoomManager.t = RoomManager.t + 1
    drawOverlay(RoomManager.t / WIPE_FRAMES)
    if RoomManager.t >= WIPE_FRAMES then
      local from = RoomManager.door
      local target = Rooms[from.targetRoom]
      assert(target, "door " .. from.name .. " leads to unknown room " .. from.targetRoom)
      local arrival = findDoor(target, from.targetDoor)
      assert(arrival, "room " .. from.targetRoom .. " has no door " .. from.targetDoor)
      enterRoom(from.targetRoom, nil, arrival)
      RoomManager.door = nil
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
