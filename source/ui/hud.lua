-- HUD: hearts, battery meter, A and B item boxes (spec 10.1).
-- In a dark room the HUD dims with the flashlight: the foreground is run through the
-- same ordered (Bayer) dither as the light, with density = Light.level, never below
-- Config.HUD_FLOOR so the battery meter stays readable. Solid black backing keeps
-- it legible at any density. Lit rooms and outside: density 1 (full brightness).
--
-- Also a debug panel + minimap (menu: "Debug HUD"), drawn at full brightness.
local gfx = playdate.graphics

HUD = { frame = 0, debug = false }

local W, H = Config.SCREEN_W, 40
local hudSprite, debugSprite, mapSprite
local lastKey
local heartFull, heartEmpty
local icons = {}

local function icon(name)
  if not icons[name] then
    icons[name] = gfx.image.new("images/items/" .. name)
  end
  return icons[name]
end

local function drawHeart(x, y, units)
  -- units: 2 = full, 1 = half, 0 = empty
  heartEmpty:draw(x, y)
  if units >= 2 then
    heartFull:draw(x, y)
  elseif units == 1 then
    gfx.setClipRect(x, y, 8, 16)
    heartFull:draw(x, y)
    gfx.clearClipRect()
  end
end

local function drawBox(x, label, item)
  gfx.setColor(gfx.kColorWhite)
  gfx.drawRect(x, 4, 24, 24)
  if item then icon(item):draw(x + 4, 8) end
  gfx.drawText(label, x + 8, 28)
end

local function density()
  return math.max(Config.HUD_FLOOR, Light.level)
end

local function renderHud(dens, blinkOff)
  -- foreground (white strokes on clear), then faded by `dens`
  local fg = gfx.image.new(W, H, gfx.kColorClear)
  gfx.pushContext(fg)
  for i = 1, 3 do
    drawHeart(6 + (i - 1) * 18, 3, Player.hp - (i - 1) * 2 >= 2 and 2 or (Player.hp - (i - 1) * 2 == 1 and 1 or 0))
  end
  if Flags.has("flashlight") then
    gfx.setColor(gfx.kColorWhite)
    gfx.drawRect(6, 24, 32, 11)
    gfx.fillRect(38, 27, 2, 5)
    if not blinkOff then
      local segs = math.ceil(Light.charge * 5 - 0.001)
      for i = 0, segs - 1 do gfx.fillRect(8 + i * 6, 26, 5, 7) end
    end
  end
  if Wallet.cacao > 0 then
    icon("cacao"):draw(W - 98, 6)
    gfx.drawText(tostring(Wallet.cacao), W - 80, 8)
  end
  drawBox(W - 62, "A", Flags.has("machete") and "machete" or nil)
  drawBox(W - 32, "B", Flags.has("roll") and "huaraches" or nil)
  gfx.popContext()
  if dens < 1 then
    fg = fg:fadedImage(dens, gfx.image.kDitherTypeBayer8x8)
  end

  local img = gfx.image.new(W, H, gfx.kColorClear)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorBlack)
  gfx.fillRect(0, 0, 62, 22)                       -- hearts backing
  if Flags.has("flashlight") then gfx.fillRect(0, 22, 46, 15) end -- battery backing
  gfx.fillRect(W - 64, 2, 28 + 30, 38)              -- item boxes backing
  if Wallet.cacao > 0 then gfx.fillRect(W - 100, 4, 36, 20) end -- cacao backing
  fg:draw(0, 0)
  gfx.popContext()
  hudSprite:setImage(img)
end

-- ---- debug panel + minimap --------------------------------------------------
local PANEL_W, PANEL_H = 262, 34
local MAP_PAD = 2

local function renderDebug()
  local img = gfx.image.new(PANEL_W, PANEL_H, gfx.kColorWhite)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorBlack)
  gfx.drawRect(0, 0, PANEL_W, PANEL_H)
  local room = Room.current
  gfx.drawText(room.name .. " " .. room.w * Config.TILE .. "x" .. room.h * Config.TILE ..
    (room.dark and " DARK" or "") .. string.format("  light %.2f", Light.level), 4, 2)
  gfx.drawText(string.format("cam %d,%d  %d fps  hp %d", Camera.x, Camera.y,
    math.floor(playdate.getFPS() + 0.5), Player.hp), 4, 17)
  gfx.popContext()
  debugSprite:setImage(img)
end

local function renderMap()
  local room = Room.current
  local w, h = room.w, room.h -- 1 px per tile
  local img = gfx.image.new(w + MAP_PAD * 2, h + MAP_PAD * 2, gfx.kColorWhite)
  gfx.pushContext(img)
  gfx.setColor(gfx.kColorBlack)
  gfx.fillRect(MAP_PAD, MAP_PAD, w, h)
  gfx.setColor(gfx.kColorWhite)
  for sx = 25, w - 1, 25 do gfx.drawLine(MAP_PAD + sx, MAP_PAD, MAP_PAD + sx, MAP_PAD + h - 1) end
  for sy = 15, h - 1, 15 do gfx.drawLine(MAP_PAD, MAP_PAD + sy, MAP_PAD + w - 1, MAP_PAD + sy) end
  gfx.drawRect(MAP_PAD + Camera.x / Config.TILE, MAP_PAD + Camera.y / Config.TILE,
    Config.SCREEN_W / Config.TILE, Config.SCREEN_H / Config.TILE)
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
  heartFull = icon("heart")
  heartEmpty = icon("heart_empty")
  assert(heartFull and heartEmpty, "missing heart icons (tools/slice_kenney.py)")
  hudSprite = makeSprite(10000)
  hudSprite:setCenter(0, 0)
  hudSprite:moveTo(0, 0)
  debugSprite = makeSprite(10001)
  debugSprite:setCenter(0, 0)
  debugSprite:moveTo(2, 44)
  mapSprite = makeSprite(10001)
  mapSprite:setCenter(1, 1) -- anchor to the bottom-right corner
  debugSprite:setVisible(false)
  mapSprite:setVisible(false)
  HUD.frame = 0
  lastKey = nil

  local menu = playdate.getSystemMenu()
  menu:addCheckmarkMenuItem("Debug HUD", false, function(on)
    HUD.debug = on
    debugSprite:setVisible(on)
    mapSprite:setVisible(on)
  end)
end

function HUD.update()
  HUD.frame = HUD.frame + 1
  local dens = math.floor(density() * 16 + 0.5) / 16
  local blinkOff = Flags.has("flashlight") and Light.charge < 0.25 and (HUD.frame // 8) % 2 == 0
  local segs = math.ceil(Light.charge * 5 - 0.001)
  local key = table.concat({ Player.hp, dens, segs, tostring(blinkOff),
    tostring(Flags.has("flashlight")), tostring(Flags.has("machete")), tostring(Flags.has("roll")), Wallet.cacao }, ",")
  if key ~= lastKey then
    lastKey = key
    renderHud(dens, blinkOff)
  end
  if HUD.debug then
    if HUD.frame % 6 == 0 then renderDebug() end
    renderMap()
  end
end
