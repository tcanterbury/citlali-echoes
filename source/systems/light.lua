-- The flashlight (spec 6.3) and the darkness layer.
--  Light.level  0..1: what the screen is lit by. 1 in lit rooms and outside.
--               In a dark room it is battery/capacity (0 without the flashlight).
--               It drives the beam size AND the HUD's brightness (ui/hud.lua).
--  Light.charge 0..1: battery/capacity, for the battery meter.
-- The darkness is a black full-screen sprite whose mask we redraw every frame:
-- white mask = black shows, black mask = see-through. Holes are dithered discs
-- (denser towards the middle) so the edge of the light is a soft Bayer gradient.
local gfx = playdate.graphics

Light = {
  battery = Config.BATTERY_CAPACITY,
  level = 1,
  charge = 1,
  on = true,
}

local AMBIENT_R = 9  -- faint outline around the player even with no light
local darkImg, darkSprite

local function ensure()
  if darkSprite then return end
  darkImg = gfx.image.new(Config.SCREEN_W, Config.SCREEN_H, gfx.kColorBlack)
  darkImg:addMask(true)
  darkSprite = gfx.sprite.new(darkImg)
  darkSprite:setCenter(0, 0)
  darkSprite:moveTo(0, 0)
  darkSprite:setIgnoresDrawOffset(true)
  darkSprite:setZIndex(9000) -- over the world, under the HUD
  darkSprite:add()
  darkSprite:setVisible(false)
end

function Light.enterRoom(def)
  ensure()
  darkSprite:setVisible(def.dark == true)
end

-- Call once a frame while the game is running (not paused).
function Light.update()
  local change = Crank.change -- read once a frame in main.lua
  local dark = Room.current and Room.current.dark
  if Flags.has("flashlight") then
    local cap = Config.BATTERY_CAPACITY
    Light.battery = math.min(cap, Light.battery + math.abs(change) / 360 * Config.CRANK_SECONDS_PER_REV)
    if dark and Light.on then
      Light.battery = math.max(0, Light.battery - 1 / 30)
    end
    Light.charge = Light.battery / cap
    Light.level = dark and Light.charge or 1
  else
    Light.charge = 0
    Light.level = dark and 0 or 1
  end
end

-- A dithered disc: faint at the rim, solid in the middle.
local function hole(x, y, r)
  for t = 1, 4 do
    gfx.setDitherPattern(t / 4, gfx.image.kDitherTypeBayer8x8) -- black: alpha 1 = opaque
    gfx.fillCircleAtPoint(x, y, r * (1.2 - 0.2 * t))
  end
end

local FACE = { down = { 0, 1 }, up = { 0, -1 }, left = { -1, 0 }, right = { 1, 0 } }

-- Is the world point (x, y) inside the flashlight beam (not just the faint glow round the
-- player)? Same discs as Light.render, a little tighter. Glyphs wake when this is true.
function Light.lit(x, y)
  if Light.level <= 0 then return false end
  local R = 12 + 30 * Light.level -- smaller glow (was 18 + 46 * level)
  local f = FACE[Player.facing]
  local px, py = Player.sprite.x, Player.sprite.y - 8
  local sizes = { 0.5, 0.65, 0.85 }
  for k = 0, 2 do
    local d = k * 0.6 * R
    local cx, cy, r = px + f[1] * d, py + f[2] * d, R * sizes[k + 1] * 0.75
    if (x - cx) ^ 2 + (y - cy) ^ 2 <= r * r then return true end
  end
  return false
end

-- Redraw the darkness mask. Call after the player and camera have moved.
function Light.render()
  if not (Room.current and Room.current.dark) then return end
  gfx.pushContext(darkImg:getMaskImage())
  gfx.clear(gfx.kColorWhite)
  gfx.setColor(gfx.kColorBlack)
  for _, p in ipairs(Room.pedestals) do -- an untaken item glows faintly
    if not p.taken then hole(p.x - Camera.x, p.y - 12 - Camera.y, 16) end
  end
  for _, g in ipairs(Cave.glyphs) do -- a woken glyph keeps glowing
    if g.lit then hole(g.x + 8 - Camera.x, g.y + 8 - Camera.y, 14) end
  end
  local px, py = Player.sprite.x - Camera.x, Player.sprite.y - 8 - Camera.y
  hole(px, py, AMBIENT_R)
  if Light.level > 0 then -- the beam: three growing discs along the facing direction
    local R = 12 + 30 * Light.level -- smaller glow (was 18 + 46 * level)
    local f = FACE[Player.facing]
    local sizes = { 0.5, 0.65, 0.85 }
    for k = 0, 2 do
      local d = k * 0.6 * R
      hole(px + f[1] * d, py + f[2] * d, R * sizes[k + 1])
    end
  end
  gfx.popContext()
  darkSprite:markDirty()
end
