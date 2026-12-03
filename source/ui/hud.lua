-- Debug HUD for the 2x2 room milestone: a status panel (top-left) and a
-- minimap (bottom-right) showing the whole room, the camera window and the
-- player. Real HUD (health, battery...) comes later (see docs/GAME_SPEC.md 10).
-- Drawn into images so the sprites can ignore the camera offset.
local gfx = playdate.graphics

HUD = { frame = 0 }

local PANEL_W, PANEL_H = 262, 34
local MAP_PAD = 2

local topSprite, mapSprite

local function renderTop()
  local img = gfx.image.new(PANEL_W, PANEL_H, gfx.kColorWhite)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorBlack)
  gfx.drawRect(0, 0, PANEL_W, PANEL_H)
  local room = Room.current
  gfx.drawText("CITLALI - " .. room.name .. " (" .. room.w * Config.TILE .. "x" .. room.h * Config.TILE .. ")", 4, 2)
  local door = Room.doorAt(Player.sprite.x, Player.sprite.y)
  local line2 = string.format("cam %d,%d  %d fps  B=roll", Camera.x, Camera.y, math.floor(playdate.getFPS() + 0.5))
  if door then
    line2 = "door: " .. door.name .. " -> " .. door.targetRoom
  end
  gfx.drawText(line2, 4, 17)
  gfx.popContext()
  topSprite:setImage(img)
end

local function renderMap()
  local room = Room.current
  local w, h = room.w, room.h -- 1 px per tile
  local img = gfx.image.new(w + MAP_PAD * 2, h + MAP_PAD * 2, gfx.kColorWhite)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorBlack)
  gfx.fillRect(MAP_PAD, MAP_PAD, w, h)
  gfx.setColor(gfx.kColorWhite)
  -- screen dividers (one screen = 25 x 15 tiles)
  for sx = 25, w - 1, 25 do gfx.drawLine(MAP_PAD + sx, MAP_PAD, MAP_PAD + sx, MAP_PAD + h - 1) end
  for sy = 15, h - 1, 15 do gfx.drawLine(MAP_PAD, MAP_PAD + sy, MAP_PAD + w - 1, MAP_PAD + sy) end
  -- camera window
  gfx.drawRect(MAP_PAD + Camera.x / Config.TILE, MAP_PAD + Camera.y / Config.TILE,
    Config.SCREEN_W / Config.TILE, Config.SCREEN_H / Config.TILE)
  -- player
  local px = MAP_PAD + math.floor(Player.sprite.x / Config.TILE)
  local py = MAP_PAD + math.floor((Player.sprite.y - 4) / Config.TILE)
  gfx.fillRect(px - 1, py - 1, 3, 3)
  gfx.popContext()
  mapSprite:setImage(img)
  mapSprite:moveTo(Config.SCREEN_W - 2, Config.SCREEN_H - 2)
end

local function makeSprite(z)
  local s = gfx.sprite.new()
  s:setIgnoresDrawOffset(true)
  s:setZIndex(z)
  s:add()
  return s
end

function HUD.create()
  topSprite = makeSprite(10000)
  topSprite:setCenter(0, 0)
  topSprite:moveTo(2, 2)
  mapSprite = makeSprite(10000)
  mapSprite:setCenter(1, 1) -- anchor to the bottom-right corner
  HUD.frame = 0
  renderTop()
  renderMap()
end

function HUD.update()
  HUD.frame = HUD.frame + 1
  if HUD.frame % 6 == 0 then
    renderTop()
  end
  renderMap()
end
